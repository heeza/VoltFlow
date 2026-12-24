BEGIN;

-- The car's location is stored and used only while this is AGREED. PAUSED keeps what is stored but collects and uses nothing.
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_consent TEXT NOT NULL DEFAULT 'NONE'
  CHECK (location_consent IN ('NONE', 'AGREED', 'PAUSED'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_consent_at TIMESTAMPTZ;
-- Set by a withdrawal: samples up to this moment still have to lose their location.
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_erase_until TIMESTAMPTZ;

-- Whether the config Tesla last accepted asks the car for its location. NULL = never accepted one.
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS telemetry_has_location BOOLEAN;

CREATE TABLE IF NOT EXISTS location_consent_events (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action         TEXT NOT NULL CHECK (action IN ('AGREED', 'PAUSED', 'RESUMED', 'WITHDRAWN')),
  terms_version  TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_location_consent_events_user ON location_consent_events (user_id, created_at DESC);

-- 위치정보법 제16조 제2항의 수집·이용·제공사실 확인자료. One row per car, purpose and hour; never holds a coordinate.
CREATE TABLE IF NOT EXISTS location_use_log (
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('COLLECT', 'CHARGE_COST', 'ALERT', 'AUTOMATION', 'WEATHER', 'VIEW')),
  hour        TIMESTAMPTZ NOT NULL,
  first_at    TIMESTAMPTZ NOT NULL,
  last_at     TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, hour, kind, vehicle_id)
);
CREATE INDEX IF NOT EXISTS idx_location_use_log_hour ON location_use_log (hour);

CREATE OR REPLACE FUNCTION vehicle_location_allowed(vehicle UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM vehicles v
    JOIN tesla_accounts a ON a.id = v.tesla_account_id
    JOIN users u ON u.id = a.user_id
    WHERE v.id = vehicle AND u.location_consent = 'AGREED'
  )
$$;

COMMIT;
