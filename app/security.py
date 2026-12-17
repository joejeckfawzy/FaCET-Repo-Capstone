"""Password hashing and session tokens (NFR-03)."""
import base64
import datetime
import hashlib
import hmac
import secrets

from . import db

# scrypt is a memory-hard KDF in the Python standard library; N=2**14, r=8
# gives a work factor comparable to bcrypt cost 12 without extra packages.
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2 ** 14, 8, 1
SESSION_HOURS = 8


def hash_password(password):
    salt = secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=32)
    return "scrypt${}${}${}${}${}".format(
        SCRYPT_N, SCRYPT_R, SCRYPT_P,
        base64.b64encode(salt).decode(), base64.b64encode(key).decode())


def verify_password(password, stored):
    try:
        _, n, r, p, salt, key = stored.split("$")
        expected = base64.b64decode(key)
        actual = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt),
                                n=int(n), r=int(r), p=int(p), dklen=len(expected))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def password_problem(password):
    if len(password) < 8:
        return "Password must be at least 8 characters."
    if not any(c.isdigit() for c in password) or not any(c.isalpha() for c in password):
        return "Password must contain letters and numbers."
    return None


def create_session(user_id):
    token = secrets.token_urlsafe(32)
    expires = datetime.datetime.utcnow() + datetime.timedelta(hours=SESSION_HOURS)
    db.execute("INSERT INTO tbl_sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
               (token, user_id, expires.strftime("%Y-%m-%d %H:%M:%S")))
    return token


def session_user(token):
    if not token:
        return None
    return db.row(
        """SELECT u.user_id, u.full_name, u.email, u.role, u.department, u.status,
                  f.faculty_id
             FROM tbl_sessions s
             JOIN tbl_users u ON u.user_id = s.user_id
        LEFT JOIN tbl_faculty f ON f.user_id = u.user_id
            WHERE s.token = ? AND s.expires_at > datetime('now') AND u.status = 'Active'""",
        (token,))


def end_session(token):
    db.execute("DELETE FROM tbl_sessions WHERE token = ?", (token,))


# Short-lived signed links for manuscripts (token-gated file access).
_FILE_KEY = secrets.token_bytes(32)


def sign_file(capstone_id, minutes=30):
    exp = int((datetime.datetime.utcnow() + datetime.timedelta(minutes=minutes)).timestamp())
    msg = f"{capstone_id}.{exp}".encode()
    sig = hmac.new(_FILE_KEY, msg, hashlib.sha256).hexdigest()[:32]
    return f"{exp}.{sig}"


def check_file_sig(capstone_id, token):
    try:
        exp, sig = token.split(".")
        if int(exp) < datetime.datetime.utcnow().timestamp():
            return False
        good = hmac.new(_FILE_KEY, f"{capstone_id}.{exp}".encode(), hashlib.sha256).hexdigest()[:32]
        return hmac.compare_digest(good, sig)
    except (ValueError, AttributeError):
        return False
