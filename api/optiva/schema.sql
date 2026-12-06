CREATE SCHEMA IF NOT EXISTS optiva;
REVOKE ALL ON SCHEMA optiva FROM PUBLIC;
SET LOCAL search_path TO optiva;
CREATE TABLE IF NOT EXISTS members (
    id uuid PRIMARY KEY, email text UNIQUE NOT NULL, password_hash text NOT NULL,
    display_name text NOT NULL, city text NOT NULL DEFAULT '', bio text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash bytea PRIMARY KEY, member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at);
CREATE TABLE IF NOT EXISTS auth_attempts (
    key bytea NOT NULL, bucket bigint NOT NULL, attempts integer NOT NULL,
    PRIMARY KEY (key, bucket)
);
CREATE INDEX IF NOT EXISTS auth_attempts_bucket ON auth_attempts (bucket);
CREATE TABLE IF NOT EXISTS listings (
    id uuid PRIMARY KEY, seller_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
    title text NOT NULL, brand text NOT NULL, description text NOT NULL,
    price integer NOT NULL CHECK (price BETWEEN 1 AND 100000),
    condition text NOT NULL CHECK (condition IN ('Like new','Very good','Good','Fair')),
    shape text NOT NULL CHECK (shape IN ('Round','Square','Rectangle','Cat-eye','Other')),
    lens_type text NOT NULL CHECK (lens_type IN ('Frame only','Single vision','Progressive','Bifocal','Unknown')),
    prescription bytea, share_prescription boolean NOT NULL DEFAULT false,
    active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS listings_recent ON listings (created_at DESC, id DESC) WHERE active;
CREATE INDEX IF NOT EXISTS listings_price ON listings (price, id) WHERE active;
CREATE INDEX IF NOT EXISTS listings_seller ON listings (seller_id, created_at DESC);
CREATE TABLE IF NOT EXISTS photos (
    listing_id uuid NOT NULL REFERENCES listings ON DELETE CASCADE,
    position smallint NOT NULL CHECK (position BETWEEN 0 AND 3),
    jpeg bytea NOT NULL, PRIMARY KEY (listing_id, position)
);
CREATE TABLE IF NOT EXISTS saved (
    member_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
    listing_id uuid NOT NULL REFERENCES listings ON DELETE CASCADE,
    PRIMARY KEY (member_id, listing_id)
);
CREATE INDEX IF NOT EXISTS saved_listing ON saved (listing_id);
CREATE TABLE IF NOT EXISTS inquiries (
    id uuid PRIMARY KEY, listing_id uuid NOT NULL REFERENCES listings ON DELETE CASCADE,
    buyer_id uuid NOT NULL REFERENCES members ON DELETE CASCADE,
    body text NOT NULL, reply text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inquiries_buyer ON inquiries (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS inquiries_listing ON inquiries (listing_id, created_at DESC);
