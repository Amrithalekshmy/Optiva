import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request, Response

SESSION_COOKIE = "optiva_session"
SESSION_AGE = 7 * 24 * 60 * 60

def digest(value: str) -> bytes:
    return hashlib.sha256(value.encode()).digest()

def password_hash(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    key = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**15, r=8, p=1, maxmem=64*1024*1024)
    return f"{salt}:{key.hex()}"

def password_matches(password: str, stored: str) -> bool:
    return hmac.compare_digest(password_hash(password, stored.split(":", 1)[0]), stored)

DUMMY_HASH = password_hash(secrets.token_hex(32))

def throttle(pool, *keys: tuple[str, int]):
    bucket = int(time.time()) // 900
    exceeded = False
    with pool.connection() as conn:
        conn.execute("DELETE FROM auth_attempts WHERE bucket < %s", (bucket - 1,))
        for key, limit in sorted(keys):
            row = conn.execute(
                """INSERT INTO auth_attempts (key, bucket, attempts) VALUES (%s, %s, 1)
                ON CONFLICT (key, bucket) DO UPDATE SET attempts = auth_attempts.attempts + 1
                RETURNING attempts""", (digest(key), bucket),
            ).fetchone()
            exceeded |= row["attempts"] > limit
    if exceeded:
        raise HTTPException(429, "Too many attempts. Please try again in a few minutes.", headers={"Retry-After": "900"})

def start_session(conn, response: Response, member_id):
    token = secrets.token_urlsafe(32)
    conn.execute("DELETE FROM sessions WHERE expires_at <= now()")
    conn.execute("INSERT INTO sessions VALUES (%s, %s, %s)",
                 (digest(token), member_id, datetime.now(timezone.utc) + timedelta(seconds=SESSION_AGE)))
    response.set_cookie(SESSION_COOKIE, token, max_age=SESSION_AGE, httponly=True,
                        secure=os.environ.get("COOKIE_SECURE", "true").lower() == "true", samesite="lax")

def session_user(request: Request):
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    with request.app.state.pool.connection() as conn:
        return conn.execute(
            """SELECT m.id, m.email, m.display_name, m.city, m.bio FROM sessions s
            JOIN members m ON m.id = s.member_id WHERE s.token_hash = %s AND s.expires_at > now()""",
            (digest(token),),
        ).fetchone()

def require_user(request: Request):
    user = getattr(request.state, "upload_user", None) or session_user(request)
    if user is None:
        raise HTTPException(401, "Please sign in to continue.")
    return user
