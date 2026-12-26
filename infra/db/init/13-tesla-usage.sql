BEGIN;

-- Tesla bills every command, wake-up, request and streamed signal to VoltFlow's own developer account.
-- One row per user and calendar month (Korean time). Limits are checked and counted in the same statement.
CREATE TABLE IF NOT EXISTS tesla_usage (
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month     DATE NOT NULL,
  commands  INTEGER NOT NULL DEFAULT 0,
  wakes     INTEGER NOT NULL DEFAULT 0,
  requests  INTEGER NOT NULL DEFAULT 0,
  signals   BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, month)
);

-- Everyone together. Kept apart so that a deleted account does not lower the month's bill.
CREATE TABLE IF NOT EXISTS tesla_usage_total (
  month     DATE PRIMARY KEY,
  commands  BIGINT NOT NULL DEFAULT 0,
  wakes     BIGINT NOT NULL DEFAULT 0,
  requests  BIGINT NOT NULL DEFAULT 0,
  signals   BIGINT NOT NULL DEFAULT 0
);

-- Cars that had their 14 days. Outlives the account, so a new sign-up does not start another trial.
CREATE TABLE IF NOT EXISTS trial_vehicles (
  vin_hash    TEXT PRIMARY KEY,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- What the telemetry config Tesla last accepted asks for. NULL = none since this column exists.
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS telemetry_mode TEXT CHECK (telemetry_mode IN ('FULL', 'LIGHT', 'OFF'));
-- When Tesla last refused a config. A refusal costs money too, so the hourly sweep waits before it asks again.
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS telemetry_config_failed_at TIMESTAMPTZ;

COMMIT;
