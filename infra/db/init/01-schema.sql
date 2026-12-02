-- VoltFlow Initial Schema (PostgreSQL 16 + TimescaleDB + PostGIS)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Users & Subscriptions
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email           TEXT UNIQUE NOT NULL,
    nickname        TEXT,
    auth_provider   TEXT NOT NULL,
    fcm_tokens      JSONB DEFAULT '[]',
    timezone        TEXT DEFAULT 'Asia/Seoul',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_code       TEXT NOT NULL DEFAULT 'free',
    status          TEXT NOT NULL DEFAULT 'active',
    store_provider  TEXT,
    expires_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tesla Accounts & Vehicles
CREATE TABLE IF NOT EXISTS tesla_accounts (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tesla_user_sub      TEXT NOT NULL,
    region              TEXT NOT NULL DEFAULT 'na',
    access_token_enc    BYTEA NOT NULL,
    refresh_token_enc   BYTEA NOT NULL,
    token_expires_at    TIMESTAMPTZ NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicles (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tesla_account_id        UUID NOT NULL REFERENCES tesla_accounts(id) ON DELETE CASCADE,
    vin                     TEXT UNIQUE NOT NULL,
    tesla_vehicle_id        BIGINT NOT NULL,
    display_name            TEXT,
    model_code              TEXT,
    trim_badging            TEXT,
    model_year              SMALLINT,
    battery_capacity_kwh    NUMERIC(5,2),
    virtual_key_paired      BOOLEAN NOT NULL DEFAULT FALSE,
    telemetry_enabled       BOOLEAN NOT NULL DEFAULT FALSE,
    supports_ble            BOOLEAN NOT NULL DEFAULT TRUE,
    ble_local_name          TEXT,
    current_state           TEXT NOT NULL DEFAULT 'ASLEEP',
    last_seen_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Telemetry Hypertable
CREATE TABLE IF NOT EXISTS telemetry_samples (
    ts                      TIMESTAMPTZ NOT NULL,
    vehicle_id              UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    battery_level           SMALLINT,
    usable_battery_level    SMALLINT,
    est_range_km            NUMERIC(6,2),
    ideal_range_km          NUMERIC(6,2),
    odometer_km             NUMERIC(10,2),
    speed_kph               NUMERIC(5,1),
    gear                    TEXT,
    charge_state            TEXT,
    charger_power_kw        NUMERIC(6,2),
    charge_energy_added_kwh NUMERIC(7,3),
    inside_temp_c           NUMERIC(4,1),
    outside_temp_c          NUMERIC(4,1),
    sentry_mode             BOOLEAN,
    locked                  BOOLEAN,
    service_mode            BOOLEAN,
    location                GEOGRAPHY(POINT, 4326),
    raw_extra               JSONB
);

SELECT create_hypertable('telemetry_samples', 'ts', chunk_time_interval => INTERVAL '7 days', if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_telemetry_vehicle_ts ON telemetry_samples (vehicle_id, ts DESC);

-- 4. Korean Charging Infrastructure DB
CREATE TABLE IF NOT EXISTS kr_charging_providers (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code        TEXT UNIQUE NOT NULL,
    name_ko     TEXT NOT NULL,
    logo_url    TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kr_charging_tariffs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id     UUID NOT NULL REFERENCES kr_charging_providers(id) ON DELETE CASCADE,
    charger_type    TEXT NOT NULL,
    membership_type TEXT NOT NULL DEFAULT 'MEMBER',
    season          TEXT NOT NULL DEFAULT 'ALL',
    tou_band        TEXT NOT NULL DEFAULT 'FLAT',
    start_hour      SMALLINT NOT NULL DEFAULT 0,
    end_hour        SMALLINT NOT NULL DEFAULT 24,
    price_per_kwh   NUMERIC(8,2) NOT NULL,
    effective_from  DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS kr_charging_stations (
    id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id      UUID NOT NULL REFERENCES kr_charging_providers(id),
    external_stat_id TEXT UNIQUE,
    name             TEXT NOT NULL,
    address          TEXT,
    charger_type     TEXT NOT NULL,
    location         GEOGRAPHY(POINT, 4326) NOT NULL,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kr_stations_geo ON kr_charging_stations USING GIST (location);

CREATE TABLE IF NOT EXISTS user_saved_locations (
    id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name             TEXT NOT NULL,
    location_type    TEXT NOT NULL,
    location         GEOGRAPHY(POINT, 4326) NOT NULL,
    radius_meters    INTEGER NOT NULL DEFAULT 150,
    provider_id      UUID REFERENCES kr_charging_providers(id),
    custom_price_krw NUMERIC(8,2),
    use_tou_tariff   BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_user_locations_geo ON user_saved_locations USING GIST (location);

-- 5. Drives, Charges, Battery SOH
CREATE TABLE IF NOT EXISTS drives (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id              UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    started_at              TIMESTAMPTZ NOT NULL,
    ended_at                TIMESTAMPTZ,
    start_odometer_km       NUMERIC(10,2),
    end_odometer_km         NUMERIC(10,2),
    distance_km             NUMERIC(8,2),
    start_soc               SMALLINT,
    end_soc                 SMALLINT,
    energy_used_kwh         NUMERIC(7,3),
    efficiency_wh_per_km    NUMERIC(6,1),
    avg_outside_temp_c      NUMERIC(4,1),
    start_location          GEOGRAPHY(POINT, 4326),
    end_location            GEOGRAPHY(POINT, 4326),
    start_address           TEXT,
    end_address             TEXT,
    route_polyline          TEXT,
    status                  TEXT NOT NULL DEFAULT 'IN_PROGRESS'
);
CREATE INDEX IF NOT EXISTS idx_drives_vehicle_started ON drives (vehicle_id, started_at DESC);

CREATE TABLE IF NOT EXISTS charges (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id              UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    started_at              TIMESTAMPTZ NOT NULL,
    ended_at                TIMESTAMPTZ,
    charge_type             TEXT,
    start_soc               SMALLINT,
    end_soc                 SMALLINT,
    energy_added_kwh        NUMERIC(7,3),
    energy_billed_kwh       NUMERIC(7,3),
    max_power_kw            NUMERIC(6,2),
    location                GEOGRAPHY(POINT, 4326),
    matched_location_id     UUID REFERENCES user_saved_locations(id),
    matched_provider_id     UUID REFERENCES kr_charging_providers(id),
    unit_price_krw          NUMERIC(8,2),
    total_cost_krw          INTEGER,
    gas_savings_krw         INTEGER,
    cost_breakdown          JSONB,
    is_cost_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
    status                  TEXT NOT NULL DEFAULT 'IN_PROGRESS'
);
CREATE INDEX IF NOT EXISTS idx_charges_vehicle_started ON charges (vehicle_id, started_at DESC);

CREATE TABLE IF NOT EXISTS battery_health_snapshots (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id              UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    recorded_date           DATE NOT NULL,
    odometer_km             NUMERIC(10,2) NOT NULL,
    estimated_capacity_kwh  NUMERIC(6,2) NOT NULL,
    soh_percent             NUMERIC(5,2) NOT NULL,
    peer_percentile         NUMERIC(5,2),
    UNIQUE(vehicle_id, recorded_date)
);

-- 6. Automation, Alerts, Temporary Keys
CREATE TABLE IF NOT EXISTS automation_rules (
    id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id        UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    name              TEXT NOT NULL,
    is_enabled        BOOLEAN NOT NULL DEFAULT TRUE,
    trigger_type      TEXT NOT NULL,
    trigger_config    JSONB NOT NULL,
    conditions        JSONB NOT NULL,
    actions           JSONB NOT NULL,
    cooldown_mins     INTEGER NOT NULL DEFAULT 60,
    last_triggered_at TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alert_events (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    alert_type  TEXT NOT NULL,
    severity    TEXT NOT NULL,
    title       TEXT NOT NULL,
    body        TEXT NOT NULL,
    metadata    JSONB,
    is_read     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS temporary_keys (
    id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id    UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    created_by    UUID NOT NULL REFERENCES users(id),
    access_token  TEXT UNIQUE NOT NULL,
    label         TEXT,
    allowed_scopes TEXT[] NOT NULL,
    expires_at    TIMESTAMPTZ NOT NULL,
    revoked_at    TIMESTAMPTZ,
    usage_logs    JSONB DEFAULT '[]',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed: Major Korean Charging Providers
INSERT INTO kr_charging_providers (code, name_ko) VALUES
    ('SUPERCHARGER', '테슬라 슈퍼차저'),
    ('MOE', '환경부'),
    ('KEPCO', '한국전력(KEPCO)'),
    ('POWERCUBE', '파워큐브'),
    ('CHARGEEV', '차지비'),
    ('EVERON', '에버온')
ON CONFLICT (code) DO NOTHING;
