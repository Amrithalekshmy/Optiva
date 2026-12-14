from uuid import UUID

from pydantic import Field, model_validator

from .models import Input, Shape

class FrameRequest(Input):
    shape: Shape | None = None
    max_price: int | None = Field(default=None, ge=1, le=100000)
    min_width: float | None = Field(default=None, ge=65, le=200)
    max_width: float | None = Field(default=None, ge=65, le=200)
    alerts: bool = False
    offer_id: UUID | None = None

    @model_validator(mode="after")
    def check_width(self):
        if self.min_width is not None and self.max_width is not None and self.min_width > self.max_width:
            raise ValueError("Minimum width must be at most maximum width.")
        if all(value is None for value in (self.shape, self.max_price, self.min_width, self.max_width)):
            raise ValueError("Choose at least one search criterion.")
        return self

def matches(request, listing):
    if request["buyer_id"] == listing["seller_id"]:
        return False
    width = listing.get("width")
    return (
        (request["shape"] is None or request["shape"] == listing["shape"])
        and (request["max_price"] is None or listing["price"] <= request["max_price"])
        and (request["min_width"] is None or width is not None and width >= request["min_width"])
        and (request["max_width"] is None or width is not None and width <= request["max_width"])
    )

# This static predicate mirrors matches() for set-based alert creation.
MATCH_SQL = """r.buyer_id<>l.seller_id AND l.active
    AND (r.shape IS NULL OR r.shape=l.shape)
    AND (r.max_price IS NULL OR l.price<=r.max_price)
    AND (r.min_width IS NULL OR (f.measurements #>> '{dimensions,frame_width,value}')::numeric>=r.min_width)
    AND (r.max_width IS NULL OR (f.measurements #>> '{dimensions,frame_width,value}')::numeric<=r.max_width)"""

def notify_listing(conn, listing_id):
    conn.execute("""INSERT INTO frame_alerts (request_id, listing_id)
        SELECT r.id,l.id FROM frame_requests r CROSS JOIN listings l
        LEFT JOIN listing_frames f ON f.listing_id=l.id
        WHERE r.active AND r.alerts AND l.id=%s AND """ + MATCH_SQL + " ON CONFLICT DO NOTHING", (listing_id,))
