from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from psycopg.types.json import Jsonb
from pydantic import model_validator

from .frame_models import FrameDimensions
from .models import Input
from .passports import owned_passport
from .security import require_user, throttle

router = APIRouter()

class CheckRequest(Input):
    optician_id: UUID

class CheckDecision(Input):
    action: Literal["record", "decline"]
    measurements: FrameDimensions | None = None
    attested: bool = False

    @model_validator(mode="after")
    def check_values(self):
        if self.action == "record" and not (self.attested and self.measurements and self.measurements.model_dump(exclude_none=True)):
            raise ValueError("Record at least one measured dimension.")
        return self

@router.get("/opticians")
def directory(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        return conn.execute("""SELECT member_id,clinic FROM opticians
            WHERE active AND member_id<>%s ORDER BY clinic,member_id LIMIT 100""", (user["id"],)).fetchall()

@router.post("/passports/{passport_id}/checks", status_code=201)
def request_check(passport_id: UUID, data: CheckRequest, request: Request, user=Depends(require_user)):
    pool = request.app.state.pool
    throttle(pool, ("passport-check:" + str(user["id"]), 10))
    with pool.connection() as conn:
        owned_passport(conn,passport_id,user)
        optician = conn.execute("SELECT clinic FROM opticians WHERE member_id=%s AND active FOR SHARE",
                                (data.optician_id,)).fetchone()
        if not optician or data.optician_id == user["id"]:
            raise HTTPException(422, "Choose an approved optician.")
        if not conn.execute("""INSERT INTO passport_checks (id,passport_id,requested_by,optician_id,clinic)
            VALUES (%s,%s,%s,%s,%s) ON CONFLICT (passport_id) WHERE status='pending' DO NOTHING""",
            (uuid4(),passport_id,user["id"],data.optician_id,optician["clinic"])).rowcount:
            raise HTTPException(409, "This passport already has a pending check.")
    return {"requested": True}

@router.delete("/passports/{passport_id}/checks", status_code=204)
def cancel_check(passport_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        owned_passport(conn,passport_id,user)
        conn.execute("UPDATE passport_checks SET status='cancelled' WHERE passport_id=%s AND status='pending'",
                     (passport_id,))

@router.get("/optician-checks")
def inbox(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        if not conn.execute("SELECT 1 FROM opticians WHERE member_id=%s AND active", (user["id"],)).fetchone():
            return {"eligible": False, "checks": []}
        rows = conn.execute("""SELECT c.id,c.status,c.requested_at,c.recorded_at,c.measurements,p.frame
            FROM passport_checks c JOIN eyewear_passports p ON p.id=c.passport_id
            WHERE c.optician_id=%s AND c.status='pending' AND p.owner_id=c.requested_by
            ORDER BY c.requested_at LIMIT 50""", (user["id"],)).fetchall()
    return {"eligible": True, "checks": rows}

@router.put("/optician-checks/{check_id}", status_code=204)
def decide(check_id: UUID, data: CheckDecision, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        row = conn.execute("""SELECT p.id FROM passport_checks c JOIN eyewear_passports p ON p.id=c.passport_id
            WHERE c.id=%s AND c.optician_id=%s AND p.owner_id=c.requested_by FOR UPDATE OF p""",
            (check_id,user["id"])).fetchone()
        if not row or not conn.execute("SELECT 1 FROM opticians WHERE member_id=%s AND active FOR SHARE",
                                       (user["id"],)).fetchone():
            raise HTTPException(404, "Verification request not found.")
        if data.action == "record":
            updated = conn.execute("""UPDATE passport_checks SET status='recorded',recorded_at=now(),measurements=%s
                WHERE id=%s AND status='pending'""", (Jsonb(data.measurements.model_dump(exclude_none=True)),check_id))
        else:
            updated = conn.execute("UPDATE passport_checks SET status='declined' WHERE id=%s AND status='pending'", (check_id,))
        if not updated.rowcount:
            raise HTTPException(409, "This request has already been closed.")
