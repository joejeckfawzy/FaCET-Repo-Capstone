"""SQLite data layer for FaCET-Repo (3NF schema from Milestone 5)."""
import os
import sqlite3
import threading

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "storage")
DB_PATH = os.path.join(DATA_DIR, "facet_repo.db")
MANUSCRIPT_DIR = os.path.join(DATA_DIR, "manuscripts")
BACKUP_DIR = os.path.join(DATA_DIR, "backups")

SCHEMA = """
CREATE TABLE IF NOT EXISTS tbl_users (
    user_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name      TEXT NOT NULL,
    email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash  TEXT NOT NULL,
    role           TEXT NOT NULL CHECK (role IN ('Admin','Coordinator','Faculty','Student')),
    department     TEXT NOT NULL DEFAULT 'FaCET',
    status         TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Inactive')),
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tbl_sessions (
    token       TEXT PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES tbl_users(user_id) ON DELETE CASCADE,
    expires_at  TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tbl_categories (
    category_id    INTEGER PRIMARY KEY AUTOINCREMENT,
    category_name  TEXT NOT NULL UNIQUE,
    description    TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS tbl_faculty (
    faculty_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER UNIQUE REFERENCES tbl_users(user_id) ON DELETE SET NULL,
    full_name       TEXT NOT NULL,
    academic_rank   TEXT NOT NULL DEFAULT 'Instructor I',
    department      TEXT NOT NULL DEFAULT 'FaCET',
    email           TEXT,
    contact_number  TEXT
);

CREATE TABLE IF NOT EXISTS tbl_capstones (
    capstone_id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title               TEXT NOT NULL,
    abstract            TEXT NOT NULL,
    keywords            TEXT NOT NULL,
    academic_year       TEXT NOT NULL CHECK (academic_year GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9]'),
    semester            TEXT NOT NULL CHECK (semester IN ('1st','2nd','Summer')),
    category_id         INTEGER NOT NULL REFERENCES tbl_categories(category_id) ON DELETE RESTRICT,
    adviser_id          INTEGER NOT NULL REFERENCES tbl_faculty(faculty_id) ON DELETE RESTRICT,
    manuscript_pdf_url  TEXT,
    defense_status      TEXT NOT NULL DEFAULT 'Draft' CHECK (defense_status IN ('Draft','Defended','Archived')),
    date_defended       TEXT,
    similarity_note     TEXT,
    created_by          INTEGER REFERENCES tbl_users(user_id) ON DELETE SET NULL,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tbl_proponents (
    proponent_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    capstone_id        INTEGER NOT NULL REFERENCES tbl_capstones(capstone_id) ON DELETE CASCADE,
    student_id_number  TEXT NOT NULL,
    full_name          TEXT NOT NULL,
    email              TEXT,
    degree_program     TEXT NOT NULL CHECK (degree_program IN ('BSIT','BSCE')),
    specialization     TEXT,
    created_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tbl_panels (
    panel_assignment_id  INTEGER PRIMARY KEY AUTOINCREMENT,
    capstone_id          INTEGER NOT NULL REFERENCES tbl_capstones(capstone_id) ON DELETE CASCADE,
    faculty_id           INTEGER NOT NULL REFERENCES tbl_faculty(faculty_id) ON DELETE RESTRICT,
    panel_role           TEXT NOT NULL CHECK (panel_role IN ('Panel Chair','Panel Member / Evaluator')),
    assigned_date        TEXT NOT NULL DEFAULT (date('now')),
    UNIQUE (capstone_id, faculty_id)
);

CREATE TABLE IF NOT EXISTS tbl_audit_logs (
    log_id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER REFERENCES tbl_users(user_id) ON DELETE SET NULL,
    action_type      TEXT NOT NULL CHECK (action_type IN ('CREATE','UPDATE','DELETE','EXPORT','STATUS_CHANGE','LOGIN','UPLOAD')),
    record_affected  TEXT NOT NULL,
    details          TEXT,
    timestamp        TEXT NOT NULL DEFAULT (datetime('now')),
    ip_address       TEXT
);

-- BR-13: audit logs are append-only.
CREATE TRIGGER IF NOT EXISTS trg_audit_no_update BEFORE UPDATE ON tbl_audit_logs
BEGIN SELECT RAISE(ABORT, 'Audit logs are read-only'); END;
CREATE TRIGGER IF NOT EXISTS trg_audit_no_delete BEFORE DELETE ON tbl_audit_logs
BEGIN SELECT RAISE(ABORT, 'Audit logs are read-only'); END;

CREATE INDEX IF NOT EXISTS idx_capstones_year     ON tbl_capstones(academic_year);
CREATE INDEX IF NOT EXISTS idx_capstones_status   ON tbl_capstones(defense_status);
CREATE INDEX IF NOT EXISTS idx_capstones_category ON tbl_capstones(category_id);
CREATE INDEX IF NOT EXISTS idx_capstones_adviser  ON tbl_capstones(adviser_id);
CREATE INDEX IF NOT EXISTS idx_proponents_cap     ON tbl_proponents(capstone_id);
CREATE INDEX IF NOT EXISTS idx_panels_cap         ON tbl_panels(capstone_id);
CREATE INDEX IF NOT EXISTS idx_panels_fac         ON tbl_panels(faculty_id);
CREATE INDEX IF NOT EXISTS idx_audit_time         ON tbl_audit_logs(timestamp);
"""

_local = threading.local()


def connect():
    """One connection per thread; foreign keys always on (NFR-05)."""
    conn = getattr(_local, "conn", None)
    if conn is None:
        conn = sqlite3.connect(DB_PATH, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        _local.conn = conn
    return conn


def init_db():
    for d in (DATA_DIR, MANUSCRIPT_DIR, BACKUP_DIR):
        os.makedirs(d, exist_ok=True)
    conn = connect()
    conn.executescript(SCHEMA)
    conn.commit()


def rows(sql, params=()):
    return [dict(r) for r in connect().execute(sql, params).fetchall()]


def row(sql, params=()):
    r = connect().execute(sql, params).fetchone()
    return dict(r) if r else None


def execute(sql, params=()):
    conn = connect()
    cur = conn.execute(sql, params)
    conn.commit()
    return cur.lastrowid


def backup(label="auto"):
    """Online backup of the live database (NFR-05: 24-hour backups)."""
    import datetime
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    path = os.path.join(BACKUP_DIR, f"facet_repo-{label}-{stamp}.db")
    dest = sqlite3.connect(path)
    connect().backup(dest)
    dest.close()
    return path
