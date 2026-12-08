-- VoltFlow charging history API, KR provider tariffs and saved locations.
-- Safe to re-run. docker-entrypoint-initdb.d applies this only on a fresh data volume.
-- Existing volumes: psql "$DATABASE_URL" -f infra/db/init/06-charging-api.sql

-- 1. Indexes for the new read paths

-- GET /vehicles/:id/charges is keyset-paginated newest-first over finished sessions.
CREATE INDEX IF NOT EXISTS idx_charges_vehicle_ended
    ON charges (vehicle_id, ended_at DESC, id DESC)
    WHERE status = 'COMPLETED';

-- Tariff lookup by provider, and the "current tariff per band" query of
-- GET /kr-charging/providers.
CREATE INDEX IF NOT EXISTS idx_kr_tariffs_lookup
    ON kr_charging_tariffs (provider_id, charger_type, membership_type, effective_from DESC);

-- One row per (provider, charger type, membership, season, band, hours, effective date),
-- so the seed below is an idempotent upsert instead of a daily duplicate.
CREATE UNIQUE INDEX IF NOT EXISTS uq_kr_tariffs_band
    ON kr_charging_tariffs (provider_id, charger_type, membership_type, season, tou_band, start_hour, end_hour, effective_from);

-- Saved locations are always listed per user.
CREATE INDEX IF NOT EXISTS idx_user_locations_user ON user_saved_locations (user_id);

-- At most one HOME per user. The API checks this first and answers 409; the index is the backstop.
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_locations_home
    ON user_saved_locations (user_id)
    WHERE location_type = 'HOME';

-- 2. Seed: Korean charging providers (upsert by code)

INSERT INTO kr_charging_providers (code, name_ko) VALUES
    ('POWERCUBE', '파워큐브'),
    ('KEPCO', '한국전력(KEPCO)'),
    ('MOE', '환경부'),
    ('CHARGEEV', '차지비'),
    ('EVERON', '에버온'),
    ('SUPERCHARGER', '테슬라 슈퍼차저')
ON CONFLICT (code) DO UPDATE SET name_ko = EXCLUDED.name_ko, updated_at = NOW();

-- 3. Seed: member FLAT tariffs, one row per provider and charger type.
--
-- !! PLACEHOLDER PRICES — NOT VERIFIED !!
-- These are plausible national averages carried over from the values that used to be
-- hard-coded in charging.controller.ts, plus a guess for the DC rows that were missing.
-- Every settlement that uses them is only as good as this table, so each price must be
-- replaced with the operator's published rate (and split into TOU bands where the
-- operator has them) before this ships. Re-running this file resets the prices below.

INSERT INTO kr_charging_tariffs
    (provider_id, charger_type, membership_type, season, tou_band, start_hour, end_hour, price_per_kwh, effective_from)
SELECT p.id, t.charger_type, 'MEMBER', 'ALL', 'FLAT', 0, 24, t.price_per_kwh, DATE '2025-01-01'
FROM kr_charging_providers p
JOIN (VALUES
    ('POWERCUBE', 'AC_SLOW', 189.00),
    ('POWERCUBE', 'DC_FAST', 320.00),
    ('KEPCO', 'AC_SLOW', 215.00),
    ('KEPCO', 'DC_FAST', 320.00),
    ('MOE', 'AC_SLOW', 240.00),
    ('MOE', 'DC_FAST', 347.20),
    ('CHARGEEV', 'AC_SLOW', 229.00),
    ('CHARGEEV', 'DC_FAST', 330.00),
    ('EVERON', 'AC_SLOW', 219.00),
    ('EVERON', 'DC_FAST', 320.00),
    ('SUPERCHARGER', 'SUPERCHARGER', 375.00)
) AS t(code, charger_type, price_per_kwh) ON t.code = p.code
ON CONFLICT (provider_id, charger_type, membership_type, season, tou_band, start_hour, end_hour, effective_from)
DO UPDATE SET price_per_kwh = EXCLUDED.price_per_kwh;
