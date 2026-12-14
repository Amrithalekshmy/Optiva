from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import Field
from psycopg.types.json import Jsonb

from .models import Input
from .security import require_user, session_user, throttle

router = APIRouter()

class Sharing(Input):
    share_frame: bool = False
    share_history: bool = False
    share_checks: bool = False

class Repair(Input):
    description: str = Field(min_length=2, max_length=300)

@router.get("/passports")
def mine(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        return conn.execute("""SELECT id, frame, share_frame, share_history, share_checks
            FROM eyewear_passports WHERE owner_id=%s ORDER BY created_at DESC LIMIT 100""", (user["id"],)).fetchall()

@router.post("/listings/{listing_id}/passport", status_code=201)
def create(listing_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(584031)")
        listing = conn.execute("""SELECT title,brand,shape FROM listings
            WHERE id=%s AND seller_id=%s AND active FOR UPDATE""", (listing_id,user["id"])).fetchone()
        if not listing:
            raise HTTPException(404, "Active listing not found.")
        frame = conn.execute("SELECT measurements FROM listing_frames WHERE listing_id=%s", (listing_id,)).fetchone()
        snapshot = {**listing, **(frame["measurements"] if frame else {"dimensions": {}, "colour": None})}
        conn.execute("""INSERT INTO eyewear_passports (id,listing_id,owner_id,frame)
            VALUES (%s,%s,%s,%s) ON CONFLICT (listing_id) DO NOTHING""", (uuid4(),listing_id,user["id"],Jsonb(snapshot)))
        passport = conn.execute("SELECT id FROM eyewear_passports WHERE listing_id=%s AND owner_id=%s",
                                (listing_id,user["id"])).fetchone()
        if not passport:
            raise HTTPException(409, "The passport belongs to another member.")
    return passport

def owned_passport(conn, passport_id, user):
    if not conn.execute("SELECT id FROM eyewear_passports WHERE id=%s AND owner_id=%s FOR UPDATE",
                        (passport_id,user["id"])).fetchone():
        raise HTTPException(404, "Passport not found.")

@router.put("/passports/{passport_id}", status_code=204)
def share(passport_id: UUID, data: Sharing, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        owned_passport(conn,passport_id,user)
        conn.execute("""UPDATE eyewear_passports SET share_frame=%s,share_history=%s,share_checks=%s
            WHERE id=%s""", (data.share_frame,data.share_history,data.share_checks,passport_id))

@router.post("/passports/{passport_id}/repairs", status_code=201)
def repair(passport_id: UUID, data: Repair, request: Request, user=Depends(require_user)):
    pool = request.app.state.pool
    throttle(pool, ("passport-repair:" + str(user["id"]), 15))
    with pool.connection() as conn:
        owned_passport(conn,passport_id,user)
        conn.execute("INSERT INTO passport_events (id,passport_id,kind,description) VALUES (%s,%s,'repair',%s)",
                     (uuid4(),passport_id,data.description))
    return {"recorded": True}

@router.get("/passports/{passport_id}")
def detail(passport_id: UUID, request: Request, user=Depends(session_user)):
    with request.app.state.pool.connection() as conn:
        row = conn.execute("SELECT * FROM eyewear_passports WHERE id=%s", (passport_id,)).fetchone()
        owner = bool(row and user and row["owner_id"] == user["id"])
        if not row or not (owner or row["share_frame"] or row["share_history"] or row["share_checks"]):
            raise HTTPException(404, "Passport not found.")
        result = {"id": passport_id, "owner": owner, "frame": row["frame"] if owner or row["share_frame"] else None,
                  "history": [], "checks": []}
        if owner:
            result["sharing"] = {key: row[key] for key in ("share_frame","share_history","share_checks")}
        if owner or row["share_history"]:
            result["history"] = conn.execute("""SELECT kind,description,created_at FROM passport_events
                WHERE passport_id=%s ORDER BY created_at DESC LIMIT 100""", (passport_id,)).fetchall()
        if owner or row["share_checks"]:
            result["checks"] = conn.execute("""SELECT status,clinic,requested_at,recorded_at,measurements
                FROM passport_checks WHERE passport_id=%s AND (%s OR status='recorded')
                ORDER BY requested_at DESC LIMIT 100""", (passport_id,owner)).fetchall()
    return result

def transfer_swap_passports(conn, swap_id):
    moved = conn.execute("""UPDATE eyewear_passports p
        SET owner_id=recipient.member_id, share_frame=false,share_history=false,share_checks=false
        FROM frame_swap_legs original JOIN frame_swap_legs recipient
            ON recipient.swap_id=original.swap_id AND recipient.receives_id=original.gives_id
        WHERE original.swap_id=%s AND p.listing_id=original.gives_id AND p.owner_id=original.member_id
        RETURNING p.id""", (swap_id,)).fetchall()
    for row in moved:
        conn.execute("UPDATE passport_checks SET status='cancelled' WHERE passport_id=%s AND status='pending'", (row["id"],))
        conn.execute("""INSERT INTO passport_events (id,passport_id,kind,description)
            VALUES (%s,%s,'transfer','Ownership updated after every swap participant confirmed handoff.')""",
            (uuid4(),row["id"]))
