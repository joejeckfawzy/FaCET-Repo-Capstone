"""FaCET-Repo server: serves the web client and the REST API.

Run:  python server.py            (http://localhost:8000)
      python server.py --port 9000
"""
import argparse
import http.cookies
import json
import mimetypes
import os
import posixpath
import threading
import time
import traceback
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from app import api, db, security

WEB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("image/svg+xml", ".svg")

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; frame-src 'self' blob:; "
        "object-src 'self'; connect-src 'self'"),
}


class Request:
    def __init__(self, handler, path, query):
        self.handler, self.path, self.query = handler, path, query
        self.headers = handler.headers
        self.ip = handler.client_address[0]
        self.length = int(handler.headers.get("Content-Length") or 0)
        cookies = http.cookies.SimpleCookie(handler.headers.get("Cookie") or "")
        self.token = cookies["facet_session"].value if "facet_session" in cookies else None
        self.user = security.session_user(self.token)
        self._raw = None

    def raw(self):
        if self._raw is None:
            self._raw = self.handler.rfile.read(self.length) if self.length else b""
        return self._raw

    def json(self):
        if self.length > 2 * 1024 * 1024:
            raise api.ApiError(413, "Request is too large.")
        try:
            data = json.loads(self.raw() or b"{}")
        except ValueError:
            raise api.ApiError(400, "Request body must be JSON.")
        if not isinstance(data, dict):
            raise api.ApiError(400, "Request body must be a JSON object.")
        return data


class Handler(BaseHTTPRequestHandler):
    server_version = "FaCET-Repo/1.0"

    def log_message(self, fmt, *args):
        print(f"[{self.log_date_time_string()}] {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}")

    def _send(self, status, body, content_type, headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        for k, v in SECURITY_HEADERS.items():
            self.send_header(k, v)
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _api(self, method):
        parsed = urllib.parse.urlsplit(self.path)
        query = {k: v[-1] for k, v in urllib.parse.parse_qs(parsed.query).items()}
        try:
            # Mutations must be same-origin JSON/PDF requests (CSRF guard alongside SameSite cookies).
            if method in ("POST", "PUT", "DELETE"):
                origin = self.headers.get("Origin")
                host = self.headers.get("Host")
                if origin and urllib.parse.urlsplit(origin).netloc != host:
                    raise api.ApiError(403, "Cross-site request blocked.")
            req = Request(self, parsed.path, query)
            for m, pattern, handler in api.ROUTES:
                match = pattern.match(parsed.path)
                if match and m == method:
                    args = [int(g) for g in match.groups()]
                    started = time.perf_counter()
                    res = handler(req, *args)
                    res.headers.setdefault("Server-Timing", f"app;dur={(time.perf_counter() - started) * 1000:.1f}")
                    res.headers.setdefault("Cache-Control", "no-store")
                    return self._send(res.status, res.body, res.content_type, res.headers)
            raise api.ApiError(404, "Endpoint not found.")
        except api.ApiError as e:
            self._send(e.status, json.dumps({"error": e.message, "fields": e.fields}).encode(), "application/json")
        except Exception:
            traceback.print_exc()
            self._send(500, json.dumps({"error": "Something went wrong on the server. Nothing was saved."}).encode(),
                       "application/json")

    def _static(self):
        path = urllib.parse.urlsplit(self.path).path
        path = posixpath.normpath(urllib.parse.unquote(path)).lstrip("/")
        full = os.path.join(WEB_DIR, *[p for p in path.split("/") if p not in ("", "..")])
        if not os.path.isfile(full):
            full = os.path.join(WEB_DIR, "index.html")  # SPA fallback
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype.endswith("javascript"):
            ctype += "; charset=utf-8"
        with open(full, "rb") as fh:
            body = fh.read()
        self._send(200, body, ctype, {"Cache-Control": "no-cache"})

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self._api("GET")
        self._static()

    def do_HEAD(self):
        self.do_GET()

    def do_POST(self):
        self._api("POST")

    def do_PUT(self):
        self._api("PUT")

    def do_DELETE(self):
        self._api("DELETE")


def backup_loop():
    """NFR-05: automatic backup every 24 hours, keeping the latest 14."""
    while True:
        time.sleep(24 * 3600)
        try:
            db.backup("auto")
            files = sorted(f for f in os.listdir(db.BACKUP_DIR) if f.startswith("facet_repo-auto"))
            for old in files[:-14]:
                os.remove(os.path.join(db.BACKUP_DIR, old))
        except Exception:
            traceback.print_exc()


def main():
    parser = argparse.ArgumentParser(description="FaCET-Repo server")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8000)))
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    args = parser.parse_args()
    db.init_db()
    if not db.row("SELECT 1 FROM tbl_users LIMIT 1"):
        from seed import seed
        seed()
    db.execute("DELETE FROM tbl_sessions WHERE expires_at <= datetime('now')")
    threading.Thread(target=backup_loop, daemon=True).start()
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"FaCET-Repo running at http://{'localhost' if args.host in ('127.0.0.1', '0.0.0.0') else args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
