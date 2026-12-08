-- VoltFlow Tesla live-integration indexes.
-- Safe to re-run. docker-entrypoint-initdb.d applies this only on a fresh data volume.
-- Existing volumes: psql "$DATABASE_URL" -f infra/db/init/02-tesla-live.sql

CREATE UNIQUE INDEX IF NOT EXISTS uq_tesla_accounts_user_sub
    ON tesla_accounts (user_id, tesla_user_sub);

-- One row per vehicle alert occurrence. The `alerts` record is a collection of
-- recent alerts, so the same alert is re-sent until it ends; the key keeps the
-- upsert idempotent and lets `ended_at` update the row it already created.
CREATE UNIQUE INDEX IF NOT EXISTS uq_alert_events_dedupe
    ON alert_events (vehicle_id, (metadata->>'dedupe_key'));
