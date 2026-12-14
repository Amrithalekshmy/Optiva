CREATE TABLE optiva.frame_swaps (
    id uuid PRIMARY KEY,
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','agreed','cancelled','completed','expired')),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '3 days',
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE optiva.frame_swap_legs (
    swap_id uuid REFERENCES optiva.frame_swaps ON DELETE CASCADE,
    member_id uuid REFERENCES optiva.members ON DELETE CASCADE,
    request_id uuid REFERENCES optiva.frame_requests ON DELETE CASCADE,
    gives_id uuid NOT NULL REFERENCES optiva.listings,
    receives_id uuid NOT NULL REFERENCES optiva.listings,
    accepted boolean NOT NULL DEFAULT false,
    handed_off boolean NOT NULL DEFAULT false,
    PRIMARY KEY (swap_id, member_id),
    UNIQUE (swap_id, gives_id),
    CHECK (gives_id<>receives_id)
);
CREATE INDEX swap_legs_member ON optiva.frame_swap_legs (member_id, swap_id);
CREATE INDEX swap_legs_offer ON optiva.frame_swap_legs (gives_id);
REVOKE ALL ON optiva.frame_swaps,optiva.frame_swap_legs FROM PUBLIC;
