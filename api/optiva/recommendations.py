from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request

from .market import CARD, FROM
from .matching import RANK, explain
from .models import Prescription
from .rx_store import read_prescription
from .security import require_user

router = APIRouter()
# Bound the number of decryptions and the number of photos on a personalized response.
CANDIDATE_LIMIT = 120

def label(item, cipher, buyer):
    encrypted = item.pop("matching_rx")
    listing_rx = None
    if encrypted and buyer:
        listing_rx = Prescription.model_validate_json(cipher.decrypt(bytes(encrypted)))
    return explain(buyer, item["lens_type"], listing_rx)

@router.get("/recommendations")
def recommendations(request: Request, user=Depends(require_user)):
    cipher = request.app.state.cipher
    with request.app.state.pool.connection() as conn:
        buyer, _ = read_prescription(conn, cipher, user["id"])
        if buyer is None:
            return {"has_prescription": False, "items": []}
        rows = conn.execute("SELECT " + CARD + """,CASE WHEN l.share_prescription THEN l.prescription END AS matching_rx"""
                            + FROM + """ WHERE l.active AND l.seller_id<>%s
                            ORDER BY l.created_at DESC,l.id DESC LIMIT %s""",
                            (user["id"], CANDIDATE_LIMIT)).fetchall()
    for item in rows:
        item["compatibility"] = label(item, cipher, buyer)
    rows.sort(key=lambda item: RANK[item["compatibility"]])
    return {"has_prescription": True, "items": rows[:12]}

@router.get("/listings/{listing_id}/compatibility")
def compatibility(listing_id: UUID, request: Request, user=Depends(require_user)):
    cipher = request.app.state.cipher
    with request.app.state.pool.connection() as conn:
        item = conn.execute("""SELECT lens_type, CASE WHEN share_prescription THEN prescription END AS matching_rx
            FROM listings WHERE id=%s AND active AND seller_id<>%s""", (listing_id, user["id"])).fetchone()
        if item is None:
            raise HTTPException(404, "Listing not found.")
        buyer, _ = read_prescription(conn, cipher, user["id"])
    return {"has_prescription": buyer is not None, "compatibility": label(item, cipher, buyer)}
