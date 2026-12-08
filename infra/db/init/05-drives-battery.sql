-- VoltFlow drive logs & battery health (SOH).
-- Safe to re-run. docker-entrypoint-initdb.d applies this only on a fresh data volume.
-- Existing volumes: docker exec -i voltflow-postgres psql -U voltflow -d voltflow < infra/db/init/05-drives-battery.sql

-- Keyset pagination over (started_at, id): the existing (vehicle_id, started_at DESC)
-- index cannot order the id tie-break, so the cursor scan would sort.
CREATE INDEX IF NOT EXISTS idx_drives_vehicle_started_id
    ON drives (vehicle_id, started_at DESC, id DESC);

-- The daily cohort pass reads every snapshot of one recorded_date.
CREATE INDEX IF NOT EXISTS idx_battery_health_recorded_date
    ON battery_health_snapshots (recorded_date);

-- Cohort size is stored next to the percentile so the API can answer "how many
-- peers" without re-deriving the cohort (and re-exposing small cohorts).
ALTER TABLE battery_health_snapshots
    ADD COLUMN IF NOT EXISTS peer_cohort_size INTEGER;

-- Secondary indicator from IdealBatteryRange / BatteryLevel (docs/04 §2.2).
ALTER TABLE battery_health_snapshots
    ADD COLUMN IF NOT EXISTS range_based_full_range_km NUMERIC(7,2);
