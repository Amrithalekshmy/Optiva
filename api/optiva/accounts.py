from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from psycopg.errors import UniqueViolation

from .models import Credentials, Profile, Registration
from .security import DUMMY_HASH, SESSION_COOKIE, digest, password_hash, password_matches, require_user, start_session, throttle

router = APIRouter()

@router.post("/account/register", status_code=201)
def register(data: Registration, request: Request, response: Response):
    pool = request.app.state.pool
    email = data.email.lower()
    throttle(pool, ("register-global", 100), ("register:" + email, 5))
    hashed = password_hash(data.password)
    try:
        with pool.connection() as conn:
            member_id = uuid4()
            conn.execute("INSERT INTO members (id,email,password_hash,display_name) VALUES (%s,%s,%s,%s)",
                         (member_id, email, hashed, data.display_name))
            start_session(conn, response, member_id)
    except UniqueViolation:
        raise HTTPException(409, "An account already exists for this email.") from None
    return {"id": member_id}

@router.post("/account/login")
def login(data: Credentials, request: Request, response: Response):
    pool = request.app.state.pool
    email = data.email.lower()
    throttle(pool, ("login-global", 500), ("login:" + email, 10))
    with pool.connection() as conn:
        member = conn.execute("SELECT id, password_hash FROM members WHERE email=%s", (email,)).fetchone()
    matches = password_matches(data.password, member["password_hash"] if member else DUMMY_HASH)
    if not matches or member is None:
        raise HTTPException(401, "Email or password is incorrect.")
    with pool.connection() as conn:
        prior = request.cookies.get(SESSION_COOKIE)
        if prior:
            conn.execute("DELETE FROM sessions WHERE token_hash=%s", (digest(prior),))
        start_session(conn, response, member["id"])
    return {"id": member["id"]}

@router.post("/account/logout", status_code=204)
def logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        with request.app.state.pool.connection() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash=%s", (digest(token),))
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="lax")

@router.get("/account")
def account(user=Depends(require_user)):
    return user

@router.put("/account")
def update(data: Profile, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        return conn.execute(
            """UPDATE members SET display_name=%s, city=%s, bio=%s WHERE id=%s
            RETURNING id,email,display_name,city,bio""",
            (data.display_name, data.city, data.bio, user["id"]),
        ).fetchone()

@router.get("/members/{member_id}")
def public_profile(member_id: UUID, request: Request):
    with request.app.state.pool.connection() as conn:
        member = conn.execute("SELECT id,display_name,city,bio FROM members WHERE id=%s", (member_id,)).fetchone()
    if member is None:
        raise HTTPException(404, "Profile not found.")
    return member
