"""Builds the Milestone 5 and Milestone 6 Word documents from the screenshots in docs/img.

Usage: python docs/build_docs.py
"""
import os
import sqlite3
import sys

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HERE, "img")
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

GREEN = RGBColor(0x04, 0x78, 0x57)
INK = RGBColor(0x0F, 0x17, 0x2A)
MUTED = RGBColor(0x64, 0x74, 0x8B)
DATE = "November 10, 2026"


# ------------------------------------------------------------------ helpers
def new_doc():
    d = Document()
    sec = d.sections[0]
    sec.page_width, sec.page_height = Cm(21.59), Cm(27.94)
    sec.left_margin = sec.right_margin = Cm(2.2)
    sec.top_margin = sec.bottom_margin = Cm(2.0)
    st = d.styles["Normal"]
    st.font.name = "Calibri"
    st.font.size = Pt(11)
    st.element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
    st.paragraph_format.space_after = Pt(6)
    st.paragraph_format.line_spacing = 1.15
    for lvl, size in ((1, 15), (2, 12.5), (3, 11.5)):
        h = d.styles[f"Heading {lvl}"]
        h.font.name = "Calibri"
        h.font.size = Pt(size)
        h.font.bold = True
        h.font.color.rgb = GREEN if lvl == 1 else INK
        h.element.rPr.rFonts.set(qn("w:asciiTheme"), "")
        h.paragraph_format.space_before = Pt(14 if lvl == 1 else 10)
        h.paragraph_format.space_after = Pt(6)
    return d


def shade(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_color)
    tcPr.append(shd)


def table(d, headers, rows, widths=None, font=9.5):
    t = d.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]
        c.text = ""
        r = c.paragraphs[0].add_run(h)
        r.bold, r.font.size = True, Pt(font)
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        shade(c, "00A847")
    for ri, row in enumerate(rows):
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            text = str(v)
            bold = text.startswith("**") and text.endswith("**")
            run = p.add_run(text.strip("*"))
            run.font.size = Pt(font)
            run.bold = bold
            if ri % 2:
                shade(cells[i], "F1F8F4")
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Cm(w)
    d.add_paragraph()
    return t


def figure(d, name, caption, width=17.0):
    path = os.path.join(IMG, name)
    if not os.path.exists(path):
        p = d.add_paragraph(f"[Missing image: {name}]")
        p.runs[0].font.color.rgb = RGBColor(0xF4, 0x3F, 0x5E)
        return
    # Google Docs drops large PNGs when converting, so embed compressed JPEGs.
    from PIL import Image
    jpg_dir = os.path.join(HERE, "img_jpg")
    os.makedirs(jpg_dir, exist_ok=True)
    jpg = os.path.join(jpg_dir, os.path.splitext(name)[0] + ".jpg")
    im = Image.open(path).convert("RGB")
    if im.width > 1200:
        im = im.resize((1200, round(im.height * 1200 / im.width)), Image.LANCZOS)
    im.save(jpg, "JPEG", quality=82, optimize=True)
    d.add_picture(jpg, width=Cm(width))
    d.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    p = d.add_paragraph(caption)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.runs[0].italic = True
    p.runs[0].font.size = Pt(9.5)
    p.runs[0].font.color.rgb = MUTED


def bullets(d, items):
    for it in items:
        p = d.add_paragraph(style="List Bullet")
        if isinstance(it, tuple):
            p.add_run(it[0]).bold = True
            p.add_run(it[1])
        else:
            p.add_run(it)


def para(d, text, italic=False, size=None):
    p = d.add_paragraph(text)
    if italic:
        p.runs[0].italic = True
    if size:
        p.runs[0].font.size = Pt(size)
    return p


def cover(d, title, milestone):
    p = d.add_paragraph()
    r = p.add_run(title)
    r.bold, r.font.size, r.font.color.rgb = True, Pt(24), GREEN
    p = d.add_paragraph()
    r = p.add_run("ITP 133 – Systems Integration and Architecture · Section 3D")
    r.font.size, r.font.color.rgb = Pt(11), MUTED
    for k, v in (("Project", "FaCET-Repo: Centralized Web-Based Capstone Title Repository and Archival Management System"),
                 ("Team", "Team Tibo"), ("Milestone", milestone), ("Date", DATE)):
        p = d.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        p.add_run(f"{k}: ").bold = True
        p.add_run(v)
    p = d.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    r = p.add_run("Prepared by: Alex B. Carloman Jr., Ramil C. Reyes Jr., Mary Magdalena Colyama, Queenie Mae N. Recitas, "
                  "Jera Mae Maigon, Daisybeth P. Tibo, Benedict L. Deala, Jcarl Nino R. Lamanilao, Leo James M. Dinoy, "
                  "Mickaela M. Fernandez")
    r.font.size, r.font.color.rgb = Pt(9.5), MUTED


# ------------------------------------------------------------------ data dictionary (from the live schema)
DESCRIPTIONS = {
    "tbl_users": ("System accounts and their roles (FR-01).", {
        "user_id": "Unique account identifier.", "full_name": "Display name.", "email": "Sign-in email; unique, case-insensitive.",
        "password_hash": "scrypt hash with per-user salt; never plain text (NFR-03).",
        "role": "Admin, Coordinator, Faculty, or Student (BR-01).", "department": "Owning department; default FaCET.",
        "status": "Active or Inactive; inactive users cannot sign in.", "created_at": "Creation timestamp."}),
    "tbl_sessions": ("Server-side login sessions behind the HttpOnly cookie.", {
        "token": "Random 256-bit session token.", "user_id": "Signed-in account.", "expires_at": "Session expiry (8 hours).",
        "created_at": "Sign-in time."}),
    "tbl_categories": ("Specialization categories used to classify capstones.", {
        "category_id": "Unique category identifier.", "category_name": "e.g. Web Systems, IoT & Embedded Systems.",
        "description": "Short explanation shown in reports."}),
    "tbl_faculty": ("Faculty who serve as advisers and panel members (FR-06).", {
        "faculty_id": "Unique faculty identifier.", "user_id": "Linked account, if the faculty member can sign in (0..1).",
        "full_name": "Name with title.", "academic_rank": "e.g. Instructor I, Associate Professor II.",
        "department": "Department; default FaCET.", "email": "Contact email.", "contact_number": "Mobile number."}),
    "tbl_capstones": ("One record per capstone project (FR-02).", {
        "capstone_id": "Unique record identifier (shown as FR-0001).", "title": "Full title; checked for similarity (BR-07).",
        "abstract": "Executive abstract; minimum 50 characters.", "keywords": "Comma-separated keywords.",
        "academic_year": "YYYY-YYYY with consecutive years (BR-06).", "semester": "1st, 2nd, or Summer (BR-06).",
        "category_id": "Specialization category.", "adviser_id": "Capstone adviser (exactly one, BR-03).",
        "manuscript_pdf_url": "Stored PDF file name; served only through signed links (BR-10).",
        "defense_status": "Draft, Defended, or Archived; only Defended/Archived are public (BR-11).",
        "date_defended": "Defense date; required before publishing.",
        "similarity_note": "Coordinator's reason for keeping a title that scored 70% or higher (BR-08).",
        "created_by": "Account that registered the record.", "created_at": "Creation timestamp.", "updated_at": "Last change timestamp."}),
    "tbl_proponents": ("Student members of each capstone team.", {
        "proponent_id": "Unique identifier.", "capstone_id": "Capstone the student belongs to; deleted with it.",
        "student_id_number": "Student number, format 2022-01234; hidden from guests (BR-14).", "full_name": "Student name.",
        "email": "Optional contact email.", "degree_program": "BSIT or BSCE.", "specialization": "Track or specialization.",
        "created_at": "Creation timestamp."}),
    "tbl_panels": ("Defense panel assignments (BR-04, BR-05).", {
        "panel_assignment_id": "Unique identifier.", "capstone_id": "Capstone defended.", "faculty_id": "Panel member.",
        "panel_role": "Panel Chair or Panel Member / Evaluator.", "assigned_date": "Date of the assignment."}),
    "tbl_audit_logs": ("Append-only audit trail (FR-08, BR-13).", {
        "log_id": "Sequential entry number.", "user_id": "Account that acted; null for system.",
        "action_type": "CREATE, UPDATE, DELETE, STATUS_CHANGE, UPLOAD, EXPORT, or LOGIN.",
        "record_affected": "Table and key, e.g. tbl_capstones:12.", "details": "Human-readable summary of the change.",
        "timestamp": "When it happened (UTC).", "ip_address": "Client IP address."}),
}


def dictionary_rows(conn, table_name):
    fks = {r[3]: f"FK → {r[2]}.{r[4]}" for r in conn.execute(f"PRAGMA foreign_key_list({table_name})")}
    uniques = set()
    for idx in conn.execute(f"PRAGMA index_list({table_name})"):
        if idx[2]:
            cols = [c[2] for c in conn.execute(f"PRAGMA index_info({idx[1]})")]
            if len(cols) == 1:
                uniques.add(cols[0])
    out = []
    for cid, name, ctype, notnull, default, pk in conn.execute(f"PRAGMA table_info({table_name})"):
        key = "PK" if pk else fks.get(name, "")
        if name in uniques and not pk:
            key = (key + " · UQ").strip(" ·")
        out.append([name, ctype, key, "No" if (notnull or pk) else "Yes",
                    DESCRIPTIONS[table_name][1].get(name, "")])
    return out


# ------------------------------------------------------------------ Milestone 5
def milestone5():
    d = new_doc()
    cover(d, "FaCET-Repo System Design", "5 – System Design")

    d.add_heading("I. Introduction", 1)
    para(d, "This document presents the system design of FaCET-Repo. It turns the requirements in Milestone 3 and the use cases "
            "in Milestone 4 into a concrete design: the system architecture, the entity relationship diagram, the data dictionary, "
            "the wireframes, the UI/UX design, and the system navigation. The design was implemented in Milestone 6, so the "
            "screens shown here are taken from the working system.")
    para(d, "Design decisions in this milestone also resolve the six clarifications raised in Milestone 3, section V.F "
            "(see section III.C).")

    d.add_heading("II. System Architecture", 1)
    figure(d, "m5_architecture.png", "Figure 1. FaCET-Repo three-tier system architecture")
    para(d, "FaCET-Repo uses the three-tier client–server architecture described in the proposal. Each tier has one job and "
            "talks only to the tier next to it.")
    d.add_heading("A. Tiers", 2)
    table(d, ["Tier", "Component", "Responsibility"], [
        ["1. Presentation", "Single-page web app (HTML5, CSS3, JavaScript ES modules)",
         "Renders every screen in the browser, routes between screens without reloading, escapes all output to prevent XSS, "
         "and calls the API with JSON. Works on desktop, tablet, and phone."],
        ["2. Application", "Python 3 REST API (server.py, app/*.py)",
         "Authentication and role-based access, validation of every business rule (BR-01 to BR-14), search, title similarity "
         "scoring, PDF upload and signed downloads, analytics, PDF/CSV exports, audit logging, and scheduled backups."],
        ["3. Data", "SQLite relational database, manuscript file store, backup folder",
         "Stores the normalized records with foreign keys enforced, keeps manuscripts as PDF files with random names, and "
         "keeps daily database snapshots."],
    ], [3, 5, 9])
    d.add_heading("B. Technology stack", 2)
    para(d, "Milestone 3 left the final stack to this phase. The team chose tools that need no paid licenses and no extra "
            "installation on university servers, in line with the economic feasibility in the proposal.")
    table(d, ["Layer", "Choice", "Reason"], [
        ["Frontend", "HTML5, CSS3, vanilla JavaScript (ES modules)", "Runs in any modern browser with no build step; matches the proposal's HTML5/CSS3 option."],
        ["Backend", "Python 3 standard library (http.server, sqlite3, hashlib, csv)", "Matches the proposal's Python option; zero third-party packages to install or patch."],
        ["Database", "SQLite 3 (3NF schema, foreign keys, triggers, indexes)", "Relational and ACID; one file that is easy to back up. The schema uses standard SQL and can move to PostgreSQL or MySQL if FaCET outgrows it."],
        ["File storage", "storage/manuscripts on the server", "PDFs are served only through signed, expiring links."],
        ["Reports", "Built-in PDF writer and CSV export", "Printable rosters and Excel-compatible files without paid libraries."],
        ["Deployment", "One Python process behind an HTTPS reverse proxy (Nginx or Caddy, TLS 1.3)", "Fits existing university servers or a low-cost cloud VM."],
    ], [3, 6, 8])
    d.add_heading("C. Security design", 2)
    bullets(d, [
        ("Passwords: ", "hashed with scrypt (memory-hard, per-user salt), comparable to bcrypt cost 12 required by NFR-03."),
        ("Sessions: ", "random 256-bit tokens in an HttpOnly, SameSite=Strict cookie; sessions expire after 8 hours and end immediately when an account is deactivated."),
        ("Access control: ", "every endpoint checks the role server-side; hiding a button in the UI is never the only protection."),
        ("SQL injection: ", "all queries use parameters; user text is never joined into SQL."),
        ("XSS: ", "the frontend escapes every value by default, and a Content-Security-Policy header blocks inline scripts."),
        ("CSRF: ", "SameSite cookies plus an Origin check on every POST, PUT, and DELETE."),
        ("Manuscripts: ", "stored under random names and served only through HMAC-signed links that expire after 30 minutes."),
        ("Audit: ", "the audit table has database triggers that block UPDATE and DELETE, so no role can alter history (BR-13)."),
    ])

    d.add_heading("III. Entity Relationship Diagram", 1)
    figure(d, "m5_erd.png", "Figure 2. FaCET-Repo entity relationship diagram")
    d.add_heading("A. Entities", 2)
    para(d, "The database has eight tables in Third Normal Form. The seven tables named in the proposal are kept; "
            "tbl_sessions is added to hold sign-in sessions on the server.")
    d.add_heading("B. Relationships", 2)
    table(d, ["Parent", "Child", "Cardinality", "Meaning"], [
        ["tbl_users", "tbl_faculty", "1 : 0..1", "A faculty member may have one sign-in account."],
        ["tbl_users", "tbl_sessions", "1 : N", "An account can be signed in on several devices."],
        ["tbl_users", "tbl_capstones", "1 : N", "The account that registered each record (created_by)."],
        ["tbl_users", "tbl_audit_logs", "1 : N", "Every logged action names the account that did it."],
        ["tbl_categories", "tbl_capstones", "1 : N", "Each capstone belongs to one specialization category."],
        ["tbl_faculty", "tbl_capstones", "1 : N", "Each capstone has exactly one adviser (adviser_id)."],
        ["tbl_faculty", "tbl_panels", "1 : N", "A faculty member serves on many panels."],
        ["tbl_capstones", "tbl_panels", "1 : N", "A capstone has one Panel Chair and one or more evaluators."],
        ["tbl_capstones", "tbl_proponents", "1 : N", "A capstone has one or more student proponents."],
    ], [3.2, 3.2, 2.4, 8.2])
    d.add_heading("C. Changes that resolve the Milestone 3 clarifications", 2)
    table(d, ["No.", "Milestone 3 issue", "Design decision"], [
        ["1", "Five roles in scope, four in FR-01", "Four account roles in tbl_users.role. Guest Viewer is public access without an account."],
        ["2", "defense_status had no draft state", "defense_status is Draft, Defended, or Archived. New records start as Draft and are hidden from search (BR-11)."],
        ["3", "Audit action types missed status changes", "action_type adds STATUS_CHANGE, UPLOAD, and LOGIN."],
        ["4", "No similarity threshold", "70% threshold (BR-07). Saving a close match requires a reason, stored in similarity_note (BR-08)."],
        ["5", "Zero data loss vs. 24-hour backups", "Each save is one database transaction, so an interrupted request saves nothing partial. Backups run every 24 hours (RPO 24 h)."],
        ["6", "Two storage designs for manuscripts", "One design: files on the server with random names, served only through signed, expiring links."],
    ], [1.2, 5, 10.8])

    d.add_heading("IV. Data Dictionary", 1)
    para(d, "Types follow SQLite storage classes. Key: PK primary key, FK foreign key, UQ unique. Null: whether the field may be empty.")
    from app import db
    conn = sqlite3.connect(db.DB_PATH)
    for name in ("tbl_users", "tbl_faculty", "tbl_categories", "tbl_capstones", "tbl_proponents", "tbl_panels",
                 "tbl_audit_logs", "tbl_sessions"):
        d.add_heading(name, 3)
        para(d, DESCRIPTIONS[name][0], italic=True, size=10)
        table(d, ["Field", "Type", "Key", "Null", "Description"], dictionary_rows(conn, name), [3.6, 2.0, 3.2, 1.2, 7.0], font=9)
    d.add_heading("Database rules enforced in the schema", 3)
    bullets(d, [
        "CHECK constraints on role, status, semester, degree_program, panel_role, defense_status, and action_type.",
        "academic_year must match the pattern YYYY-YYYY; the API also checks that the years are consecutive.",
        "UNIQUE (capstone_id, faculty_id) in tbl_panels so a faculty member appears once per panel.",
        "ON DELETE CASCADE for proponents and panels; ON DELETE RESTRICT for categories and advisers in use.",
        "Indexes on academic_year, defense_status, category_id, adviser_id, and the panel and proponent foreign keys for fast search (NFR-01).",
        "Triggers trg_audit_no_update and trg_audit_no_delete make the audit log append-only.",
    ])

    d.add_heading("V. Wireframes", 1)
    figure(d, "m5_wireframes.png", "Figure 3. Low-fidelity wireframes of the main screens")
    table(d, ["Wireframe", "Screen", "Purpose"], [
        ["A", "Role picker", "First screen: the user picks Guest, Student, Faculty, Coordinator, or Administrator."],
        ["B", "Console home", "App tiles on the left, featured capstone banners on the right, statistics strip, guided tour."],
        ["C", "Search results", "Search bar, filter chips, and a grid of result cards (Public Search & Discovery Portal)."],
        ["D", "Capstone details + PDF", "Full dossier: abstract, proponents, adviser, panel, and the manuscript viewer."],
        ["E", "Registration wizard", "Four-step Coordinator Data Entry Wizard with a live duplicate gauge beside the form."],
        ["F", "Analytics dashboard", "KPIs, charts by year and category, and the PDF/CSV export buttons."],
    ], [2.2, 4, 10.8])

    d.add_heading("VI. UI/UX Design", 1)
    d.add_heading("A. Design concept", 2)
    para(d, "The interface is styled as a friendly game-console menu. Users land on a role picker, then a home screen of large "
            "app tiles they can open with the mouse, touch, or arrow keys. The style is meant to make an archive tool feel "
            "approachable to students while staying clear and fast for coordinators.")
    d.add_heading("B. Visual style guide", 2)
    table(d, ["Element", "Specification"], [
        ["Primary color", "FaCET green #00A847, with emerald #10B981 and mint #D1FAE5 for highlights"],
        ["Neutrals", "Ink #0F172A for text, slate #64748B for secondary text, background #E9EFF6 with a dotted grid"],
        ["Category colors", "Web sky blue, Mobile violet, IoT amber, AI rose, Enterprise emerald — used on cards and charts"],
        ["Status colors", "Green = Defended, amber = Draft, gray = Archived, rose = errors and likely duplicates"],
        ["Typography", "Outfit (headings, 800–900 weight), Fredoka (body), Pixelify Sans (console labels), monospace for IDs and times"],
        ["Shapes", "22 px rounded corners, pill-shaped top bar and buttons, soft shadows, glassy translucent panels"],
        ["Motion", "Short spring animations on open and hover, 3D tilt on tiles, confetti when a record is saved; all motion turns off when the device asks for reduced motion"],
        ["Themes", "Light and night modes, chosen from the top bar and remembered per browser"],
    ], [4, 13])
    d.add_heading("C. Usability and accessibility (NFR-04)", 2)
    bullets(d, [
        "Responsive layouts for desktop, tablet, and phone; tiles drop to two columns and the top bar trims on small screens.",
        "Every control is reachable by keyboard: arrow keys on the home tiles, Esc to go home, Ctrl+K for the command palette, / to focus search.",
        "Visible focus rings, labeled inputs, and text contrast that meets WCAG 2.1 AA in both themes.",
        "Errors appear next to the field that caused them, in plain words that name the rule (for example \"BR-05\").",
        "A four-step guided tour introduces first-time users; a mascot named Tibo shows rotating tips.",
    ])
    d.add_heading("D. High-fidelity designs", 2)
    for img, cap in (("m6_02_home.png", "Figure 4. Console home (Coordinator)"),
                     ("m6_04_search.png", "Figure 5. Search and discovery portal"),
                     ("m6_07_check.png", "Figure 6. Title Check with live similarity gauge"),
                     ("m6_09_wizard.png", "Figure 7. Data Entry Wizard with duplicate warning"),
                     ("m6_13_analytics.png", "Figure 8. Analytics dashboard")):
        figure(d, img, cap, 16)

    d.add_heading("VII. System Navigation", 1)
    figure(d, "m5_navigation.png", "Figure 9. FaCET-Repo navigation map")
    d.add_heading("Role access matrix", 2)
    table(d, ["Screen / action", "Guest", "Student", "Faculty", "Coordinator", "Admin"], [
        ["Search, view details (UC-03, UC-04)", "✓", "✓", "✓", "✓", "✓"],
        ["Read manuscript (UC-05)", "", "✓", "✓", "✓", "✓"],
        ["Title Check (UC-06)", "", "✓", "✓", "✓", "✓"],
        ["Records: register, upload, status (UC-07 to UC-09)", "", "", "", "✓", "✓"],
        ["Delete a record (BR-12)", "", "", "", "", "✓"],
        ["Faculty history (UC-10)", "", "", "own", "✓", "✓"],
        ["Analytics and exports (UC-11, UC-12)", "", "", "", "✓", "✓"],
        ["Users and roles (UC-02)", "", "", "", "", "✓"],
        ["Audit log and backups (UC-13)", "", "", "", "", "✓"],
    ], [6.6, 1.6, 1.8, 1.8, 2.4, 1.6])
    para(d, "Note: Title Check is open to all signed-in users, which answers the Milestone 4 question of whether students "
            "may run the check themselves.", italic=True, size=10)

    d.add_heading("VIII. Traceability: Use Cases to Design", 1)
    table(d, ["Use case", "Screen", "API endpoint"], [
        ["UC-01 Log In", "Role picker → Sign in", "POST /api/auth/login"],
        ["UC-02 Manage Users and Roles", "Admin → Users", "GET/POST /api/users, PUT /api/users/{id}"],
        ["UC-03 Search and Filter", "Search", "GET /api/capstones"],
        ["UC-04 View Capstone Details", "Details modal", "GET /api/capstones/{id}"],
        ["UC-05 Read Manuscript", "PDF viewer", "GET /api/capstones/{id}/manuscript"],
        ["UC-06 Check Title Similarity", "Title Check, Wizard", "POST /api/similarity"],
        ["UC-07 Register Capstone Record", "Records → Wizard", "POST /api/capstones, PUT /api/capstones/{id}"],
        ["UC-08 Upload Manuscript", "Wizard step 3, Records", "POST /api/capstones/{id}/manuscript"],
        ["UC-09 Update Record Status", "Records → Status", "POST /api/capstones/{id}/status"],
        ["UC-10 View Advising and Panel History", "Faculty", "GET /api/faculty, GET /api/faculty/{id}"],
        ["UC-11 View Analytics Dashboard", "Analytics", "GET /api/analytics"],
        ["UC-12 Export Rosters", "Analytics → Export", "GET /api/export?format=pdf|csv"],
        ["UC-13 View Audit Logs", "Admin → Audit log", "GET /api/audit"],
    ], [5.5, 4.5, 7])

    d.add_heading("IX. Conclusion", 1)
    para(d, "The design maps every Milestone 4 use case to a screen and an API endpoint, every requirement to a tier, and every "
            "business rule to a database constraint or a server-side check. The eight-table 3NF schema, the three-tier "
            "architecture, and the console-style interface form the blueprint that the team implemented in Milestone 6.")
    out = os.path.join(HERE, "FaCET-Repo System Design (Milestone 5).docx")
    d.save(out)
    return out


# ------------------------------------------------------------------ Milestone 6
def milestone6():
    from app import db
    conn = sqlite3.connect(db.DB_PATH)
    counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in (
        "tbl_users", "tbl_faculty", "tbl_categories", "tbl_capstones", "tbl_proponents", "tbl_panels", "tbl_audit_logs")}
    d = new_doc()
    cover(d, "FaCET-Repo Development", "6 – Development")

    d.add_heading("I. Introduction", 1)
    para(d, "This document reports the development of FaCET-Repo based on the Milestone 5 design. It shows screenshots of each "
            "working module and describes the progress of the frontend, the backend, the database, and the integration of the "
            "modules. All screenshots were taken from the running system using sample data.")
    para(d, "Note: the people, titles, and manuscripts in the screenshots are fictional sample records created for testing. "
            "Real FaCET records will be loaded during data migration.", italic=True, size=10)

    d.add_heading("II. Progress Summary", 1)
    table(d, ["Area", "Progress", "Done", "Remaining"], [
        ["**Frontend**", "**95%**", "All 13 use-case screens, role picker, sign-in, console home, guided tour, command palette, light/night themes, responsive layouts.",
         "Polish from user feedback during UAT; accessibility audit with a screen reader."],
        ["**Backend**", "**90%**", "23 REST endpoints, RBAC, BR-01 to BR-14 validation, similarity engine, PDF upload and signed viewing, PDF/CSV exports, audit logging, backups.",
         "Account lockout after repeated failed logins; email notifications (optional)."],
        ["**Database**", "**95%**", "8 tables in 3NF with foreign keys, CHECK constraints, indexes, append-only audit triggers, automated backups, sample data.",
         "Migrate the real historical FaCET records once the department provides them."],
        ["**Integration**", "**85%**", "Every screen works end to end against the live API and database; core flows tested (section VII).",
         "Deploy on the university server behind HTTPS; load test with 100 users; User Acceptance Testing in Milestone 7."],
    ], [2.6, 2, 7, 5.4])

    d.add_heading("III. How to Run the System", 1)
    bullets(d, [
        "Requirement: Python 3.10 or newer. No other software or packages are needed.",
        "In the facet-repo folder, run: python server.py",
        "Open http://localhost:8000 in a browser. The first run creates the database and loads sample data.",
        "Demo accounts (test only): admin@facet-repo.test, coordinator@facet-repo.test, faculty@facet-repo.test, student@facet-repo.test — passwords are listed in README.md.",
    ])

    d.add_heading("IV. Screenshots of Working Modules (Frontend)", 1)
    modules = [
        ("1. Boot screen and role picker (UC-01)", [("m6_00_boot.png", "Boot screen"), ("m6_01_role.png", "Role picker: “Who is using this console?”")],
         "The console starts with an animated boot screen, then asks who is using it. Guests go straight in; other roles go to sign-in."),
        ("2. Sign in (UC-01)", [("m6_01b_login.png", "Sign-in screen with error feedback")],
         "Email and password are checked on the server against scrypt hashes. Wrong credentials show an error and the form shakes; inactive accounts are refused."),
        ("3. Console home and guided tour", [("m6_02_home.png", "Console home with the interactive tutorial tour")],
         "Large app tiles (locked when the role lacks access), featured capstone banners that rotate, live statistics, the Tibo mascot with tips, and a four-step tour for first-time users. The top bar shows the clock, server response time, notifications, sound, theme, command palette, and log out."),
        ("4. Search and filter capstones (UC-03)", [("m6_04_search.png", "Search with keyword highlighting and filter chips")],
         "Searches titles, abstracts, keywords, proponents, and advisers as the user types, with filters for year, category, adviser, panelist, and program. Matches are highlighted and the response time is shown (target: under 2 seconds, NFR-01)."),
        ("5. Capstone details (UC-04)", [("m6_05_detail.png", "Capstone details")],
         "Shows the full title, abstract, keywords, proponents, adviser, panel with the Chair marked, defense date, status, and similar titles in the archive. Guests do not see student numbers (BR-14)."),
        ("6. Read manuscript (UC-05)", [("m6_06_pdf.png", "Manuscript open in the in-browser PDF viewer"), ("m6_06b_guest.png", "Guest view: manuscript requires sign-in")],
         "Signed-in users open the PDF in the browser through a link that expires in 30 minutes. Guests see a sign-in prompt instead (BR-10)."),
        ("7. Title Check (UC-06)", [("m6_07_check.png", "Likely duplicate detected at 85%")],
         "As the user types, the gauge shows the highest similarity score. Each match lists its overall score plus the word, trigram, and edit-distance scores, with shared words highlighted. 70% or more is flagged as a likely duplicate (BR-07)."),
        ("8. Records management (UC-09)", [("m6_08_records.png", "Records table with status tabs")],
         "Coordinators see every record, including drafts, with tabs by status and actions to view, edit, upload a manuscript, change the status, and (Admin only) delete."),
        ("9. Register capstone record — Data Entry Wizard (UC-07, UC-08)", [("m6_09_wizard.png", "Step 1: details with live duplicate check and the required reason (BR-08)"),
                                                                           ("m6_09b_people.png", "Step 2: proponents, adviser, and panel with BR-05 validation"),
                                                                           ("m6_09c_review.png", "Step 4: review before saving")],
         "Four steps: details, people, manuscript, and review. The duplicate gauge updates beside the form; a close match requires a reason before saving. Rules such as one Panel Chair (BR-04) and no adviser on their own panel (BR-05) are checked on the spot and again on the server. New records are saved as Draft."),
        ("10. Update record status (UC-09)", [("m6_10_status.png", "Publishing is blocked until the record is complete")],
         "A record can be published as Defended only when it has a defense date, exactly one Panel Chair, and at least one evaluator. Missing items are listed. Every change is written to the audit log as STATUS_CHANGE."),
        ("11. Faculty advising and panel history (UC-10)", [("m6_11_faculty.png", "Faculty cards with advising and panel counts"), ("m6_11b_history.png", "One faculty member's history by academic year")],
         "Shows each faculty member's total advised capstones, panel assignments, and times as Chair, then a timeline by year and a load chart. Faculty accounts see only their own history."),
        ("12. Analytics dashboard (UC-11)", [("m6_13_analytics.png", "KPIs and capstones per academic year"), ("m6_13b_analytics.png", "Domain trend, top advisers, and recent activity")],
         "Counts, a bar chart by year, a donut by specialization, a stacked trend by year, top advisers, and recent activity, with filters by year, category, and program."),
        ("13. Export rosters (UC-12)", [("m6_14_export_pdf.png", "Generated PDF roster")],
         "One click exports the filtered roster as a PDF or as a CSV file that opens in Excel. Each export is logged as EXPORT; an empty filter shows a message and creates no file."),
        ("14. Manage users and roles (UC-02)", [("m6_15_users.png", "User management")],
         "The Administrator creates accounts, changes roles, resets passwords, and activates or deactivates users. Administrators cannot demote or deactivate themselves."),
        ("15. Audit log and backups (UC-13)", [("m6_16_audit.png", "Read-only audit log with filters")],
         "Every create, update, delete, status change, upload, export, and login is listed with user, record, details, time, and IP. The log is read-only and can be filtered by user, action, and date. The Back up now button makes an instant database snapshot."),
        ("16. Night mode and command palette", [("m6_17_night.png", "Night mode"), ("m6_18_palette.png", "Command palette (Ctrl+K)")],
         "Every screen also works in a night theme and adapts to phone screens. The command palette jumps to any app or capstone from the keyboard."),
    ]
    for title, imgs, desc in modules:
        d.add_heading(title, 2)
        para(d, desc)
        for img, cap in imgs:
            figure(d, img, cap, 8.5 if "mobile" in img else 16)

    d.add_heading("V. Backend Progress", 1)
    para(d, "The backend is a RESTful JSON API written in Python using only the standard library. Each endpoint checks the "
            "user's role on the server and validates input against the business rules before touching the database.")
    d.add_heading("A. API endpoints", 2)
    table(d, ["Method", "Endpoint", "Purpose", "Access"], [
        ["POST", "/api/auth/login · /logout", "Sign in and out", "Public"],
        ["GET", "/api/auth/me · /api/meta", "Current user; categories, faculty, years, statistics", "Public"],
        ["GET", "/api/capstones", "Search with filters and sorting", "Public (drafts: Coordinator, Admin)"],
        ["GET", "/api/capstones/{id}", "Capstone details", "Public"],
        ["POST / PUT", "/api/capstones · /{id}", "Register or edit a record", "Coordinator, Admin"],
        ["DELETE", "/api/capstones/{id}", "Delete a record", "Admin"],
        ["POST", "/api/capstones/{id}/status", "Change status", "Coordinator, Admin"],
        ["POST", "/api/capstones/{id}/manuscript", "Upload PDF", "Coordinator, Admin"],
        ["GET", "/api/capstones/{id}/manuscript?t=", "View PDF through a signed link", "Signed-in users"],
        ["POST", "/api/similarity", "Title similarity scores", "Signed-in users"],
        ["GET / POST", "/api/faculty · /{id}", "Faculty list, history; add faculty", "Faculty (own), Coordinator, Admin"],
        ["GET", "/api/analytics", "Dashboard data", "Coordinator, Admin"],
        ["GET", "/api/export?format=pdf|csv", "Roster export", "Coordinator, Admin"],
        ["GET / POST / PUT", "/api/users · /{id}", "Accounts and roles", "Admin"],
        ["GET", "/api/audit", "Audit log", "Admin"],
        ["POST", "/api/backup", "Manual database backup", "Admin"],
    ], [2.2, 5, 5.6, 4.2], font=9)
    d.add_heading("B. Business rules implemented", 2)
    table(d, ["Rule", "How it is enforced", "Status"], [
        ["BR-01", "Only Admin can call the user endpoints", "Done"],
        ["BR-02", "Only Coordinator and Admin can create or edit records", "Done"],
        ["BR-03", "Title, abstract, keywords, year, semester, category, adviser, and one proponent required", "Done"],
        ["BR-04", "Exactly one Panel Chair and at least one evaluator before publishing", "Done"],
        ["BR-05", "Adviser cannot be on their own group's panel", "Done"],
        ["BR-06", "Year format YYYY-YYYY with consecutive years; 1st, 2nd, or Summer", "Done"],
        ["BR-07", "Every title scored; 70% or more shows matches", "Done"],
        ["BR-08", "A close match needs a reason; the decision is logged", "Done"],
        ["BR-09", "PDF only (file type and %PDF header checked), 50 MB maximum", "Done"],
        ["BR-10", "Guests see titles and abstracts; manuscripts need sign-in", "Done"],
        ["BR-11", "Only Defended and Archived records appear in public search", "Done"],
        ["BR-12", "Archive instead of delete; only Admin deletes, and it is logged", "Done"],
        ["BR-13", "Audit log is read-only for every role (database triggers)", "Done"],
        ["BR-14", "Only needed personal data stored; student numbers hidden from guests", "Done"],
    ], [1.6, 13, 2.4], font=9)
    d.add_heading("C. Title similarity engine (FR-04)", 2)
    para(d, "Titles are cleaned (lowercase, common words such as \"system\" and \"using\" removed, simple stemming) and compared "
            "four ways: shared words (Jaccard), character trigrams (Dice), edit distance (Levenshtein), and containment (all words "
            "of a short title inside a longer one). The final score is the strongest of a weighted blend and the word-based "
            "measures, so reworded and renamed titles are still caught. For example, \"IoT flood early warning system with SMS "
            "alerts\" scores 85% against \"BantayBaha: An IoT Flood Level Early Warning System with SMS Alerts for Coastal Barangays\", "
            "while an unrelated title scores below 10%.")

    d.add_heading("VI. Database Implementation", 1)
    figure(d, "m5_erd.png", "Figure. Implemented database schema", 16)
    table(d, ["Table", "Rows (sample data)", "Notes"], [
        ["tbl_users", counts["tbl_users"], "4 demo accounts, one per role"],
        ["tbl_faculty", counts["tbl_faculty"], "One linked to the faculty demo account"],
        ["tbl_categories", counts["tbl_categories"], "Web, Mobile, IoT, AI, Enterprise"],
        ["tbl_capstones", counts["tbl_capstones"], "Academic years 2019-2020 to 2025-2026; includes drafts"],
        ["tbl_proponents", counts["tbl_proponents"], "BSIT and BSCE students"],
        ["tbl_panels", counts["tbl_panels"], "One Chair and evaluators per defended capstone"],
        ["tbl_audit_logs", counts["tbl_audit_logs"], "Includes the actions performed while testing"],
    ], [4, 3.5, 9.5])
    bullets(d, [
        "Foreign keys are enforced on every connection (PRAGMA foreign_keys = ON); write-ahead logging allows reads during writes.",
        "Eight indexes support the search filters; search averaged 17 ms over 20 requests on a laptop.",
        "A background thread backs up the database every 24 hours and keeps the latest 14 copies; Admins can back up on demand.",
        "seed.py rebuilds the database with sample data for demos: python seed.py --reset.",
    ])

    d.add_heading("VII. Integrated Modules and Test Results", 1)
    para(d, "The modules were tested together through the browser and directly against the API. Results from the development tests:")
    table(d, ["Test", "Expected", "Result"], [
        ["Sign in with each demo account", "Opens the console with the role's apps", "Pass"],
        ["Sign in with a wrong password", "Error 401, stays on sign-in", "Pass"],
        ["Search \"flood\" and apply filters", "Only matching published records", "Pass"],
        ["Search with SQL injection text (' OR 1=1 --)", "No results, no error", "Pass"],
        ["Guest opens a record", "No student numbers, no manuscript link", "Pass"],
        ["Guest calls the similarity or audit API", "Refused (401 / 403)", "Pass"],
        ["Title Check on a near-duplicate title", "85%, flagged as likely duplicate", "Pass"],
        ["Wizard: adviser also on panel", "Blocked with BR-05 message", "Pass"],
        ["Wizard: save a 73% match without a reason", "Blocked until a reason is entered (BR-08)", "Pass"],
        ["Wizard: complete save", "Saved as Draft, logged as CREATE", "Pass"],
        ["Publish an incomplete draft", "Blocked; missing items listed", "Pass"],
        ["Publish a complete draft", "Status Defended, logged as STATUS_CHANGE", "Pass"],
        ["Upload a valid PDF / a non-PDF file", "Accepted / rejected with 415", "Pass"],
        ["Student tries to create a record", "Refused with 403", "Pass"],
        ["POST from another website (CSRF)", "Refused with 403", "Pass"],
        ["Export PDF and CSV rosters", "Files generated and logged as EXPORT", "Pass"],
        ["Export with a filter that has no records", "Message shown, no file, not logged", "Pass"],
        ["Edit or delete an audit log row in the database", "Blocked by trigger", "Pass"],
        ["Check stored passwords", "All scrypt hashes, none in plain text", "Pass"],
        ["Phone-size screen (375 px)", "No sideways scrolling; all apps usable", "Pass"],
    ], [7, 6.5, 3.5], font=9)

    d.add_heading("VIII. Remaining Work and Next Steps", 1)
    bullets(d, [
        "Complete Milestone 2 data gathering and confirm the open items (manuscript access, similarity threshold, panel rules, 50 MB limit).",
        "Migrate real historical capstone records from the department's spreadsheets and logbooks.",
        "Deploy on a university server behind HTTPS (TLS 1.3) and run a 100-user load test (NFR-01).",
        "Add account lockout after repeated failed sign-ins.",
        "Milestone 7: test plan, test cases, bug fixing, and User Acceptance Testing with the Coordinator, faculty, and students.",
    ])

    d.add_heading("IX. Source Code", 1)
    para(d, "The source code is in the team's project folder (facet-repo). README.md explains how to run it, lists the demo "
            "accounts, and maps every use case to its screen and endpoint.")
    out = os.path.join(HERE, "FaCET-Repo Development (Milestone 6).docx")
    d.save(out)
    return out


if __name__ == "__main__":
    print(milestone5())
    print(milestone6())
