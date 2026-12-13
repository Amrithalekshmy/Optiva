from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from psycopg.types.json import Jsonb

from .arm_scan import scan_marking
from .document_images import MAX_UPLOAD, read_image
from .frame_models import ComfortableFrame
from .frame_store import save_scan
from .frame_vision import analyze_front, estimate_dimensions, preview_geometry
from .ocr import scan_slots
from .security import require_user, throttle

router = APIRouter()

@router.post("/frames/digitize")
def digitize(request: Request, front: Annotated[UploadFile, File()],
             arm: Annotated[UploadFile | None, File()] = None,
             reference_lens_mm: Annotated[float | None, Form(ge=20, le=85, multiple_of=0.1)] = None,
             user=Depends(require_user)):
    pool = request.app.state.pool
    throttle(pool, ("frame-scan:" + str(user["id"]), 8))
    if not scan_slots.acquire(blocking=False):
        raise HTTPException(429, "Scanners are busy. Try again shortly.", headers={"Retry-After": "10"})
    try:
        image = read_image(front.file.read(MAX_UPLOAD + 1))
        marked = {}
        warnings = []
        if arm:
            arm_image = read_image(arm.file.read(MAX_UPLOAD + 1))
            try:
                marked = scan_marking(arm_image)
            except HTTPException as error:
                if error.status_code not in (422, 503):
                    raise
                warnings.append(error.detail)
            if not marked:
                warnings.append("Arm markings were unclear. Type the printed numbers or measure the frame with a ruler.")
        vision, quality_warnings = analyze_front(image)
        warnings.extend(quality_warnings)
        measurements = {field: {"value": value, "source": "arm_marking", "uncertainty_mm": None}
                        for field, value in marked.items()}
        lens_width = reference_lens_mm or marked.get("lens_width")
        if reference_lens_mm is not None:
            if marked.get("lens_width") not in (None, reference_lens_mm):
                warnings.append("Your ruler measurement differs from the arm marking and was used for the photo scale.")
            measurements["lens_width"] = {"value": reference_lens_mm, "source": "manual", "uncertainty_mm": None}
        result = {"measurements": measurements, "warnings": warnings,
                  "scan_id": None, "has_asset": bool(vision), "shape": None, "colour": None, "overlay": None}
        if vision:
            if lens_width is not None:
                estimates = estimate_dimensions(vision, lens_width)
                measurements.update({field: {**estimate, "source": "photo_estimate"}
                                     for field, estimate in estimates.items()})
                if len(estimates) < 2:
                    warnings.append("One or more photo estimates were out of range. Check the ruler reference.")
            else:
                warnings.append("Enter a ruler-measured lens width to estimate the frame width and lens height.")
            result.update(shape=vision.shape, colour=vision.colour,
                          overlay={"image_size": vision.image_size, "outline": vision.outline, "lenses": vision.lenses})
        if vision or marked:
            with pool.connection() as conn:
                result["scan_id"] = save_scan(conn, user["id"], vision.asset if vision else None, measurements,
                                              preview_geometry(vision) if vision else None)
        return result
    finally:
        scan_slots.release()

@router.get("/frames/drafts/{scan_id}/asset")
def draft_asset(scan_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        row = conn.execute("""SELECT asset FROM frame_scan_drafts WHERE id=%s AND member_id=%s
            AND expires_at > now() AND asset IS NOT NULL""", (scan_id, user["id"])).fetchone()
    if row is None:
        raise HTTPException(404, "Frame scan not found.")
    return Response(bytes(row["asset"]), media_type="image/png")

@router.get("/listings/{listing_id}/frame-asset")
def listing_asset(listing_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        row = conn.execute("""SELECT f.asset FROM listing_frames f JOIN listings l ON l.id=f.listing_id
            WHERE l.id=%s AND l.seller_id=%s AND f.asset IS NOT NULL""", (listing_id, user["id"])).fetchone()
    if row is None:
        raise HTTPException(404, "Frame asset not found.")
    return Response(bytes(row["asset"]), media_type="image/png")

@router.get("/account/comfortable-frame")
def comfortable_frame(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        row = conn.execute("SELECT measurements FROM comfortable_frames WHERE member_id=%s", (user["id"],)).fetchone()
    return {"frame": row["measurements"] if row else None}

@router.put("/account/comfortable-frame")
def save_comfortable_frame(data: ComfortableFrame, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("""INSERT INTO comfortable_frames (member_id,measurements) VALUES (%s,%s)
            ON CONFLICT (member_id) DO UPDATE SET measurements=excluded.measurements,updated_at=now()""",
            (user["id"], Jsonb(data.model_dump())))
    return {"frame": data}

@router.delete("/account/comfortable-frame", status_code=204)
def remove_comfortable_frame(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("DELETE FROM comfortable_frames WHERE member_id=%s", (user["id"],))
