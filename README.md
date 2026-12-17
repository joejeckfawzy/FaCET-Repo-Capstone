# FaCET-Repo

Centralized Web-Based Capstone Title Repository and Archival Management System for the Faculty of Computing, Engineering, and Technology (FaCET), Davao Oriental State University.

ITP 133 – Systems Integration and Architecture · Section 3D · **Team Tibo**

## Run it

Requires only Python 3.10 or newer. No packages to install.

```bash
python server.py
```

Open http://localhost:8000. The first run creates `storage/facet_repo.db` and fills it with sample data.

Options:

```bash
python server.py --port 9000
python server.py --host 0.0.0.0   # let other devices on the LAN connect
python seed.py --reset            # wipe the database and reload sample data
```

## Demo accounts

These are test accounts from `seed.py`. Change or remove them before real use.

| Role | Email | Password |
|---|---|---|
| System Administrator | admin@facet-repo.test | Admin@2026 |
| Capstone Coordinator | coordinator@facet-repo.test | Coord@2026 |
| Faculty Member | faculty@facet-repo.test | Faculty@2026 |
| Student | student@facet-repo.test | Student@2026 |

Guests can choose **Guest Viewer** on the first screen without an account.

All people, titles, and manuscripts in the sample data are fictional.

## Features by use case

| Use case | Where |
|---|---|
| UC-01 Log In | Role picker → sign-in screen |
| UC-02 Manage Users and Roles | Admin → Users |
| UC-03 Search and Filter Capstones | Search (keyword + year, category, adviser, panelist, program, sort) |
| UC-04 View Capstone Details | Click any card or banner |
| UC-05 Read Manuscript | Details → Read manuscript (signed-in users) |
| UC-06 Check Title Similarity | Title Check (live gauge) |
| UC-07 Register Capstone Record | Records → New capstone (4-step wizard with live duplicate check) |
| UC-08 Upload Manuscript | Wizard step 3, or Records → upload icon |
| UC-09 Update Record Status | Records → status icon (Draft / Defended / Archived) |
| UC-10 View Advising and Panel History | Faculty |
| UC-11 View Analytics Dashboard | Analytics |
| UC-12 Export Rosters | Analytics → Export PDF roster / Excel CSV |
| UC-13 View Audit Logs | Admin → Audit log |

Extras: guided tour, command palette (Ctrl+K), arrow-key tile navigation, night mode, sound effects, live server latency, automatic 24-hour database backups plus a manual backup button.

## Project layout

```
server.py            HTTP server, routing, static files, security headers, backup thread
seed.py              sample data and demo accounts
app/db.py            SQLite schema (3NF), connection, backups
app/api.py           REST endpoints and business rules (BR-01 to BR-14)
app/security.py      scrypt password hashing, sessions, signed manuscript links
app/similarity.py    title duplicate detection (token, trigram, edit distance, containment)
app/pdfgen.py        PDF writer for roster exports and sample manuscripts
web/index.html       single-page app shell
web/css/app.css      console theme (light and night)
web/js/              app.js (shell, home, tour, palette), core.js (helpers), state.js, views/*
storage/             database, manuscripts, backups (created at runtime)
```

## REST API

| Method | Endpoint | Access |
|---|---|---|
| POST | /api/auth/login, /api/auth/logout | Public |
| GET | /api/auth/me, /api/meta | Public |
| GET | /api/capstones, /api/capstones/{id} | Public (drafts: Coordinator, Admin) |
| POST / PUT | /api/capstones, /api/capstones/{id} | Coordinator, Admin |
| DELETE | /api/capstones/{id} | Admin |
| POST | /api/capstones/{id}/status | Coordinator, Admin |
| POST | /api/capstones/{id}/manuscript | Coordinator, Admin |
| GET | /api/capstones/{id}/manuscript?t= | Signed link (signed-in users) |
| POST | /api/similarity | Signed-in users |
| GET | /api/faculty, /api/faculty/{id} | Faculty (own), Coordinator, Admin |
| POST | /api/faculty | Coordinator, Admin |
| GET | /api/analytics, /api/export | Coordinator, Admin |
| GET / POST / PUT | /api/users, /api/users/{id} | Admin |
| GET | /api/audit | Admin |
| POST | /api/backup | Admin |

test