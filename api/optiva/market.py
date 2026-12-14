from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile
from pydantic import ValidationError
from psycopg import sql

from .frame_models import FrameDetails
from .frame_store import get_listing_frame, save_listing_frame
from .images import MAX_PHOTO_BYTES, normalize_photo
from .models import Condition, LensType, ListingInput, Prescription, Shape, Sort
from .request_matching import notify_listing
from .swaps import cancel_related
from .security import require_user, session_user, throttle

router = APIRouter()
CARD = """l.id,l.title,l.brand,l.price,l.condition,l.shape,l.lens_type,l.created_at,l.active,
    m.id AS seller_id,m.display_name AS seller_name,m.city,
    (SELECT count(*) FROM photos p WHERE p.listing_id=l.id) AS photo_count"""
FROM = " FROM listings l JOIN members m ON m.id=l.seller_id"
ORDER = {"newest": "l.created_at DESC,l.id DESC", "price-asc": "l.price ASC,l.id ASC",
         "price-desc": "l.price DESC,l.id DESC"}

@router.get("/listings")
def browse(request: Request, q: Annotated[str, Query(max_length=100)] = "",
           condition: Condition | None = None, shape: Shape | None = None,
           lens_type: LensType | None = None, sort: Sort = "newest",
           max_price: Annotated[int | None, Query(ge=1, le=100000)] = None,
           seller: UUID | None = None, page: Annotated[int, Query(ge=1, le=1000)] = 1):
    if "\x00" in q:
        raise HTTPException(422, "Enter a valid search term.")
    conditions = [sql.SQL("l.active")]
    params = []
    for word in q.lower().split():
        conditions.append(sql.SQL("strpos(lower(concat_ws(' ',l.title,l.brand,l.description,l.shape,m.city)), %s) > 0"))
        params.append(word)
    for column, value in (("condition", condition), ("shape", shape), ("lens_type", lens_type), ("seller_id", seller)):
        if value is not None:
            conditions.append(sql.SQL("l.{}=%s").format(sql.Identifier(column)))
            params.append(value)
    if max_price is not None:
        conditions.append(sql.SQL("l.price <= %s"))
        params.append(max_price)
    query = sql.SQL("SELECT " + CARD + FROM + " WHERE {} ORDER BY {} LIMIT 13 OFFSET %s").format(
        sql.SQL(" AND ").join(conditions), sql.SQL(ORDER[sort]))
    with request.app.state.pool.connection() as conn:
        rows = conn.execute(query, (*params, (page - 1) * 12)).fetchall()
    return {"items": rows[:12], "has_more": len(rows) > 12 and page < 1000}

@router.get("/listings/{listing_id}")
def detail(listing_id: UUID, request: Request, user=Depends(session_user)):
    viewer = user["id"] if user else None
    with request.app.state.pool.connection() as conn:
        item = conn.execute("SELECT " + CARD + """,l.description,l.prescription,l.share_prescription,
            EXISTS(SELECT 1 FROM saved s WHERE s.member_id=%s AND s.listing_id=l.id) AS saved"""
            + FROM + " WHERE l.id=%s AND (l.active OR l.seller_id=%s)", (viewer, listing_id, viewer)).fetchone()
        frame = get_listing_frame(conn, listing_id) if item else None
        passport = conn.execute("""SELECT id FROM eyewear_passports WHERE listing_id=%s
            AND (share_frame OR share_history OR share_checks)""", (listing_id,)).fetchone() if item else None
    if item is None:
        raise HTTPException(404, "Listing not found.")
    item["passport_id"] = passport["id"] if passport else None
    item["frame"] = frame["measurements"] if frame else None
    item["has_frame_asset"] = bool(frame and frame["has_asset"] and viewer == item["seller_id"])
    item["try_on_ready"] = bool(frame and frame["try_on_enabled"] and item["active"])
    item["try_on_geometry"] = frame["try_on_geometry"] if viewer and item["try_on_ready"] else None
    item["can_manage_try_on"] = bool(item["has_frame_asset"] and frame["try_on_geometry"] and item["active"])
    encrypted = item.pop("prescription")
    shared = item.pop("share_prescription")
    owner = viewer == item["seller_id"]
    item["can_sign_in_to_view"] = bool(encrypted and shared and viewer is None)
    item["prescription"] = None
    if encrypted and (owner or (shared and viewer)):
        item["prescription"] = Prescription.model_validate_json(request.app.state.cipher.decrypt(bytes(encrypted)))
    item["is_owner"] = owner
    return item

@router.get("/listings/{listing_id}/photos/{position}")
def photo(listing_id: UUID, position: int, request: Request, user=Depends(session_user)):
    with request.app.state.pool.connection() as conn:
        row = conn.execute("""SELECT p.jpeg FROM photos p JOIN listings l ON l.id=p.listing_id
            WHERE l.id=%s AND p.position=%s AND (l.active OR l.seller_id=%s)""",
            (listing_id, position, user["id"] if user else None)).fetchone()
    if row is None:
        raise HTTPException(404, "Photo not found.")
    return Response(bytes(row["jpeg"]), media_type="image/jpeg")

class PublishListing(ListingInput):
    frame: FrameDetails | None = None

@router.post("/listings", status_code=201)
def publish(request: Request, payload: Annotated[str, Form(max_length=5000)],
            photos: Annotated[list[UploadFile], File()], user=Depends(require_user)):
    if not 1 <= len(photos) <= 4:
        raise HTTPException(422, "Add between one and four photographs.")
    try:
        data = PublishListing.model_validate_json(payload)
    except ValidationError:
        raise HTTPException(422, "Check the listing fields and supported prescription values.") from None
    if data.prescription and data.lens_type not in ("Single vision", "Progressive", "Bifocal"):
        raise HTTPException(422, "Choose the lens type before adding a prescription.")
    if data.prescription:
        for eye in (data.prescription.right, data.prescription.left):
            if bool(eye.cylinder) != (eye.axis is not None):
                raise HTTPException(422, "Provide an axis only when cylinder power is nonzero.")
    pool = request.app.state.pool
    throttle(pool, ("listing:" + str(user["id"]), 12))
    images = [normalize_photo(upload.file.read(MAX_PHOTO_BYTES + 1)) for upload in photos]
    encrypted = request.app.state.cipher.encrypt(data.prescription.model_dump_json().encode()) if data.prescription else None
    listing_id = uuid4()
    with pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(584031)")
        conn.execute("""INSERT INTO listings
            (id,seller_id,title,brand,description,price,condition,shape,lens_type,prescription,share_prescription)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
            (listing_id,user["id"],data.title,data.brand,data.description,data.price,data.condition,
             data.shape,data.lens_type,encrypted,bool(encrypted and data.share_prescription)))
        with conn.cursor() as cursor:
            cursor.executemany("INSERT INTO photos VALUES (%s,%s,%s)",
                               [(listing_id, index, image) for index, image in enumerate(images)])
        if data.frame:
            save_listing_frame(conn, listing_id, user["id"], data.frame)
        notify_listing(conn, listing_id)
    return {"id": listing_id}

@router.delete("/listings/{listing_id}", status_code=204)
def archive(listing_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("SELECT pg_advisory_xact_lock(584031)")
        result = conn.execute("""UPDATE listings SET active=false, prescription=NULL,share_prescription=false
            WHERE id=%s AND seller_id=%s""", (listing_id,user["id"]))
        if not result.rowcount:
            raise HTTPException(404, "Listing not found.")
        cancel_related(conn, "listing", listing_id)

@router.get("/account/listings")
def own_listings(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        return conn.execute("SELECT " + CARD + FROM + " WHERE l.seller_id=%s ORDER BY l.created_at DESC",
                            (user["id"],)).fetchall()

@router.get("/saved")
def saved(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        return conn.execute("SELECT " + CARD + FROM + """
            JOIN saved s ON s.listing_id=l.id WHERE s.member_id=%s AND l.active ORDER BY l.created_at DESC""",
            (user["id"],)).fetchall()

@router.put("/saved/{listing_id}", status_code=204)
def save(listing_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        exists = conn.execute("SELECT id FROM listings WHERE id=%s AND active FOR SHARE", (listing_id,)).fetchone()
        if not exists:
            raise HTTPException(404, "Listing not found.")
        conn.execute("INSERT INTO saved VALUES (%s,%s) ON CONFLICT DO NOTHING", (user["id"],listing_id))

@router.delete("/saved/{listing_id}", status_code=204)
def unsave(listing_id: UUID, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("DELETE FROM saved WHERE member_id=%s AND listing_id=%s", (user["id"],listing_id))
