"""Sample data for FaCET-Repo demos and testing.

All people and titles below are fictional sample records, not real FaCET data.
Run `python seed.py --reset` to wipe the database and start over.
"""
import os
import random
import sys

from app import db, pdfgen, security

DEMO_ACCOUNTS = [
    # full name, email, password, role
    ("Sys Admin", "admin@facet-repo.test", "Admin@2026", "Admin"),
    ("Coord. Liza M. Valdez", "coordinator@facet-repo.test", "Coord@2026", "Coordinator"),
    ("Dr. Ramon T. Escaño", "faculty@facet-repo.test", "Faculty@2026", "Faculty"),
    ("Jamie R. Dela Cruz", "student@facet-repo.test", "Student@2026", "Student"),
]

CATEGORIES = [
    ("Web Systems", "Browser-based information systems and portals."),
    ("Mobile Computing", "Android, iOS, and cross-platform mobile apps."),
    ("IoT & Embedded Systems", "Sensors, microcontrollers, and connected devices."),
    ("Intelligent Systems / AI", "Machine learning, computer vision, and NLP."),
    ("Enterprise Systems", "Organizational, ERP, and decision-support systems."),
]

FACULTY = [
    ("Dr. Ramon T. Escaño", "Associate Professor III"),
    ("Engr. Mariel D. Lucero", "Assistant Professor II"),
    ("Prof. Gerardo S. Amancio", "Associate Professor I"),
    ("Dr. Hazel P. Montecillo", "Professor I"),
    ("Engr. Paolo V. Villaflor", "Instructor III"),
    ("Prof. Kristine A. Saldua", "Assistant Professor IV"),
    ("Engr. Nestor B. Calimpong", "Instructor II"),
    ("Dr. Ana Liza R. Dumanon", "Associate Professor II"),
    ("Prof. Joel M. Baguio", "Assistant Professor I"),
    ("Engr. Cherry Mae O. Tabada", "Instructor I"),
]

CAPSTONES = [
    # title, category index, year, keywords
    ("TanodTrack: A Web-Based Barangay Incident Reporting and Blotter Management System for Mati City", 0, "2019-2020", "incident reporting, barangay, blotter, web portal"),
    ("AgriSense: An IoT-Based Soil Moisture and Nutrient Monitoring System for Cacao Farms in Davao Oriental", 2, "2019-2020", "IoT, soil moisture, cacao, sensors"),
    ("DOrSU Clinic Queue: A Mobile Patient Queuing Application for the University Health Services", 1, "2019-2020", "mobile, queuing, clinic, health services"),
    ("LibroLink: An Online Library Book Reservation and Circulation System", 0, "2020-2021", "library, reservation, circulation, web"),
    ("BantayBaha: An IoT Flood Level Early Warning System with SMS Alerts for Coastal Barangays", 2, "2020-2021", "flood, early warning, SMS, ultrasonic sensor"),
    ("Kalibre: A Machine Learning Model for Classifying Coconut Copra Quality Using Image Processing", 3, "2020-2021", "machine learning, copra, image classification, CNN"),
    ("EnrollEase: A Web-Based Pre-Enrollment and Subject Advising System for FaCET", 4, "2020-2021", "enrollment, advising, subjects, enterprise"),
    ("Tindahan Ledger: A Mobile Inventory and Credit Tracking App for Sari-Sari Stores", 1, "2021-2022", "inventory, credit, mobile, MSME"),
    ("SmartHarvest: An Arduino-Based Automated Irrigation Controller with Weather Forecast Integration", 2, "2021-2022", "irrigation, Arduino, weather API, automation"),
    ("ThesisHub: A Web-Based Research Title Repository for the College of Education", 0, "2021-2022", "repository, research titles, archive, search"),
    ("PayrollPro: An Integrated Payroll and Attendance System Using Biometric Fingerprint Verification", 4, "2021-2022", "payroll, biometrics, attendance, HR"),
    ("Tuna Watch: A Computer Vision System for Counting and Sizing Fish Catch at Mati Fish Port", 3, "2021-2022", "computer vision, YOLO, fisheries, object detection"),
    ("RoadGuard: A Pothole Detection and Reporting Mobile App Using Accelerometer Data", 1, "2022-2023", "pothole, accelerometer, crowdsourcing, mobile"),
    ("ConcreteCalc: A Mobile Estimator for Concrete Mix Design and Material Quantities", 1, "2022-2023", "civil engineering, concrete mix, estimator, BSCE"),
    ("EvacMap: A Web-Based GIS Evacuation Center Locator and Capacity Monitoring System", 0, "2022-2023", "GIS, evacuation, disaster, mapping"),
    ("Sentimo: Sentiment Analysis of Student Feedback on Faculty Evaluation Using Natural Language Processing", 3, "2022-2023", "NLP, sentiment analysis, faculty evaluation, Tagalog"),
    ("BridgeSense: A Wireless Strain Gauge Monitoring System for Small Concrete Bridges", 2, "2022-2023", "structural health, strain gauge, LoRa, bridges"),
    ("Kumpas: A Filipino Sign Language Recognition Application Using Hand Landmark Detection", 3, "2023-2024", "sign language, MediaPipe, accessibility, deep learning"),
    ("DormDesk: A Web-Based Boarding House Finder and Reservation Platform for DOrSU Students", 0, "2023-2024", "boarding house, reservation, students, web"),
    ("AquaPure: An IoT Water Quality Monitoring System for Tilapia Ponds", 2, "2023-2024", "water quality, pH, turbidity, aquaculture"),
    ("DocuTrack: A Document Routing and Approval Workflow System for University Offices", 4, "2023-2024", "document tracking, workflow, QR code, approvals"),
    ("Paleng-Go: A Mobile Marketplace Connecting Mati Public Market Vendors with Buyers", 1, "2023-2024", "e-commerce, public market, vendors, delivery"),
    ("CapTitle Checker: A Title Similarity Checker for Capstone Proposals Using Cosine Similarity", 3, "2023-2024", "title similarity, cosine similarity, capstone, duplicate detection"),
    ("GradeView: A Mobile Grade Inquiry and Academic Standing Tracker for FaCET Students", 1, "2024-2025", "grades, academic standing, mobile, notifications"),
    ("VoltWatch: A Smart Energy Consumption Monitoring System for University Buildings", 2, "2024-2025", "energy monitoring, ESP32, dashboard, sustainability"),
    ("ProcureFlow: A Procurement Request and Supplier Canvass Management System", 4, "2024-2025", "procurement, canvass, purchase request, enterprise"),
    ("TourMati: A Progressive Web App Tourism Guide for Davao Oriental Destinations", 0, "2024-2025", "tourism, PWA, maps, Davao Oriental"),
    ("DengueCast: Predicting Dengue Case Surges in Davao Oriental Using Time Series Forecasting", 3, "2024-2025", "forecasting, ARIMA, LSTM, public health"),
    ("SlopeAlert: A Landslide Early Warning System Using Soil Moisture and Tilt Sensors", 2, "2025-2026", "landslide, tilt sensor, early warning, disaster"),
    ("ClassSync: A Web-Based Faculty Load and Room Scheduling System with Conflict Detection", 4, "2025-2026", "scheduling, faculty load, conflict detection"),
    ("MediRemind: A Mobile Medication Reminder and Caregiver Alert Application for Senior Citizens", 1, "2025-2026", "medication, reminders, seniors, caregiver"),
    ("PlantDoc: A Mobile Diagnosis Tool for Banana Leaf Diseases Using Convolutional Neural Networks", 3, "2025-2026", "plant disease, CNN, banana, mobile AI"),
]

DRAFTS = [
    ("BarangayConnect: A Web-Based Barangay Clearance and Certificate Request System", 0, "2025-2026", "barangay, clearance, e-services"),
    ("FloodSense 2.0: An IoT Flood Monitoring System with LoRa Mesh Networking", 2, "2025-2026", "flood, LoRa, mesh, IoT"),
]

FIRST = ["Aira", "Bea", "Carlo", "Dexter", "Ella", "Francis", "Gwen", "Harold", "Ivy", "Jomar", "Kyla", "Lance",
         "Mika", "Neil", "Orly", "Pia", "Quincy", "Rhea", "Sean", "Tricia", "Ulysses", "Vince", "Wena", "Xander",
         "Yna", "Zed", "Angelo", "Bianca", "Cyrus", "Daisy", "Earl", "Faith"]
LAST = ["Abellana", "Bacus", "Cabahug", "Dagohoy", "Emata", "Fuentes", "Gumapac", "Hinayon", "Ibañez", "Jumao-as",
        "Kintanar", "Labrador", "Macalam", "Nacua", "Ompad", "Panganiban", "Quiamco", "Rubio", "Sumalinog",
        "Tagalog", "Umali", "Villarin", "Ybañez", "Zamora", "Alcala", "Buhisan", "Catubig", "Dinagat"]

SPECIALIZATIONS = {0: "Web Development", 1: "Mobile Development", 2: "Embedded Systems",
                   3: "Data Science", 4: "Systems Analysis"}


def _abstract(title, keywords, category):
    name, _, rest = title.partition(":")
    kws = [k.strip() for k in keywords.split(",")]
    rest = rest.strip().rstrip(".")
    return (f"{name.strip()} is {rest[:1].lower() + rest[1:]}. The study addresses manual and time-consuming processes "
            f"observed among its target users through interviews and surveys conducted by the proponents. "
            f"The system was built following an iterative development model and centers on {kws[0]} and {kws[1]}, "
            f"with features for {kws[-1]}. Evaluation using the ISO/IEC 25010 software quality model with "
            f"{random.randint(30, 80)} respondents yielded an overall mean of {random.uniform(4.2, 4.7):.2f}, "
            f"interpreted as Very Acceptable. The study recommends wider deployment and integration with existing "
            f"{CATEGORIES[category][0].replace(' Systems', '').replace('Mobile Computing', 'mobile')} infrastructure in Davao Oriental.")


def _sample_pdf(cap, proponents, adviser, panel):
    doc = pdfgen.Doc()
    doc.y -= 80
    doc.para("DAVAO ORIENTAL STATE UNIVERSITY", 11, True)
    doc.para("Faculty of Computing, Engineering, and Technology", 10)
    doc.y -= 30
    doc.heading(cap["title"].split(":")[0], 24)
    doc.para(cap["title"].split(":", 1)[-1].strip(), 13, True, gap=24)
    doc.para("A Capstone Project Presented to the Faculty of Computing, Engineering, and Technology, "
             "in Partial Fulfillment of the Requirements for the Degree", 10, gap=20)
    for p in proponents:
        doc.para(f"{p['full_name']}  ({p['degree_program']})", 11, gap=0)
    doc.y -= 20
    doc.para(f"Adviser: {adviser}", 10, gap=0)
    doc.para(f"Panel: {', '.join(panel)}", 10, gap=0)
    doc.para(f"{cap['semester']} Semester, A.Y. {cap['academic_year']}", 10)
    doc.para("SAMPLE MANUSCRIPT - generated demo file for FaCET-Repo testing.", 8)
    doc.new_page()
    doc.heading("ABSTRACT")
    doc.para(cap["abstract"], 11)
    doc.para(f"Keywords: {cap['keywords']}", 10, True)
    for chapter in ("CHAPTER 1  INTRODUCTION", "CHAPTER 2  REVIEW OF RELATED LITERATURE",
                    "CHAPTER 3  METHODOLOGY", "CHAPTER 4  RESULTS AND DISCUSSION",
                    "CHAPTER 5  CONCLUSIONS AND RECOMMENDATIONS"):
        doc.new_page()
        doc.heading(chapter, 15)
        for _ in range(4):
            doc.para("This section is placeholder text in the sample manuscript. In the live system, the "
                     "Capstone Coordinator uploads the approved final PDF of each defended capstone, which signed-in "
                     "users can read in the browser. Guests can view titles and abstracts only, in line with BR-10.", 10.5)
    return doc.build()


def seed(reset=False):
    random.seed(133)
    if reset and os.path.exists(db.DB_PATH):
        for suffix in ("", "-wal", "-shm"):
            try:
                os.remove(db.DB_PATH + suffix)
            except OSError:
                pass
        for f in os.listdir(db.MANUSCRIPT_DIR) if os.path.isdir(db.MANUSCRIPT_DIR) else []:
            os.remove(os.path.join(db.MANUSCRIPT_DIR, f))
    db.init_db()
    conn = db.connect()

    user_ids = {}
    for name, email, pw, role in DEMO_ACCOUNTS:
        user_ids[role] = db.execute("INSERT INTO tbl_users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
                                    (name, email, security.hash_password(pw), role))
    for name, desc in CATEGORIES:
        db.execute("INSERT INTO tbl_categories (category_name, description) VALUES (?, ?)", (name, desc))
    fac_ids = []
    for i, (name, rank) in enumerate(FACULTY):
        slug = name.split()[-1].lower().replace("ñ", "n")
        fac_ids.append(db.execute(
            "INSERT INTO tbl_faculty (user_id, full_name, academic_rank, email, contact_number) VALUES (?, ?, ?, ?, ?)",
            (user_ids["Faculty"] if i == 0 else None, name, rank, f"{slug}@facet-repo.test",
             f"09{random.randint(100000000, 999999999)}")))

    used_names = set()
    student_seq = 1

    def make_proponents(cat, year, count):
        nonlocal student_seq
        out = []
        start = int(year[:4]) - 3
        program = "BSCE" if "Concrete" in title or "Bridge" in title or "Slope" in title else "BSIT"
        while len(out) < count:
            n = f"{random.choice(FIRST)} {random.choice('ABCDEFGHJLMNPRST')}. {random.choice(LAST)}"
            if n in used_names:
                continue
            used_names.add(n)
            out.append({"full_name": n, "student_id_number": f"{start}-{student_seq:05d}",
                        "email": None, "degree_program": program,
                        "specialization": SPECIALIZATIONS[cat] if program == "BSIT" else "Structural Engineering"})
            student_seq += 1
        return out

    all_caps = [(t, c, y, k, "Defended") for t, c, y, k in CAPSTONES] + [(t, c, y, k, "Draft") for t, c, y, k in DRAFTS]
    for idx, (title, cat, year, kw, status) in enumerate(all_caps):
        semester = random.choice(["1st", "2nd", "2nd"])
        adviser = random.choice(fac_ids)
        others = [f for f in fac_ids if f != adviser]
        random.shuffle(others)
        panel = [(others[0], "Panel Chair")] + [(f, "Panel Member / Evaluator") for f in others[1:random.choice([3, 4])]]
        yr = int(year[5:]) if semester == "2nd" else int(year[:4])
        month = random.randint(4, 5) if semester == "2nd" else random.randint(11, 12)
        defended = f"{yr}-{month:02d}-{random.randint(3, 27):02d}" if status != "Draft" else None
        if int(year[:4]) <= 2020 and status != "Draft":
            status = "Archived"
        abstract = _abstract(title, kw, cat)
        cid = db.execute("""INSERT INTO tbl_capstones (title, abstract, keywords, academic_year, semester, category_id,
                                adviser_id, defense_status, date_defended, created_by, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                         (title, abstract, kw, year, semester, cat + 1, adviser, status, defended,
                          user_ids["Coordinator"], f"{defended or '2025-10-20'} 09:00:00", f"{defended or '2025-10-20'} 09:00:00"))
        props = make_proponents(cat, year, random.randint(3, 5))
        for p in props:
            conn.execute("""INSERT INTO tbl_proponents (capstone_id, student_id_number, full_name, email, degree_program, specialization)
                            VALUES (?, ?, ?, ?, ?, ?)""",
                         (cid, p["student_id_number"], p["full_name"], p["email"], p["degree_program"], p["specialization"]))
        if status != "Draft":
            for fid, role in panel:
                conn.execute("INSERT INTO tbl_panels (capstone_id, faculty_id, panel_role, assigned_date) VALUES (?, ?, ?, ?)",
                             (cid, fid, role, defended))
        conn.commit()
        if status != "Draft" and idx % 7 != 3:
            names = {r["faculty_id"]: r["full_name"] for r in db.rows("SELECT faculty_id, full_name FROM tbl_faculty")}
            cap = {"title": title, "abstract": abstract, "keywords": kw, "academic_year": year, "semester": semester}
            pdf = _sample_pdf(cap, props, names[adviser], [names[f] for f, _ in panel])
            fname = f"capstone-{cid}-sample.pdf"
            with open(os.path.join(db.MANUSCRIPT_DIR, fname), "wb") as fh:
                fh.write(pdf)
            db.execute("UPDATE tbl_capstones SET manuscript_pdf_url = ? WHERE capstone_id = ?", (fname, cid))

    db.execute("INSERT INTO tbl_audit_logs (user_id, action_type, record_affected, details, ip_address) VALUES (?, ?, ?, ?, ?)",
               (user_ids["Admin"], "CREATE", "database", f"Seeded {len(all_caps)} sample capstone records", "127.0.0.1"))
    print(f"Seeded {len(all_caps)} capstones, {len(FACULTY)} faculty, {len(DEMO_ACCOUNTS)} demo accounts.")


if __name__ == "__main__":
    seed(reset="--reset" in sys.argv)
