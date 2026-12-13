from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from .models import Input
from .security import require_user

router = APIRouter()

class PreviewConsent(Input):
    enabled: bool

@router.get("/listings/{listing_id}/try-on-asset")
def try_on_asset(listing_id: UUID, request: Request, _user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        row = conn.execute("""SELECT f.asset FROM listing_frames f JOIN listings l ON l.id=f.listing_id
            WHERE l.id=%s AND l.active AND f.try_on_enabled""", (listing_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "Virtual preview unavailable.")
    return Response(bytes(row["asset"]), media_type="image/png")

@router.put("/listings/{listing_id}/try-on", status_code=204)
def set_preview(listing_id: UUID, data: PreviewConsent, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        owner = conn.execute("""SELECT id FROM listings
            WHERE id=%s AND seller_id=%s AND active FOR UPDATE""", (listing_id, user["id"])).fetchone()
        if owner is None:
            raise HTTPException(404, "Listing not found.")
        updated = conn.execute("""UPDATE listing_frames SET try_on_enabled=%s
            WHERE listing_id=%s AND try_on_geometry IS NOT NULL AND asset IS NOT NULL""",
            (data.enabled, listing_id)).rowcount
        if not updated:
            raise HTTPException(422, "This listing needs a calibrated cutout to enable try-on.")
