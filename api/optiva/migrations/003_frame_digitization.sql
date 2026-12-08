CREATE TABLE IF NOT EXISTS optiva.frame_scan_drafts (
    id uuid PRIMARY KEY,
    member_id uuid NOT NULL REFERENCES optiva.members ON DELETE CASCADE,
    asset bytea NOT NULL,
    estimates jsonb NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 hours')
);
CREATE INDEX IF NOT EXISTS frame_scan_drafts_expiry ON optiva.frame_scan_drafts (expires_at);

CREATE TABLE IF NOT EXISTS optiva.listing_frames (
    listing_id uuid PRIMARY KEY REFERENCES optiva.listings ON DELETE CASCADE,
    measurements jsonb NOT NULL,
    asset bytea
);

CREATE TABLE IF NOT EXISTS optiva.comfortable_frames (
    member_id uuid PRIMARY KEY REFERENCES optiva.members ON DELETE CASCADE,
    measurements jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON optiva.frame_scan_drafts,optiva.listing_frames,optiva.comfortable_frames FROM PUBLIC;
