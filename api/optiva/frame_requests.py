from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request

from .models import Input
from .request_matching import FrameRequest, MATCH_SQL
from .swaps import cancel_related
from .security import require_user, throttle

router = APIRouter(prefix="/frame-requests")

class AlertPreference(Input):
    enabled: bool

@router.get("")
def mine(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        own = conn.execute("""SELECT r.*, l.title AS offer_title FROM frame_requests r
            LEFT JOIN listings l ON l.id=r.offer_id WHERE r.buyer_id=%s AND r.active
            ORDER BY r.created_at DESC LIMIT 25""", (user["id"],)).fetchall()
        alerts = conn.execute("""SELECT a.request_id,l.id,l.title,a.seen_at FROM frame_alerts a
            JOIN frame_requests r ON r.id=a.request_id JOIN listings l ON l.id=a.listing_id
            WHERE r.buyer_id=%s AND r.active AND r.alerts AND l.active ORDER BY a.created_at DESC LIMIT 50""",
            (user["id"],)).fetchall()
        matches = conn.execute("""SELECT found.* FROM frame_requests r CROSS JOIN LATERAL (
            SELECT r.id AS request_id,l.id,l.title,l.price FROM listings l
            LEFT JOIN listing_frames f ON f.listing_id=l.id WHERE """ + MATCH_SQL + """
            ORDER BY l.created_at DESC,l.id LIMIT 5) found
            WHERE r.buyer_id=%s AND r.active""", (user["id"],)).fetchall()
    return {"requests": own, "alerts": alerts, "matches": matches}

@router.post("", status_code=201)
def create(data: FrameRequest, request: Request, user=Depends(require_user)):
    pool = request.app.state.pool
    throttle(pool, ("frame-request:" + str(user["id"]), 12))
    request_id = uuid4()
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(584031)")
        conn.execute("SELECT id FROM members WHERE id=%s FOR UPDATE", (user["id"],))
        if conn.execute("SELECT count(*) AS n FROM frame_requests WHERE buyer_id=%s AND active", (user["id"],)).fetchone()["n"] >= 25:
            raise HTTPException(409, "Close an existing request before adding another.")
        if data.offer_id:
            offer = conn.execute("SELECT id FROM listings WHERE id=%s AND seller_id=%s AND active FOR SHARE",
                                 (data.offer_id, user["id"])).fetchone()
            if not offer:
                raise HTTPException(422, "Choose one of your active listings as the swap offer.")
            if conn.execute("SELECT 1 FROM frame_requests WHERE offer_id=%s AND active", (data.offer_id,)).fetchone():
                raise HTTPException(409, "This listing already has an active swap request.")
        conn.execute("""INSERT INTO frame_requests (id,buyer_id,shape,max_price,min_width,max_width,alerts,offer_id)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""", (request_id,user["id"],data.shape,data.max_price,
            data.min_width,data.max_width,data.alerts,data.offer_id))
    return {"id": request_id}

@router.delete("/{request_id}", status_code=204)
def close(request_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(584031)")
        if not conn.execute("UPDATE frame_requests SET active=false WHERE id=%s AND buyer_id=%s",
                            (request_id,user["id"])).rowcount:
            raise HTTPException(404, "Request not found.")
        cancel_related(conn, "request", request_id)

@router.put("/{request_id}/alerts", status_code=204)
def set_alerts(request_id: UUID, data: AlertPreference, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(584031)")
        if not conn.execute("""UPDATE frame_requests SET alerts=%s
            WHERE id=%s AND buyer_id=%s AND active""", (data.enabled,request_id,user["id"])).rowcount:
            raise HTTPException(404, "Request not found.")
        if not data.enabled:
            conn.execute("DELETE FROM frame_alerts WHERE request_id=%s", (request_id,))

@router.put("/{request_id}/alerts/{listing_id}", status_code=204)
def seen(request_id: UUID, listing_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        if not conn.execute("""UPDATE frame_alerts a SET seen_at=now() FROM frame_requests r
            WHERE a.request_id=r.id AND r.buyer_id=%s AND a.request_id=%s AND a.listing_id=%s""",
            (user["id"],request_id,listing_id)).rowcount:
            raise HTTPException(404, "Alert not found.")
