BEGIN;

-- 보험료 지킴이. One car insurance policy per car, as the owner typed it. No row = not in use.
CREATE TABLE IF NOT EXISTS insurance_plans (
    vehicle_id    UUID PRIMARY KEY REFERENCES vehicles(id) ON DELETE CASCADE,
    renews_on     DATE NOT NULL,
    nav_app       TEXT NOT NULL CHECK (nav_app IN ('TMAP', 'NAVER')),
    insurer       TEXT CHECK (insurer IN ('SAMSUNG', 'HYUNDAI', 'DB', 'KB', 'HANA')),
    premium_krw   INTEGER CHECK (premium_krw BETWEEN 10000 AND 20000000),
    guide         BOOLEAN NOT NULL DEFAULT TRUE,
    -- The day the owner asked the insurer for the discount.
    applied_on    DATE,
    -- What the navigation app itself showed when the owner last looked.
    checked_at    TIMESTAMPTZ,
    checked_km    INTEGER CHECK (checked_km BETWEEN 0 AND 100000),
    checked_score SMALLINT CHECK (checked_score BETWEEN 0 AND 100),
    CHECK ((checked_at IS NULL) = (checked_km IS NULL) AND (checked_at IS NULL) = (checked_score IS NULL)),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- When the phone was asked to open its navigation. The destination itself is never stored.
CREATE TABLE IF NOT EXISTS insurance_guides (
    vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    sent_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (vehicle_id, sent_at)
);

-- Whether the config Tesla accepted asks for the destination. Only cars with a policy above send it.
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS telemetry_has_destination BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION vehicle_destination_wanted(vehicle UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
  SELECT vehicle_location_allowed(vehicle) AND EXISTS (SELECT 1 FROM insurance_plans WHERE vehicle_id = vehicle AND guide)
$$;

COMMIT;
