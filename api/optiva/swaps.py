from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request

from .models import Input
from .passports import transfer_swap_passports
from .security import require_user, throttle
from .swap_graph import find_cycle

router = APIRouter(prefix="/swaps")

class Proposal(Input):
    request_id: UUID

class Decision(Input):
    action: Literal["accept", "withdraw", "confirm_handoff"]

OFFER_QUERY = """SELECT r.*, l.seller_id, l.shape AS offered_shape, l.price,
    (f.measurements #>> '{dimensions,frame_width,value}')::numeric AS width
    FROM frame_requests r JOIN listings l ON l.id=r.offer_id
    LEFT JOIN listing_frames f ON f.listing_id=l.id
    WHERE r.active AND l.active AND l.seller_id=r.buyer_id
    AND NOT EXISTS (SELECT 1 FROM frame_swap_legs g JOIN frame_swaps s ON s.id=g.swap_id
        WHERE g.gives_id=l.id AND s.state IN ('pending','agreed') AND s.expires_at>now())"""

def graph_node(row):
    return {**row, "offered": {**row, "shape": row["offered_shape"]}}

@router.post("", status_code=201)
def propose(data: Proposal, request: Request, user=Depends(require_user)):
    pool = request.app.state.pool
    throttle(pool, ("swap-proposal:" + str(user["id"]), 12))
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(584031)")
        start = conn.execute(OFFER_QUERY + " AND r.id=%s AND r.buyer_id=%s", (data.request_id,user["id"])).fetchone()
        if not start:
            raise HTTPException(404, "This request has no available swap offer.")
        others = conn.execute(OFFER_QUERY + " AND r.buyer_id<>%s ORDER BY r.created_at DESC,r.id LIMIT 100",
                              (user["id"],)).fetchall()
        cycle = find_cycle(graph_node(start), [graph_node(row) for row in others])
        if not cycle:
            raise HTTPException(409, "No available swap cycle matches this request yet.")
        swap_id = uuid4()
        conn.execute("INSERT INTO frame_swaps (id) VALUES (%s)", (swap_id,))
        for i,row in enumerate(cycle):
            conn.execute("""INSERT INTO frame_swap_legs (swap_id,member_id,request_id,gives_id,receives_id)
                VALUES (%s,%s,%s,%s,%s)""", (swap_id,row["buyer_id"],row["id"],row["offer_id"],cycle[(i+1)%len(cycle)]["offer_id"]))
    return {"id": swap_id}

@router.get("")
def mine(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        rows = conn.execute("""SELECT s.id,
            CASE WHEN s.expires_at<=now() AND s.state IN ('pending','agreed') THEN 'expired' ELSE s.state END AS state,
            s.expires_at, a.accepted, a.handed_off, g.title AS gives, r.title AS receives,
            a.gives_id,a.receives_id, recipient.member_id AS recipient_id,
            m.display_name AS recipient
            FROM frame_swap_legs a JOIN frame_swaps s ON s.id=a.swap_id
            JOIN listings g ON g.id=a.gives_id JOIN listings r ON r.id=a.receives_id
            JOIN frame_swap_legs recipient ON recipient.swap_id=s.id AND recipient.receives_id=a.gives_id
            JOIN members m ON m.id=recipient.member_id
            WHERE a.member_id=%s ORDER BY s.created_at DESC LIMIT 50""", (user["id"],)).fetchall()
    return rows

@router.put("/{swap_id}", status_code=204)
def decide(swap_id: UUID, data: Decision, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(584031)")
        row = conn.execute("""SELECT s.state, s.expires_at>now() AS current
            FROM frame_swaps s JOIN frame_swap_legs g ON s.id=g.swap_id
            WHERE s.id=%s AND g.member_id=%s""", (swap_id,user["id"])).fetchone()
        if not row:
            raise HTTPException(404, "Swap not found.")
        state = row["state"]
        if state not in ("pending", "agreed") or not row["current"]:
            raise HTTPException(409, "This swap is closed or has expired.")
        if data.action == "withdraw":
            conn.execute("UPDATE frame_swaps SET state='cancelled' WHERE id=%s", (swap_id,))
            return
        if data.action == "accept" and state == "pending":
            conn.execute("UPDATE frame_swap_legs SET accepted=true WHERE swap_id=%s AND member_id=%s", (swap_id,user["id"]))
            conn.execute("""UPDATE frame_swaps SET state='agreed', expires_at=now()+interval '7 days'
                WHERE id=%s AND NOT EXISTS (SELECT 1 FROM frame_swap_legs WHERE swap_id=%s AND NOT accepted)""", (swap_id,swap_id))
            return
        if data.action == "confirm_handoff" and state == "agreed":
            conn.execute("UPDATE frame_swap_legs SET handed_off=true WHERE swap_id=%s AND member_id=%s", (swap_id,user["id"]))
            if not conn.execute("SELECT 1 FROM frame_swap_legs WHERE swap_id=%s AND NOT handed_off", (swap_id,)).fetchone():
                complete_swap(conn, swap_id)
            return
        raise HTTPException(409, "This action is unavailable at the current stage.")

def complete_swap(conn, swap_id):
    transfer_swap_passports(conn, swap_id)
    conn.execute("""UPDATE listings SET active=false,prescription=NULL,share_prescription=false WHERE id IN
        (SELECT gives_id FROM frame_swap_legs WHERE swap_id=%s)""", (swap_id,))
    conn.execute("""UPDATE frame_requests SET active=false WHERE id IN
        (SELECT request_id FROM frame_swap_legs WHERE swap_id=%s)""", (swap_id,))
    conn.execute("UPDATE frame_swaps SET state='completed' WHERE id=%s", (swap_id,))

def cancel_related(conn, target, item_id):
    column = "request_id" if target == "request" else "gives_id"
    conn.execute("""UPDATE frame_swaps SET state='cancelled' WHERE state IN ('pending','agreed') AND id IN
        (SELECT swap_id FROM frame_swap_legs WHERE """ + column + "=%s)", (item_id,))
