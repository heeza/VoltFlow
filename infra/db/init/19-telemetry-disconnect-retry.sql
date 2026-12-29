BEGIN;

-- Short-lived retry queue for stopping a deleted account's Tesla telemetry stream when Tesla does not answer
-- during DELETE /me. Stores only the VIN and encrypted OAuth tokens (no user reference) and expires after 7 days.
CREATE TABLE IF NOT EXISTS pending_telemetry_disconnects (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vin               TEXT NOT NULL UNIQUE,
  access_token_enc  BYTEA NOT NULL,
  refresh_token_enc BYTEA NOT NULL,
  token_expires_at  TIMESTAMPTZ NOT NULL,
  attempts          INTEGER NOT NULL DEFAULT 0,
  last_error        TEXT,
  next_attempt_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at        TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '7 days',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pending_telemetry_disconnects_due
  ON pending_telemetry_disconnects (next_attempt_at);

COMMIT;
