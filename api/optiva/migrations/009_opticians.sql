CREATE TABLE optiva.opticians (
    member_id uuid PRIMARY KEY REFERENCES optiva.members,
    clinic text NOT NULL CHECK (length(clinic) BETWEEN 2 AND 100),
    approved_at timestamptz NOT NULL DEFAULT now(),
    active boolean NOT NULL DEFAULT true
);
CREATE TABLE optiva.passport_checks (
    id uuid PRIMARY KEY, passport_id uuid NOT NULL REFERENCES optiva.eyewear_passports ON DELETE CASCADE,
    requested_by uuid NOT NULL REFERENCES optiva.members,
    optician_id uuid NOT NULL REFERENCES optiva.opticians,
    clinic text NOT NULL,
    requested_at timestamptz NOT NULL DEFAULT now(),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','recorded','declined','cancelled')),
    recorded_at timestamptz,
    measurements jsonb,
    CHECK (optician_id<>requested_by),
    CHECK ((status='recorded')=(recorded_at IS NOT NULL AND measurements IS NOT NULL))
);
CREATE UNIQUE INDEX one_pending_passport_check ON optiva.passport_checks (passport_id) WHERE status='pending';
CREATE INDEX passport_checks_optician ON optiva.passport_checks (optician_id, requested_at DESC);
CREATE INDEX passport_checks_passport ON optiva.passport_checks (passport_id, requested_at DESC);
REVOKE ALL ON optiva.opticians,optiva.passport_checks FROM PUBLIC;
