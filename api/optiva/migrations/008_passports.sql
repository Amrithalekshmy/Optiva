CREATE TABLE optiva.eyewear_passports (
    id uuid PRIMARY KEY, listing_id uuid UNIQUE NOT NULL REFERENCES optiva.listings,
    owner_id uuid NOT NULL REFERENCES optiva.members,
    frame jsonb NOT NULL,
    share_frame boolean NOT NULL DEFAULT false,
    share_history boolean NOT NULL DEFAULT false,
    share_checks boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX eyewear_passports_owner ON optiva.eyewear_passports (owner_id);
CREATE TABLE optiva.passport_events (
    id uuid PRIMARY KEY, passport_id uuid NOT NULL REFERENCES optiva.eyewear_passports ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('repair','transfer')),
    description text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX passport_events_passport ON optiva.passport_events (passport_id, created_at DESC);
REVOKE ALL ON optiva.eyewear_passports,optiva.passport_events FROM PUBLIC;
