-- VoltFlow Korean public data sync: 환경부 charging stations and 오피넷 fuel prices.
-- Safe to re-run. docker-entrypoint-initdb.d applies this only on a fresh data volume.
-- Existing volumes: docker exec -i voltflow-postgres psql -U voltflow -d voltflow < infra/db/init/07-public-data.sql

-- One row per attempt of a daily sync job. Stations themselves land in kr_charging_stations (01-schema.sql).
CREATE TABLE IF NOT EXISTS public_data_sync_runs (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job         TEXT NOT NULL,                 -- 'STATION_SYNC', 'FUEL_PRICE_SYNC'
    status      TEXT NOT NULL,                 -- 'RUNNING', 'SUCCEEDED', 'FAILED'
    started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    counts      JSONB,                         -- per-job counters, e.g. {"fetched":41230,"upserted":41100,"skipped":12,"failedBatches":0}
    error       TEXT                           -- redacted; never holds an API key
);
CREATE INDEX IF NOT EXISTS idx_public_data_sync_runs_job_started
    ON public_data_sync_runs (job, started_at DESC);

-- 오피넷 전국 평균 유가: one row per product and trading day (docs/04 §2.1 step 4).
CREATE TABLE IF NOT EXISTS fuel_prices (
    product_code        TEXT NOT NULL,         -- 오피넷: 'B027' 휘발유, 'B034' 고급휘발유, 'D047' 자동차용경유, 'C004' 실내등유, 'K015' LPG
    trade_date          DATE NOT NULL,
    price_krw_per_liter NUMERIC(8,2) NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (product_code, trade_date)
);
