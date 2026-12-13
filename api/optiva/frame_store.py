from uuid import uuid4

from fastapi import HTTPException
from psycopg.types.json import Jsonb

from .frame_models import FrameDetails, FrameDimensions

def save_scan(conn, member_id, asset, estimates, geometry=None):
    scan_id = uuid4()
    conn.execute("DELETE FROM frame_scan_drafts WHERE expires_at <= now()")
    conn.execute("""INSERT INTO frame_scan_drafts (id,member_id,asset,estimates,try_on_geometry)
                 VALUES (%s,%s,%s,%s,%s)""", (scan_id, member_id, asset, Jsonb(estimates), Jsonb(geometry) if geometry else None))
    return scan_id

def save_listing_frame(conn, listing_id, member_id, data: FrameDetails):
    original = {}
    asset = None
    geometry = None
    if data.scan_id:
        row = conn.execute("""DELETE FROM frame_scan_drafts WHERE id=%s AND member_id=%s
            AND expires_at > now() RETURNING asset,estimates,try_on_geometry""", (data.scan_id, member_id)).fetchone()
        if row is None:
            raise HTTPException(422, "Frame scan expired or is unavailable. Scan again or publish manual measurements.")
        original = row["estimates"]
        asset = row["asset"] if data.keep_asset else None
        geometry = row["try_on_geometry"] if asset else None
    recorded = {}
    for field in FrameDimensions.model_fields:
        value = getattr(data, field)
        if value is None:
            continue
        estimate = original.get(field, {})
        scale_changed = (estimate.get("source") == "photo_estimate"
                         and original.get("lens_width", {}).get("value") != data.lens_width)
        recorded[field] = (estimate if estimate.get("value") == value and not scale_changed else
                           {"value": value, "source": "manual", "uncertainty_mm": None})
    if data.share_try_on and not geometry:
        raise HTTPException(422, "A reviewed cutout is required to enable virtual try-on.")
    if asset or recorded or data.colour:
        conn.execute("""INSERT INTO listing_frames (listing_id,measurements,asset,try_on_geometry,try_on_enabled)
            VALUES (%s,%s,%s,%s,%s)""",
            (listing_id, Jsonb({"dimensions": recorded, "colour": data.colour}), asset,
             Jsonb(geometry) if geometry else None, data.share_try_on))

def get_listing_frame(conn, listing_id):
    return conn.execute("""SELECT measurements, (asset IS NOT NULL) AS has_asset, try_on_geometry, try_on_enabled
        FROM listing_frames WHERE listing_id=%s""", (listing_id,)).fetchone()
