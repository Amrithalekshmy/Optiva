CREATE TABLE IF NOT EXISTS optiva.member_prescriptions (
    member_id uuid PRIMARY KEY REFERENCES optiva.members ON DELETE CASCADE,
    encrypted bytea NOT NULL,
    confirmed_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON optiva.member_prescriptions FROM PUBLIC;
