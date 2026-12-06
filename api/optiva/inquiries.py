from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, HTTPException, Request

from .models import Message
from .security import require_user, throttle

router = APIRouter()

@router.post("/listings/{listing_id}/inquiries", status_code=201)
def inquire(listing_id: UUID, data: Message, request: Request, user=Depends(require_user)):
    pool = request.app.state.pool
    throttle(pool, ("inquire:" + str(user["id"]), 15))
    with pool.connection() as conn:
        row = conn.execute("SELECT seller_id FROM listings WHERE id=%s AND active FOR SHARE", (listing_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Listing not found.")
        if row["seller_id"] == user["id"]:
            raise HTTPException(422, "This is your listing.")
        conn.execute("INSERT INTO inquiries (id, listing_id, buyer_id, body) VALUES (%s,%s,%s,%s)",
                     (uuid4(), listing_id, user["id"], data.body))
    return {"sent": True}

@router.get("/account/inquiries")
def inquiries(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        return conn.execute("""SELECT i.id, i.listing_id, i.body, i.reply, l.title,
            (l.seller_id=%s) AS received, b.display_name AS buyer_name, s.display_name AS seller_name
            FROM inquiries i JOIN listings l ON l.id=i.listing_id
            JOIN members b ON b.id=i.buyer_id JOIN members s ON s.id=l.seller_id
            WHERE i.buyer_id=%s OR l.seller_id=%s ORDER BY i.created_at DESC LIMIT 100""",
            (user["id"],user["id"],user["id"])).fetchall()

@router.put("/account/inquiries/{inquiry_id}/reply", status_code=204)
def reply(inquiry_id: UUID, data: Message, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        row = conn.execute("""UPDATE inquiries i SET reply=%s FROM listings l
            WHERE i.id=%s AND l.id=i.listing_id AND l.seller_id=%s AND i.reply IS NULL RETURNING i.id""",
            (data.body,inquiry_id,user["id"])).fetchone()
        if row is None:
            raise HTTPException(404, "Open inquiry not found.")
