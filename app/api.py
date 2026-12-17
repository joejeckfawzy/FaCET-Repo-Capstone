"""RESTful API for FaCET-Repo. Every query is parameterized (NFR-03)."""
import csv
import datetime
import io
import json
import os
import re

from . import db, pdfgen, security, similarity

MAX_PDF_BYTES = 50 * 1024 * 1024          # BR-09
PUBLIC_STATUSES = ("Defended", "Archived")  # BR-11
EDITORS = ("Coordinator", "Admin")          # BR-02
YEAR_RE = re.compile(r"^(\d{4})-(\d{4})$")


class ApiError(Exception):
    def __init__(self, status, message, fields=None):
        super().__init__(message)
        self.status, self.message, self.fields = status, message, fields or {}


class Response:
    def __init__(self, body=None, status=200, content_type="application/json", headers=None):
        self.status, self.content_type, self.headers = status, content_type, headers or {}
        self.body = body if isinstance(body, (bytes, bytearray)) else json.dumps(body).encode()


def require(user, *roles):
    if not user:
        raise ApiError(401, "Please log in to continue.")
    if roles and user["role"] not in roles:
        raise ApiError(403, "Your role does not have access to this feature.")


def audit(user, action, record, details=None, ip=None):
    db.execute("INSERT INTO tbl_audit_logs (user_id, action_type, record_affected, details, ip_address) "
               "VALUES (?, ?, ?, ?, ?)",
               (user["user_id"] if user else None, action, record, details, ip))


def _int(value, name):
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ApiError(400, f"{name} must be a number.")


# ------------------------------------------------------------------ auth

def login(req):
    body = req.json()
    email = (body.get("email") or "").strip()
    user = db.row("SELECT * FROM tbl_users WHERE email = ?", (email,))
    if not user or not security.verify_password(body.get("password") or "", user["password_hash"]):
        raise ApiError(401, "Incorrect email or password.")
    if user["status"] != "Active":
        raise ApiError(403, "This account is inactive. Contact the System Administrator.")
    token = security.create_session(user["user_id"])
    audit(user, "LOGIN", f"tbl_users:{user['user_id']}", None, req.ip)
    me = security.session_user(token)
    return Response({"user": me}, headers={
        "Set-Cookie": f"facet_session={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={security.SESSION_HOURS * 3600}"})


def logout(req):
    if req.token:
        security.end_session(req.token)
    return Response({"ok": True}, headers={"Set-Cookie": "facet_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"})


def me(req):
    return Response({"user": req.user})


# ------------------------------------------------------------------ meta

def meta(req):
    stats = db.row(f"""SELECT COUNT(*) AS capstones,
                             COUNT(DISTINCT academic_year) AS years,
                             SUM(manuscript_pdf_url IS NOT NULL) AS manuscripts
                        FROM tbl_capstones WHERE defense_status IN {PUBLIC_STATUSES}""")
    stats["proponents"] = db.row(f"""SELECT COUNT(*) AS n FROM tbl_proponents p JOIN tbl_capstones c
                                     USING (capstone_id) WHERE c.defense_status IN {PUBLIC_STATUSES}""")["n"]
    stats["faculty"] = db.row("SELECT COUNT(*) AS n FROM tbl_faculty")["n"]
    return Response({
        "categories": db.rows("SELECT * FROM tbl_categories ORDER BY category_name"),
        "faculty": db.rows("SELECT faculty_id, full_name, academic_rank FROM tbl_faculty ORDER BY full_name"),
        "years": [r["academic_year"] for r in db.rows(
            "SELECT DISTINCT academic_year FROM tbl_capstones ORDER BY academic_year DESC")],
        "stats": stats,
        "threshold": similarity.THRESHOLD,
    })


# ------------------------------------------------------------------ capstones

CAPSTONE_SELECT = """
SELECT c.capstone_id, c.title, c.abstract, c.keywords, c.academic_year, c.semester,
       c.category_id, cat.category_name, c.adviser_id, f.full_name AS adviser_name,
       c.defense_status, c.date_defended, c.created_at, c.updated_at,
       (c.manuscript_pdf_url IS NOT NULL) AS has_manuscript,
       (SELECT group_concat(p.full_name, '; ') FROM tbl_proponents p WHERE p.capstone_id = c.capstone_id) AS proponents
  FROM tbl_capstones c
  JOIN tbl_categories cat ON cat.category_id = c.category_id
  JOIN tbl_faculty f ON f.faculty_id = c.adviser_id
"""


def search_capstones(req):
    q = req.query
    where, params = [], []
    can_see_drafts = req.user and req.user["role"] in EDITORS
    status = q.get("status")
    if status and can_see_drafts and status in ("Draft", "Defended", "Archived"):
        where.append("c.defense_status = ?")
        params.append(status)
    elif status == "all" and can_see_drafts:
        pass
    else:
        where.append(f"c.defense_status IN {PUBLIC_STATUSES}")
    if q.get("q"):
        for term in q["q"].split():
            like = f"%{term}%"
            where.append("""(c.title LIKE ? OR c.abstract LIKE ? OR c.keywords LIKE ?
                             OR f.full_name LIKE ?
                             OR EXISTS (SELECT 1 FROM tbl_proponents p WHERE p.capstone_id = c.capstone_id AND p.full_name LIKE ?))""")
            params += [like] * 5
    if q.get("year"):
        where.append("c.academic_year = ?")
        params.append(q["year"])
    if q.get("category"):
        where.append("c.category_id = ?")
        params.append(_int(q["category"], "category"))
    if q.get("adviser"):
        where.append("c.adviser_id = ?")
        params.append(_int(q["adviser"], "adviser"))
    if q.get("panelist"):
        where.append("EXISTS (SELECT 1 FROM tbl_panels pn WHERE pn.capstone_id = c.capstone_id AND pn.faculty_id = ?)")
        params.append(_int(q["panelist"], "panelist"))
    if q.get("proponent"):
        where.append("EXISTS (SELECT 1 FROM tbl_proponents p WHERE p.capstone_id = c.capstone_id AND p.full_name LIKE ?)")
        params.append(f"%{q['proponent']}%")
    if q.get("program"):
        where.append("EXISTS (SELECT 1 FROM tbl_proponents p WHERE p.capstone_id = c.capstone_id AND p.degree_program = ?)")
        params.append(q["program"])
    order = {"oldest": "c.academic_year ASC, c.title", "title": "c.title COLLATE NOCASE",
             "recent": "c.updated_at DESC"}.get(q.get("sort"), "c.academic_year DESC, c.date_defended DESC, c.title")
    sql = CAPSTONE_SELECT + (" WHERE " + " AND ".join(where) if where else "") + f" ORDER BY {order}"
    results = db.rows(sql, params)
    return Response({"results": results, "count": len(results)})


def get_capstone(req, cid):
    cap = db.row(CAPSTONE_SELECT + " WHERE c.capstone_id = ?", (cid,))
    if not cap:
        raise ApiError(404, "Capstone record not found.")
    if cap["defense_status"] not in PUBLIC_STATUSES and not (req.user and req.user["role"] in EDITORS):
        raise ApiError(404, "Capstone record not found.")
    cap["proponent_list"] = db.rows(
        "SELECT * FROM tbl_proponents WHERE capstone_id = ? ORDER BY proponent_id", (cid,))
    if not req.user:  # BR-14: guests do not see student numbers or emails.
        cap["proponent_list"] = [{"full_name": p["full_name"], "degree_program": p["degree_program"],
                                  "specialization": p["specialization"]} for p in cap["proponent_list"]]
    cap["panel"] = db.rows("""SELECT pn.panel_assignment_id, pn.faculty_id, pn.panel_role, f.full_name, f.academic_rank
                                FROM tbl_panels pn JOIN tbl_faculty f USING (faculty_id)
                               WHERE pn.capstone_id = ? ORDER BY pn.panel_role DESC, f.full_name""", (cid,))
    if req.user and cap["has_manuscript"]:  # BR-10: manuscripts need sign-in.
        cap["manuscript_url"] = f"/api/capstones/{cid}/manuscript?t={security.sign_file(cid)}"
    return Response(cap)


def _validate_capstone(body, exclude_id=None):
    errs = {}
    title = (body.get("title") or "").strip()
    abstract = (body.get("abstract") or "").strip()
    keywords = (body.get("keywords") or "").strip()
    year = (body.get("academic_year") or "").strip()
    semester = body.get("semester")
    if len(title) < 10:
        errs["title"] = "Enter the full capstone title (at least 10 characters)."
    if len(abstract) < 50:
        errs["abstract"] = "The abstract must be at least 50 characters."
    if not keywords:
        errs["keywords"] = "Add at least one keyword."
    m = YEAR_RE.match(year)
    if not m or int(m.group(2)) != int(m.group(1)) + 1:
        errs["academic_year"] = "Use the format YYYY-YYYY with consecutive years (BR-06)."
    if semester not in ("1st", "2nd", "Summer"):
        errs["semester"] = "Semester must be 1st, 2nd, or Summer (BR-06)."
    if not db.row("SELECT 1 FROM tbl_categories WHERE category_id = ?", (body.get("category_id"),)):
        errs["category_id"] = "Choose a specialization category."
    adviser = body.get("adviser_id")
    if not db.row("SELECT 1 FROM tbl_faculty WHERE faculty_id = ?", (adviser,)):
        errs["adviser_id"] = "Choose the capstone adviser."

    proponents = body.get("proponents") or []
    clean_props = []
    for i, p in enumerate(proponents):
        name = (p.get("full_name") or "").strip()
        sid = (p.get("student_id_number") or "").strip()
        if not name and not sid:
            continue
        if not name or not re.match(r"^\d{4}-\d{4,5}$", sid):
            errs[f"proponents.{i}"] = "Each proponent needs a name and a student number like 2022-01234."
        if p.get("degree_program") not in ("BSIT", "BSCE"):
            errs[f"proponents.{i}"] = "Degree program must be BSIT or BSCE."
        email = (p.get("email") or "").strip()
        if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            errs[f"proponents.{i}"] = "Enter a valid email or leave it blank."
        clean_props.append({"full_name": name, "student_id_number": sid, "email": email or None,
                            "degree_program": p.get("degree_program"),
                            "specialization": (p.get("specialization") or "").strip() or None})
    if not clean_props:
        errs["proponents"] = "Add at least one proponent (BR-03)."

    panel = body.get("panel") or []
    clean_panel, seen = [], set()
    for p in panel:
        fid = p.get("faculty_id")
        if not fid:
            continue
        if not db.row("SELECT 1 FROM tbl_faculty WHERE faculty_id = ?", (fid,)):
            errs["panel"] = "A panel member is not in the faculty list."
        if int(fid) == int(adviser or 0):
            errs["panel"] = "The adviser cannot sit on their own group's panel (BR-05)."
        if fid in seen:
            errs["panel"] = "Each faculty member can appear on the panel only once."
        seen.add(fid)
        if p.get("panel_role") not in ("Panel Chair", "Panel Member / Evaluator"):
            errs["panel"] = "Each panel member needs a role."
        clean_panel.append({"faculty_id": int(fid), "panel_role": p.get("panel_role")})
    if sum(1 for p in clean_panel if p["panel_role"] == "Panel Chair") > 1:
        errs["panel"] = "A capstone has exactly one Panel Chair (BR-04)."

    # BR-07 / BR-08: check similarity; a close match needs the coordinator's reason.
    others = db.rows("SELECT capstone_id, title, academic_year FROM tbl_capstones WHERE capstone_id != ?",
                     (exclude_id or 0,))
    matches = similarity.rank(title, others, limit=5, minimum=similarity.THRESHOLD) if title else []
    note = (body.get("similarity_note") or "").strip()
    if matches and len(note) < 10:
        errs["similarity_note"] = (f"This title is {matches[0]['score']}% similar to an existing record. "
                                   "Explain why it should still be saved (BR-08).")
    if errs:
        raise ApiError(422, "Please fix the highlighted fields.", errs)
    return {
        "title": title, "abstract": abstract, "keywords": keywords, "academic_year": year,
        "semester": semester, "category_id": int(body["category_id"]), "adviser_id": int(adviser),
        "date_defended": body.get("date_defended") or None,
        "similarity_note": note or None, "proponents": clean_props, "panel": clean_panel,
        "matches": matches,
    }


def _save_children(cid, data):
    conn = db.connect()
    conn.execute("DELETE FROM tbl_proponents WHERE capstone_id = ?", (cid,))
    conn.execute("DELETE FROM tbl_panels WHERE capstone_id = ?", (cid,))
    for p in data["proponents"]:
        conn.execute("""INSERT INTO tbl_proponents (capstone_id, student_id_number, full_name, email, degree_program, specialization)
                        VALUES (?, ?, ?, ?, ?, ?)""",
                     (cid, p["student_id_number"], p["full_name"], p["email"], p["degree_program"], p["specialization"]))
    for p in data["panel"]:
        conn.execute("INSERT INTO tbl_panels (capstone_id, faculty_id, panel_role) VALUES (?, ?, ?)",
                     (cid, p["faculty_id"], p["panel_role"]))


def create_capstone(req):
    require(req.user, *EDITORS)
    data = _validate_capstone(req.json())
    conn = db.connect()
    with conn:
        cur = conn.execute(
            """INSERT INTO tbl_capstones (title, abstract, keywords, academic_year, semester, category_id,
                                          adviser_id, date_defended, similarity_note, created_by, defense_status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft')""",
            (data["title"], data["abstract"], data["keywords"], data["academic_year"], data["semester"],
             data["category_id"], data["adviser_id"], data["date_defended"], data["similarity_note"],
             req.user["user_id"]))
        cid = cur.lastrowid
        _save_children(cid, data)
    detail = f"Saved as Draft: {data['title']}"
    if data["matches"]:
        detail += f" | similarity override ({data['matches'][0]['score']}%): {data['similarity_note']}"
    audit(req.user, "CREATE", f"tbl_capstones:{cid}", detail, req.ip)
    return Response({"capstone_id": cid}, status=201)


def update_capstone(req, cid):
    require(req.user, *EDITORS)
    if not db.row("SELECT 1 FROM tbl_capstones WHERE capstone_id = ?", (cid,)):
        raise ApiError(404, "Capstone record not found.")
    data = _validate_capstone(req.json(), exclude_id=cid)
    conn = db.connect()
    with conn:
        conn.execute("""UPDATE tbl_capstones SET title=?, abstract=?, keywords=?, academic_year=?, semester=?,
                               category_id=?, adviser_id=?, date_defended=?, similarity_note=?, updated_at=datetime('now')
                         WHERE capstone_id = ?""",
                     (data["title"], data["abstract"], data["keywords"], data["academic_year"], data["semester"],
                      data["category_id"], data["adviser_id"], data["date_defended"], data["similarity_note"], cid))
        _save_children(cid, data)
    audit(req.user, "UPDATE", f"tbl_capstones:{cid}", f"Updated: {data['title']}", req.ip)
    return Response({"capstone_id": cid})


def missing_for_defended(cid):
    cap = db.row("SELECT * FROM tbl_capstones WHERE capstone_id = ?", (cid,))
    missing = []
    if not cap["date_defended"]:
        missing.append("Date defended")
    panel = db.rows("SELECT panel_role FROM tbl_panels WHERE capstone_id = ?", (cid,))
    if sum(1 for p in panel if p["panel_role"] == "Panel Chair") != 1:
        missing.append("Exactly one Panel Chair (BR-04)")
    if not any(p["panel_role"] == "Panel Member / Evaluator" for p in panel):
        missing.append("At least one panel evaluator (BR-04)")
    if not db.row("SELECT 1 FROM tbl_proponents WHERE capstone_id = ?", (cid,)):
        missing.append("At least one proponent (BR-03)")
    return missing


def set_status(req, cid):
    require(req.user, *EDITORS)
    cap = db.row("SELECT capstone_id, title, defense_status FROM tbl_capstones WHERE capstone_id = ?", (cid,))
    if not cap:
        raise ApiError(404, "Capstone record not found.")
    new = req.json().get("status")
    if new not in ("Draft", "Defended", "Archived"):
        raise ApiError(400, "Status must be Draft, Defended, or Archived.")
    if new in PUBLIC_STATUSES:
        missing = missing_for_defended(cid)
        if missing:
            raise ApiError(422, "This record is not complete yet.", {"missing": missing})
    db.execute("UPDATE tbl_capstones SET defense_status = ?, updated_at = datetime('now') WHERE capstone_id = ?",
               (new, cid))
    audit(req.user, "STATUS_CHANGE", f"tbl_capstones:{cid}", f"{cap['defense_status']} -> {new}: {cap['title']}", req.ip)
    return Response({"capstone_id": cid, "defense_status": new})


def delete_capstone(req, cid):
    require(req.user, "Admin")  # BR-12
    cap = db.row("SELECT title, manuscript_pdf_url FROM tbl_capstones WHERE capstone_id = ?", (cid,))
    if not cap:
        raise ApiError(404, "Capstone record not found.")
    db.execute("DELETE FROM tbl_capstones WHERE capstone_id = ?", (cid,))
    if cap["manuscript_pdf_url"]:
        try:
            os.remove(os.path.join(db.MANUSCRIPT_DIR, cap["manuscript_pdf_url"]))
        except OSError:
            pass
    audit(req.user, "DELETE", f"tbl_capstones:{cid}", f"Deleted: {cap['title']}", req.ip)
    return Response({"ok": True})


def upload_manuscript(req, cid):
    require(req.user, *EDITORS)
    cap = db.row("SELECT title, manuscript_pdf_url FROM tbl_capstones WHERE capstone_id = ?", (cid,))
    if not cap:
        raise ApiError(404, "Capstone record not found.")
    if req.length > MAX_PDF_BYTES:
        raise ApiError(413, "The file is larger than 50 MB (BR-09).")
    data = req.raw()
    if not data.startswith(b"%PDF-") or "pdf" not in req.headers.get("Content-Type", ""):
        raise ApiError(415, "Only PDF files can be uploaded (BR-09).")
    name = f"capstone-{cid}-{security.secrets.token_hex(6)}.pdf"
    with open(os.path.join(db.MANUSCRIPT_DIR, name), "wb") as fh:
        fh.write(data)
    if cap["manuscript_pdf_url"]:
        try:
            os.remove(os.path.join(db.MANUSCRIPT_DIR, cap["manuscript_pdf_url"]))
        except OSError:
            pass
    db.execute("UPDATE tbl_capstones SET manuscript_pdf_url = ?, updated_at = datetime('now') WHERE capstone_id = ?",
               (name, cid))
    audit(req.user, "UPLOAD", f"tbl_capstones:{cid}",
          f"Manuscript uploaded ({len(data) // 1024} KB): {req.headers.get('X-Filename', 'file.pdf')}", req.ip)
    return Response({"ok": True, "size": len(data)})


def serve_manuscript(req, cid):
    if not security.check_file_sig(cid, req.query.get("t", "")):
        raise ApiError(403, "This manuscript link has expired. Reopen the record.")
    cap = db.row("SELECT manuscript_pdf_url FROM tbl_capstones WHERE capstone_id = ?", (cid,))
    if not cap or not cap["manuscript_pdf_url"]:
        raise ApiError(404, "No manuscript is available for this record.")
    with open(os.path.join(db.MANUSCRIPT_DIR, cap["manuscript_pdf_url"]), "rb") as fh:
        return Response(fh.read(), content_type="application/pdf",
                        headers={"Content-Disposition": f'inline; filename="capstone-{cid}.pdf"',
                                 "Cache-Control": "private, no-store"})


# ------------------------------------------------------------------ similarity

def check_similarity(req):
    require(req.user)
    body = req.json()
    title = (body.get("title") or "").strip()
    if len(title) < 5:
        return Response({"results": [], "top": 0, "threshold": similarity.THRESHOLD})
    candidates = db.rows("""SELECT c.capstone_id, c.title, c.academic_year, c.defense_status, cat.category_name
                              FROM tbl_capstones c JOIN tbl_categories cat USING (category_id)
                             WHERE c.capstone_id != ?""", (body.get("exclude_id") or 0,))
    if req.user["role"] not in EDITORS:
        candidates = [c for c in candidates if c["defense_status"] in PUBLIC_STATUSES]
    results = similarity.rank(title, candidates)
    return Response({"results": results, "top": results[0]["score"] if results else 0,
                     "threshold": similarity.THRESHOLD})


# ------------------------------------------------------------------ faculty

def list_faculty(req):
    require(req.user)
    data = db.rows("""SELECT f.*,
                        (SELECT COUNT(*) FROM tbl_capstones c WHERE c.adviser_id = f.faculty_id) AS advised,
                        (SELECT COUNT(*) FROM tbl_panels p WHERE p.faculty_id = f.faculty_id) AS paneled,
                        (SELECT COUNT(*) FROM tbl_panels p WHERE p.faculty_id = f.faculty_id AND p.panel_role = 'Panel Chair') AS chaired
                        FROM tbl_faculty f ORDER BY f.full_name""")
    if req.user["role"] == "Faculty":
        data = [f for f in data if f["faculty_id"] == req.user.get("faculty_id")]
    elif req.user["role"] == "Student":
        raise ApiError(403, "Advising and panel history is for faculty and coordinators.")
    return Response({"faculty": data})


def faculty_history(req, fid):
    require(req.user, "Faculty", *EDITORS)
    if req.user["role"] == "Faculty" and req.user.get("faculty_id") != fid:
        raise ApiError(403, "Faculty members can view only their own history.")
    fac = db.row("SELECT * FROM tbl_faculty WHERE faculty_id = ?", (fid,))
    if not fac:
        raise ApiError(404, "Faculty member not found.")
    advised = db.rows("""SELECT c.capstone_id, c.title, c.academic_year, c.semester, c.defense_status,
                                cat.category_name, 'Adviser' AS role
                           FROM tbl_capstones c JOIN tbl_categories cat USING (category_id)
                          WHERE c.adviser_id = ?""", (fid,))
    paneled = db.rows("""SELECT c.capstone_id, c.title, c.academic_year, c.semester, c.defense_status,
                                cat.category_name, p.panel_role AS role
                           FROM tbl_panels p JOIN tbl_capstones c USING (capstone_id)
                           JOIN tbl_categories cat ON cat.category_id = c.category_id
                          WHERE p.faculty_id = ?""", (fid,))
    items = sorted(advised + paneled, key=lambda r: (r["academic_year"], r["title"]), reverse=True)
    by_year = {}
    for it in items:
        y = by_year.setdefault(it["academic_year"], {"advised": 0, "panel": 0, "chair": 0})
        if it["role"] == "Adviser":
            y["advised"] += 1
        else:
            y["panel"] += 1
            if it["role"] == "Panel Chair":
                y["chair"] += 1
    return Response({"faculty": fac, "items": items, "by_year": by_year,
                     "totals": {"advised": len(advised), "panel": len(paneled),
                                "chair": sum(1 for p in paneled if p["role"] == "Panel Chair")}})


def create_faculty(req):
    require(req.user, *EDITORS)
    b = req.json()
    name = (b.get("full_name") or "").strip()
    if len(name) < 4:
        raise ApiError(422, "Enter the faculty member's full name.", {"full_name": "Required."})
    fid = db.execute("INSERT INTO tbl_faculty (full_name, academic_rank, department, email, contact_number) VALUES (?, ?, ?, ?, ?)",
                     (name, b.get("academic_rank") or "Instructor I", b.get("department") or "FaCET",
                      b.get("email") or None, b.get("contact_number") or None))
    audit(req.user, "CREATE", f"tbl_faculty:{fid}", f"Faculty added: {name}", req.ip)
    return Response({"faculty_id": fid}, status=201)


# ------------------------------------------------------------------ analytics & export

def _report_filter(q):
    where, params = [f"c.defense_status IN {PUBLIC_STATUSES}"], []
    if q.get("year"):
        where.append("c.academic_year = ?")
        params.append(q["year"])
    if q.get("category"):
        where.append("c.category_id = ?")
        params.append(_int(q["category"], "category"))
    if q.get("program"):
        where.append("EXISTS (SELECT 1 FROM tbl_proponents p WHERE p.capstone_id = c.capstone_id AND p.degree_program = ?)")
        params.append(q["program"])
    return " AND ".join(where), params


def analytics(req):
    require(req.user, *EDITORS)
    where, params = _report_filter(req.query)
    base = f"FROM tbl_capstones c JOIN tbl_categories cat USING (category_id) WHERE {where}"
    by_year = db.rows(f"SELECT c.academic_year AS label, COUNT(*) AS value {base} GROUP BY c.academic_year ORDER BY c.academic_year", params)
    by_cat = db.rows(f"SELECT cat.category_name AS label, COUNT(*) AS value {base} GROUP BY cat.category_name ORDER BY value DESC", params)
    trend = db.rows(f"""SELECT c.academic_year AS year, cat.category_name AS category, COUNT(*) AS value
                        {base} GROUP BY c.academic_year, cat.category_name ORDER BY c.academic_year""", params)
    totals = db.row(f"""SELECT COUNT(*) AS capstones, SUM(c.manuscript_pdf_url IS NOT NULL) AS manuscripts,
                               SUM(c.defense_status = 'Archived') AS archived {base}""", params)
    totals["proponents"] = db.row(f"SELECT COUNT(*) AS n FROM tbl_proponents p JOIN tbl_capstones c USING (capstone_id) "
                                  f"JOIN tbl_categories cat ON cat.category_id = c.category_id WHERE {where}", params)["n"]
    totals["drafts"] = db.row("SELECT COUNT(*) AS n FROM tbl_capstones WHERE defense_status = 'Draft'")["n"]
    top_advisers = db.rows(f"""SELECT f.full_name AS label, COUNT(*) AS value {base.replace('WHERE', 'JOIN tbl_faculty f ON f.faculty_id = c.adviser_id WHERE', 1)}
                               GROUP BY f.faculty_id ORDER BY value DESC, f.full_name LIMIT 6""", params)
    recent = db.rows("""SELECT a.timestamp, a.action_type, a.details, u.full_name FROM tbl_audit_logs a
                        LEFT JOIN tbl_users u USING (user_id) WHERE a.action_type != 'LOGIN'
                        ORDER BY a.log_id DESC LIMIT 6""")
    return Response({"by_year": by_year, "by_category": by_cat, "trend": trend, "totals": totals,
                     "top_advisers": top_advisers, "recent": recent})


def export_roster(req):
    require(req.user, *EDITORS)
    fmt = req.query.get("format", "csv")
    where, params = _report_filter(req.query)
    data = db.rows(f"""SELECT c.capstone_id, c.title, c.academic_year, c.semester, cat.category_name,
                              f.full_name AS adviser, c.defense_status, c.date_defended,
                              (SELECT group_concat(p.full_name || ' (' || p.degree_program || ')', '; ')
                                 FROM tbl_proponents p WHERE p.capstone_id = c.capstone_id) AS proponents,
                              (SELECT group_concat(fx.full_name || CASE WHEN pn.panel_role = 'Panel Chair' THEN ' [Chair]' ELSE '' END, '; ')
                                 FROM tbl_panels pn JOIN tbl_faculty fx USING (faculty_id) WHERE pn.capstone_id = c.capstone_id) AS panel
                         FROM tbl_capstones c JOIN tbl_categories cat USING (category_id)
                         JOIN tbl_faculty f ON f.faculty_id = c.adviser_id
                        WHERE {where} ORDER BY c.academic_year DESC, c.title""", params)
    if not data:
        raise ApiError(404, "No defended capstones match this filter, so no file was created.")
    label = req.query.get("year") or "all-years"
    stamp = datetime.date.today().isoformat()
    audit(req.user, "EXPORT", "tbl_capstones", f"{fmt.upper()} roster, {len(data)} records, filter: {label}", req.ip)
    cols = ["capstone_id", "title", "academic_year", "semester", "category_name", "proponents", "adviser",
            "panel", "defense_status", "date_defended"]
    if fmt == "csv":
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["ID", "Title", "Academic Year", "Semester", "Category", "Proponents", "Adviser",
                    "Panel", "Status", "Date Defended"])
        for r in data:
            w.writerow([r[c] or "" for c in cols])
        return Response(("﻿" + buf.getvalue()).encode("utf-8"), content_type="text/csv; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="facet-repo-roster-{label}-{stamp}.csv"'})
    doc = pdfgen.Doc()
    doc.heading("FaCET-Repo  -  Defended Capstone Roster", 17)
    doc.para(f"Faculty of Computing, Engineering, and Technology, Davao Oriental State University", 10)
    doc.para(f"Filter: {label}   |   Records: {len(data)}   |   Generated {stamp} by {req.user['full_name']}", 9)
    doc.table(["Title", "A.Y. / Sem", "Category", "Proponents", "Adviser / Panel"],
              [[r["title"], f"{r['academic_year']} {r['semester']}", r["category_name"], r["proponents"] or "",
                f"{r['adviser']} | {r['panel'] or '-'}"] for r in data],
              [170, 62, 70, 105, 105])
    disposition = "inline" if req.query.get("inline") else "attachment"
    return Response(doc.build(), content_type="application/pdf",
                    headers={"Content-Disposition": f'{disposition}; filename="facet-repo-roster-{label}-{stamp}.pdf"'})


# ------------------------------------------------------------------ users & audit

def list_users(req):
    require(req.user, "Admin")
    return Response({"users": db.rows("""SELECT u.user_id, u.full_name, u.email, u.role, u.department, u.status,
                                                u.created_at, f.faculty_id
                                           FROM tbl_users u LEFT JOIN tbl_faculty f USING (user_id)
                                          ORDER BY u.role, u.full_name""")})


def create_user(req):
    require(req.user, "Admin")  # BR-01
    b = req.json()
    errs = {}
    name, email = (b.get("full_name") or "").strip(), (b.get("email") or "").strip().lower()
    if len(name) < 4:
        errs["full_name"] = "Enter the full name."
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        errs["email"] = "Enter a valid email."
    elif db.row("SELECT 1 FROM tbl_users WHERE email = ?", (email,)):
        errs["email"] = "This email is already in use."
    if b.get("role") not in ("Admin", "Coordinator", "Faculty", "Student"):
        errs["role"] = "Choose a role."
    problem = security.password_problem(b.get("password") or "")
    if problem:
        errs["password"] = problem
    if errs:
        raise ApiError(422, "Please fix the highlighted fields.", errs)
    uid = db.execute("INSERT INTO tbl_users (full_name, email, password_hash, role, department) VALUES (?, ?, ?, ?, ?)",
                     (name, email, security.hash_password(b["password"]), b["role"], b.get("department") or "FaCET"))
    if b["role"] == "Faculty":
        existing = db.row("SELECT faculty_id FROM tbl_faculty WHERE full_name = ? AND user_id IS NULL", (name,))
        if existing:
            db.execute("UPDATE tbl_faculty SET user_id = ?, email = ? WHERE faculty_id = ?", (uid, email, existing["faculty_id"]))
        else:
            db.execute("INSERT INTO tbl_faculty (user_id, full_name, email) VALUES (?, ?, ?)", (uid, name, email))
    audit(req.user, "CREATE", f"tbl_users:{uid}", f"Account created: {email} as {b['role']}", req.ip)
    return Response({"user_id": uid}, status=201)


def update_user(req, uid):
    require(req.user, "Admin")
    b = req.json()
    user = db.row("SELECT * FROM tbl_users WHERE user_id = ?", (uid,))
    if not user:
        raise ApiError(404, "User not found.")
    role = b.get("role", user["role"])
    status = b.get("status", user["status"])
    if role not in ("Admin", "Coordinator", "Faculty", "Student") or status not in ("Active", "Inactive"):
        raise ApiError(400, "Invalid role or status.")
    if uid == req.user["user_id"] and (status != "Active" or role != "Admin"):
        raise ApiError(400, "You cannot deactivate or demote your own account.")
    db.execute("UPDATE tbl_users SET role = ?, status = ? WHERE user_id = ?", (role, status, uid))
    if status == "Inactive":
        db.execute("DELETE FROM tbl_sessions WHERE user_id = ?", (uid,))
    if b.get("password"):
        problem = security.password_problem(b["password"])
        if problem:
            raise ApiError(422, problem, {"password": problem})
        db.execute("UPDATE tbl_users SET password_hash = ? WHERE user_id = ?", (security.hash_password(b["password"]), uid))
    changes = [f"{k}: {user[k]} -> {v}" for k, v in (("role", role), ("status", status)) if user[k] != v]
    if b.get("password"):
        changes.append("password reset")
    audit(req.user, "UPDATE", f"tbl_users:{uid}", f"{user['email']}: " + (", ".join(changes) or "no change"), req.ip)
    return Response({"ok": True})


def audit_logs(req):
    require(req.user, "Admin")  # BR-13
    q = req.query
    where, params = [], []
    if q.get("user"):
        where.append("a.user_id = ?")
        params.append(_int(q["user"], "user"))
    if q.get("action"):
        where.append("a.action_type = ?")
        params.append(q["action"])
    if q.get("from"):
        where.append("date(a.timestamp) >= date(?)")
        params.append(q["from"])
    if q.get("to"):
        where.append("date(a.timestamp) <= date(?)")
        params.append(q["to"])
    sql = ("SELECT a.*, u.full_name, u.role FROM tbl_audit_logs a LEFT JOIN tbl_users u USING (user_id)"
           + (" WHERE " + " AND ".join(where) if where else "") + " ORDER BY a.log_id DESC LIMIT 500")
    return Response({"logs": db.rows(sql, params)})


def run_backup(req):
    require(req.user, "Admin")
    path = db.backup("manual")
    audit(req.user, "EXPORT", "database", f"Manual backup: {os.path.basename(path)}", req.ip)
    return Response({"file": os.path.basename(path)})


ROUTES = [
    ("POST", r"/api/auth/login$", login),
    ("POST", r"/api/auth/logout$", logout),
    ("GET", r"/api/auth/me$", me),
    ("GET", r"/api/meta$", meta),
    ("GET", r"/api/capstones$", search_capstones),
    ("POST", r"/api/capstones$", create_capstone),
    ("GET", r"/api/capstones/(\d+)$", get_capstone),
    ("PUT", r"/api/capstones/(\d+)$", update_capstone),
    ("DELETE", r"/api/capstones/(\d+)$", delete_capstone),
    ("POST", r"/api/capstones/(\d+)/status$", set_status),
    ("POST", r"/api/capstones/(\d+)/manuscript$", upload_manuscript),
    ("GET", r"/api/capstones/(\d+)/manuscript$", serve_manuscript),
    ("POST", r"/api/similarity$", check_similarity),
    ("GET", r"/api/faculty$", list_faculty),
    ("POST", r"/api/faculty$", create_faculty),
    ("GET", r"/api/faculty/(\d+)$", faculty_history),
    ("GET", r"/api/analytics$", analytics),
    ("GET", r"/api/export$", export_roster),
    ("GET", r"/api/users$", list_users),
    ("POST", r"/api/users$", create_user),
    ("PUT", r"/api/users/(\d+)$", update_user),
    ("GET", r"/api/audit$", audit_logs),
    ("POST", r"/api/backup$", run_backup),
]
ROUTES = [(m, re.compile(p), h) for m, p, h in ROUTES]
