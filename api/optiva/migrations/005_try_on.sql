ALTER TABLE optiva.frame_scan_drafts ADD COLUMN try_on_geometry jsonb;
ALTER TABLE optiva.listing_frames
    ADD COLUMN try_on_geometry jsonb,
    ADD COLUMN try_on_enabled boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT try_on_requires_asset CHECK (
        NOT try_on_enabled OR (asset IS NOT NULL AND try_on_geometry IS NOT NULL)
    );
