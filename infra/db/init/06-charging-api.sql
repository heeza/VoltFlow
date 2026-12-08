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
-- so the seed below only fills missing rows.
CREATE UNIQUE INDEX IF NOT EXISTS uq_kr_tariffs_band
    ON kr_charging_tariffs (provider_id, charger_type, membership_type, season, tou_band, start_hour, end_hour, effective_from);

-- Saved locations are always listed per user.
CREATE INDEX IF NOT EXISTS idx_user_locations_user ON user_saved_locations (user_id);

-- At most one HOME per user. The API checks this first and answers 409; the index is the backstop.
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_locations_home
    ON user_saved_locations (user_id)
    WHERE location_type = 'HOME';

-- 2. Seed: Korean charging providers (insert missing codes)

INSERT INTO kr_charging_providers (code, name_ko) VALUES
    ('POWERCUBE', '파워큐브'),
    ('KEPCO', '한국전력(KEPCO)'),
    ('MOE', '환경부'),
    ('CHARGEEV', '차지비'),
    ('EVERON', '에버온'),
    ('SUPERCHARGER', '테슬라 슈퍼차저')
ON CONFLICT (code) DO NOTHING;

-- 3. Seed: member FLAT tariffs, one row per provider and charger type.
--
-- Prices are 회원가 (원/kWh, 부가세 포함), checked 2026-12-08. Main source: 무공해차 통합누리집
-- "사업자별 요금 매트릭스" (https://ev.or.kr/nportal/evcarInfo/initEvcarChargePriceV2.do),
-- which lists each operator's member price by power band with the date the operator last
-- updated it; that 갱신일 (a listing date, not a confirmed start date) is used as effective_from.
-- No 계절·시간대 (TOU) bands appear in the sources checked, so every row is FLAT. The operators'
-- own sites were not readable for KEPCO, 에버온 and 파워큐브, so their TOU status is unconfirmed.
--
-- Known limit: the matrix splits 급속 into 50~99 / 100~199 / 200kW+ bands, but a charge only
-- knows DC_FAST, so DC_FAST uses the 100~199kW band for every operator (what the old 347.20
-- stood for). AC_SLOW is the 완속 (30kW 미만) band.
--
-- Re-running never overwrites a stored price (ON CONFLICT DO NOTHING). Verified prices are new
-- rows with a later effective_from, so they win for charges on or after that date
-- (charging-sql.ts picks the newest effective_from <= charge date). The 2025-01-01 placeholder
-- rows an older run inserted stay in existing databases for earlier charges; only
-- POWERCUBE DC_FAST is still seeded at that date because no official price exists for it.

INSERT INTO kr_charging_tariffs
    (provider_id, charger_type, membership_type, season, tou_band, start_hour, end_hour, price_per_kwh, effective_from)
SELECT p.id, t.charger_type, 'MEMBER', 'ALL', 'FLAT', 0, 24, t.price_per_kwh, t.effective_from
FROM kr_charging_providers p
JOIN (VALUES
    -- ev.or.kr matrix (URL above), checked 2026-12-08, "파워큐브" 갱신일 2026-03-13:
    -- 완속 319, 중속 319, 급속 bands "-". Verified.
    ('POWERCUBE', 'AC_SLOW', 319.00, DATE '2026-03-13'),
    -- UNVERIFIED (checked 2026-12-08): ev.or.kr lists no 급속 price for 파워큐브 and
    -- https://www.powercube.co.kr publishes none.
    -- Kept the old placeholder; settles unflagged until an official price is found.
    ('POWERCUBE', 'DC_FAST', 320.00, DATE '2025-01-01'),
    -- ev.or.kr matrix (URL above), checked 2026-12-08, "한국전력공사" 갱신일 2026-09-10:
    -- 295 / 307.2 / 325.6 / 348.4 / 393.1. Verified.
    ('KEPCO', 'AC_SLOW', 295.00, DATE '2026-09-10'),
    ('KEPCO', 'DC_FAST', 348.40, DATE '2026-09-10'),
    -- ev.or.kr matrix (URL above), checked 2026-12-08, "기후에너지환경부" 갱신일 2026-07-31:
    -- 295 / 307.2 / 325.6 / 348.4 / 393.1. Verified.
    ('MOE', 'AC_SLOW', 295.00, DATE '2026-07-31'),
    ('MOE', 'DC_FAST', 348.40, DATE '2026-07-31'),
    -- GS차지비 https://www.gschargev.co.kr/pricing.html, checked 2026-12-08, "2026년 8월 1일 기준": 완속(30kW 미만) 295,
    -- 급속 100~200kW 345 (50~100kW 325, 200kW+ 345). Same figures in the ev.or.kr matrix. Verified.
    ('CHARGEEV', 'AC_SLOW', 295.00, DATE '2026-08-01'),
    ('CHARGEEV', 'DC_FAST', 345.00, DATE '2026-08-01'),
    -- ev.or.kr matrix (URL above), checked 2026-12-08, "에버온" 갱신일 2026-11-02: 296 in every band. Verified.
    ('EVERON', 'AC_SLOW', 296.00, DATE '2026-11-02'),
    ('EVERON', 'DC_FAST', 296.00, DATE '2026-11-02'),
    -- Tesla site page https://www.tesla.com/ko_KR/findus/location/supercharger/dongtansupercharger
    -- checked 2026-12-08: "Tesla 및 회원 요금 ₩339/kWh", 혼잡 수수료 최대 ₩500/min (not modelled).
    -- Tesla prices per site; verified for this site only, assumed national.
    ('SUPERCHARGER', 'SUPERCHARGER', 339.00, DATE '2026-12-08')
) AS t(code, charger_type, price_per_kwh, effective_from) ON t.code = p.code
ON CONFLICT (provider_id, charger_type, membership_type, season, tou_band, start_hour, end_hour, effective_from)
DO NOTHING;
