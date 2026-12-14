CREATE TABLE optiva.frame_requests (
    id uuid PRIMARY KEY, buyer_id uuid NOT NULL REFERENCES optiva.members ON DELETE CASCADE,
    shape text, max_price integer, min_width numeric, max_width numeric,
    alerts boolean NOT NULL, active boolean NOT NULL DEFAULT true,
    offer_id uuid REFERENCES optiva.listings ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (min_width IS NULL OR max_width IS NULL OR min_width <= max_width)
);
CREATE INDEX frame_requests_buyer ON optiva.frame_requests (buyer_id, created_at DESC);
CREATE UNIQUE INDEX active_frame_offer ON optiva.frame_requests (offer_id) WHERE active AND offer_id IS NOT NULL;
CREATE TABLE optiva.frame_alerts (
    request_id uuid REFERENCES optiva.frame_requests ON DELETE CASCADE,
    listing_id uuid REFERENCES optiva.listings ON DELETE CASCADE,
    seen_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (request_id, listing_id)
);
CREATE INDEX frame_alert_listing ON optiva.frame_alerts (listing_id);
REVOKE ALL ON optiva.frame_requests, optiva.frame_alerts FROM PUBLIC;
