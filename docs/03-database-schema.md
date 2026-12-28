# 03. 데이터베이스 스키마 설계서 (PostgreSQL + TimescaleDB + PostGIS)

VoltFlow는 관계형 도메인 데이터, 대용량 시계열 텔레메트리 데이터(TimescaleDB), GPS 지오펜싱 및 충전소 반경 매칭(PostGIS)을 **단일 PostgreSQL 16 클러스터**에서 통합 관리하여 운영 복잡도와 서버 임대 비용을 최소화한다.

---

## 1. 핵심 ERD (Entity-Relationship Diagram)

```mermaid
erDiagram
    users ||--o{ tesla_accounts : "owns"
    users ||--o{ user_saved_locations : "defines"
    users ||--o{ subscriptions : "has"
    tesla_accounts ||--o{ vehicles : "links"
    vehicles ||--o{ telemetry_samples : "streams (Hypertable)"
    vehicles ||--o{ drives : "records"
    vehicles ||--o{ charges : "records"
    vehicles ||--o{ battery_health_snapshots : "tracks SOH"
    vehicles ||--o{ automation_rules : "has"
    vehicles ||--o{ alert_events : "triggers"
    vehicles ||--o{ temporary_keys : "issues"
    kr_charging_providers ||--o{ kr_charging_tariffs : "defines"
    kr_charging_providers ||--o{ kr_charging_stations : "operates"
    kr_charging_stations ||--o{ charges : "matches"
    user_saved_locations ||--o{ charges : "matches"
```

---

## 2. 핵심 테이블 DDL 설계

### 2.1 사용자, 구독 및 Tesla 계정
```sql
-- 확장 모듈 활성화
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email           TEXT UNIQUE NOT NULL,
    nickname        TEXT,
    auth_provider   TEXT NOT NULL,          -- 'apple', 'google', 'kakao'
    fcm_tokens      JSONB DEFAULT '[]',
    timezone        TEXT DEFAULT 'Asia/Seoul',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subscriptions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_code       TEXT NOT NULL,          -- 'free', 'pro_monthly', 'pro_yearly', 'founders_lifetime'
    status          TEXT NOT NULL,          -- 'active', 'trialing', 'expired', 'canceled'
    store_provider  TEXT,                   -- 'apple', 'google', 'revenuecat'
    expires_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tesla_accounts (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tesla_user_sub          TEXT NOT NULL,
    region                  TEXT NOT NULL DEFAULT 'na', -- Fleet API 리전 라우팅
    access_token_enc        BYTEA NOT NULL,             -- AES-256-GCM 암호화
    refresh_token_enc       BYTEA NOT NULL,             -- AES-256-GCM 암호화
    token_expires_at        TIMESTAMPTZ NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE vehicles (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tesla_account_id        UUID NOT NULL REFERENCES tesla_accounts(id) ON DELETE CASCADE,
    vin                     TEXT UNIQUE NOT NULL,
    tesla_vehicle_id        BIGINT NOT NULL,
    display_name            TEXT,
    model_code              TEXT,           -- 'model3', 'modely', 'models', 'modelx', 'cybertruck'
    trim_badging            TEXT,           -- 'rwd', 'lr', 'perf'
    model_year              SMALLINT,
    battery_capacity_kwh    NUMERIC(5,2),   -- 출고 기준 사용 가능 배터리 용량 (SOH 산출 기준)
    virtual_key_paired      BOOLEAN NOT NULL DEFAULT FALSE,
    telemetry_enabled       BOOLEAN NOT NULL DEFAULT FALSE,
    supports_ble            BOOLEAN NOT NULL DEFAULT TRUE,
    ble_local_name          TEXT,           -- S<SHA1(VIN)[0:16]>C
    current_state           TEXT NOT NULL DEFAULT 'ASLEEP', -- ASLEEP, ONLINE_IDLE, DRIVING, CHARGING, SERVICE_MODE
    last_seen_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 2.2 시계열 텔레메트리 (TimescaleDB Hypertable)
```sql
CREATE TABLE telemetry_samples (
    ts                      TIMESTAMPTZ NOT NULL,
    vehicle_id              UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    battery_level           SMALLINT,           -- % (0-100)
    usable_battery_level    SMALLINT,
    est_range_km            NUMERIC(6,2),
    ideal_range_km          NUMERIC(6,2),
    odometer_km             NUMERIC(10,2),
    speed_kph               NUMERIC(5,1),
    gear                    TEXT,               -- 'P', 'D', 'R', 'N'
    charge_state            TEXT,               -- 'Disconnected', 'Charging', 'Complete', 'Stopped'
    charger_power_kw        NUMERIC(6,2),
    charge_energy_added_kwh NUMERIC(7,3),
    inside_temp_c           NUMERIC(4,1),
    outside_temp_c          NUMERIC(4,1),
    sentry_mode             BOOLEAN,
    locked                  BOOLEAN,
    service_mode            BOOLEAN,
    location                GEOGRAPHY(POINT, 4326),
    raw_extra               JSONB               -- TPMS, 좌석 열선, 기타 확장 필드
);

-- TimescaleDB 하이퍼테이블 변환 (7일 단위 청크)
SELECT create_hypertable('telemetry_samples', 'ts', chunk_time_interval => INTERVAL '7 days');

CREATE INDEX idx_telemetry_vehicle_ts ON telemetry_samples (vehicle_id, ts DESC);

-- 스토리지 절감: 14일 경과 데이터 자동 컬럼 압축 (압축률 ~90%)
ALTER TABLE telemetry_samples SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'vehicle_id',
    timescaledb.compress_orderby = 'ts DESC'
);
SELECT add_compression_policy('telemetry_samples', INTERVAL '14 days');

-- 원시 시계열 보관 정책: 180일 후 삭제 (요약된 drives/charges/SOH는 영구 보관)
SELECT add_retention_policy('telemetry_samples', INTERVAL '180 days');
```

### 2.3 주행 로그, 충전 세션 및 배터리 열화(SOH)
```sql
CREATE TABLE drives (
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
    efficiency_wh_per_km    NUMERIC(6,1),       -- 현실 전비 (Wh/km)
    avg_outside_temp_c      NUMERIC(4,1),
    start_location          GEOGRAPHY(POINT, 4326),
    end_location            GEOGRAPHY(POINT, 4326),
    start_address           TEXT,
    end_address             TEXT,
    route_polyline          TEXT,               -- 압축된 Google Polyline 경로
    status                  TEXT NOT NULL DEFAULT 'IN_PROGRESS' -- IN_PROGRESS, COMPLETED
);
CREATE INDEX idx_drives_vehicle_started ON drives (vehicle_id, started_at DESC);

CREATE TABLE charges (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id              UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    started_at              TIMESTAMPTZ NOT NULL,
    ended_at                TIMESTAMPTZ,
    charge_type             TEXT,               -- 'AC_SLOW', 'DC_FAST', 'SUPERCHARGER'
    start_soc               SMALLINT,
    end_soc                 SMALLINT,
    energy_added_kwh        NUMERIC(7,3),       -- 차량 배터리 유입량
    energy_billed_kwh       NUMERIC(7,3),       -- 충전 효율 보정 결제 추정량 (AC ~90%, DC ~95%)
    max_power_kw            NUMERIC(6,2),
    location                GEOGRAPHY(POINT, 4326),
    matched_location_id     UUID,               -- user_saved_locations.id
    matched_provider_id     UUID,               -- kr_charging_providers.id
    unit_price_krw          NUMERIC(8,2),       -- 적용 평균 단가 (원/kWh)
    total_cost_krw          INTEGER,            -- 정산 금액 (원)
    gas_savings_krw         INTEGER,            -- 동급 내연기관 대비 유류비 절감액
    cost_breakdown          JSONB,              -- 시간대별(경부하/중간/최대부하) 상세 정산 내역
    is_cost_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
    status                  TEXT NOT NULL DEFAULT 'IN_PROGRESS'
);
CREATE INDEX idx_charges_vehicle_started ON charges (vehicle_id, started_at DESC);

CREATE TABLE battery_health_snapshots (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id              UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    recorded_date           DATE NOT NULL,
    odometer_km             NUMERIC(10,2) NOT NULL,
    estimated_capacity_kwh  NUMERIC(6,2) NOT NULL,
    soh_percent             NUMERIC(5,2) NOT NULL, -- 출고 대비 잔존 수명 (%)
    peer_percentile         NUMERIC(5,2),          -- 동일 차종·연식·주행거리군 내 백분위
    UNIQUE(vehicle_id, recorded_date)
);
```

### 2.4 한국형 충전 사업자 DB 및 사용자 저장 위치
```sql
CREATE TABLE kr_charging_providers (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code            TEXT UNIQUE NOT NULL,   -- 'MOE'(환경부), 'KEPCO'(한전), 'POWERCUBE', 'CHARGEEV', 'EVERON', 'SUPERCHARGER'
    name_ko         TEXT NOT NULL,
    logo_url        TEXT,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE kr_charging_tariffs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id     UUID NOT NULL REFERENCES kr_charging_providers(id) ON DELETE CASCADE,
    charger_type    TEXT NOT NULL,          -- 'AC_SLOW', 'DC_FAST', 'SUPERCHARGER'
    membership_type TEXT NOT NULL DEFAULT 'MEMBER', -- 'MEMBER', 'ROAMING', 'NON_MEMBER'
    season          TEXT NOT NULL DEFAULT 'ALL',    -- 'SUMMER'(6~8), 'WINTER'(11~2), 'SPRING_FALL'(3~5,9~10), 'ALL'
    tou_band        TEXT NOT NULL DEFAULT 'FLAT',   -- 'OFF_PEAK'(경부하), 'MID_PEAK'(중간부하), 'ON_PEAK'(최대부하), 'FLAT'
    start_hour      SMALLINT NOT NULL DEFAULT 0,    -- 0~23
    end_hour        SMALLINT NOT NULL DEFAULT 24,   -- 1~24
    price_per_kwh   NUMERIC(8,2) NOT NULL,          -- 원/kWh
    effective_from  DATE NOT NULL
);

CREATE TABLE kr_charging_stations (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id     UUID NOT NULL REFERENCES kr_charging_providers(id),
    external_stat_id TEXT UNIQUE,           -- 공공데이터포털 환경부 충전소 ID
    name            TEXT NOT NULL,
    address         TEXT,
    charger_type    TEXT NOT NULL,
    location        GEOGRAPHY(POINT, 4326) NOT NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_kr_stations_geo ON kr_charging_stations USING GIST (location);

CREATE TABLE user_saved_locations (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,      -- '집 (우리 아파트)', '회사'
    location_type       TEXT NOT NULL,      -- 'HOME', 'WORK', 'CUSTOM'
    location            GEOGRAPHY(POINT, 4326) NOT NULL,
    radius_meters       INTEGER NOT NULL DEFAULT 150,
    provider_id         UUID REFERENCES kr_charging_providers(id),
    custom_price_krw    NUMERIC(8,2),       -- 아파트 고정 단가 직접 입력 시
    use_tou_tariff      BOOLEAN NOT NULL DEFAULT TRUE,
    charging_limit_applies BOOLEAN NOT NULL DEFAULT TRUE -- FALSE: 충전 구역 과태료 대상이 아닌 곳
);
CREATE INDEX idx_user_locations_geo ON user_saved_locations USING GIST (location);
```

### 2.5 자동화 룰, 이상 징후 알림 및 임시 스마트키
```sql
CREATE TABLE automation_rules (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id      UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    is_enabled      BOOLEAN NOT NULL DEFAULT TRUE,
    trigger_type    TEXT NOT NULL,          -- 'SCHEDULE', 'GEOFENCE_ENTER', 'GEOFENCE_EXIT', 'VEHICLE_EVENT'
    trigger_config  JSONB NOT NULL,         -- 예: {"cron": "0 21 * * *", "location_id": "..."}
    conditions      JSONB NOT NULL,         -- 예: [{"field": "soc", "op": "<=", "value": 50}, {"field": "charge_state", "op": "==", "value": "Disconnected"}]
    actions         JSONB NOT NULL,         -- 예: [{"type": "PUSH_NOTIFY", "message": "..."}, {"type": "SET_CHARGE_LIMIT", "value": 80}]
    cooldown_mins   INTEGER NOT NULL DEFAULT 60,
    last_triggered_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE alert_events (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id      UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    alert_type      TEXT NOT NULL,          -- 'UNPLUGGED_REMINDER', 'PHANTOM_DRAIN', 'SERVICE_MODE_MOVE', 'CHARGING_BAY_LIMIT', 'WARRANTY_GUARD', 'INSURANCE_GUARD', 'VEHICLE_ALERT_CODE'
    severity        TEXT NOT NULL,          -- 'INFO', 'WARNING', 'CRITICAL'
    title           TEXT NOT NULL,
    body            TEXT NOT NULL,
    metadata        JSONB,                  -- 고장코드 원문/해석, 드레인 손실 %, 이동 거리 등
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE temporary_keys (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id      UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    created_by      UUID NOT NULL REFERENCES users(id),
    access_token    TEXT UNIQUE NOT NULL,   -- 고엔트로피 랜덤 토큰 (URL 공유용)
    label           TEXT,                   -- '대리운전 기사님', '강남 발렛'
    allowed_scopes  TEXT[] NOT NULL,        -- ARRAY['unlock', 'lock', 'trunk', 'frunk']
    expires_at      TIMESTAMPTZ NOT NULL,
    revoked_at      TIMESTAMPTZ,
    usage_logs      JSONB DEFAULT '[]',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

`alert_events`는 Tesla `alerts` 레코드도 받는다. `alert_type = 'VEHICLE_ALERT_CODE'`이고 `metadata`에 `source`/`alert_name`/`audiences`/`started_at`/`ended_at`/`dedupe_key`가 들어간다. `alerts` 레코드는 최근 알림 모음이라 같은 알림이 반복 전송되므로 `infra/db/init/02-tesla-live.sql`의 `uq_alert_events_dedupe`(`vehicle_id`, `metadata->>'dedupe_key'`)로 한 행만 유지하고, `ended_at`이 채워지면 그 행을 갱신한다. 행에는 차가 보낸 코드를 그대로 두고, 알림함과 푸시가 읽을 때 `vehicle_alert_dictionary`(`infra/db/init/15-alert-words.sql`)의 쉬운 제목·설명·심각도로 바꾼다. 코드 전체 이름, 짧은 코드(`UI_a002`), 차의 부분(`UI`) 순서로 찾는다. 저장된 글은 모두 한국어이고, 다른 언어는 읽을 때 `apps/backend/src/modules/alerts/words/`에서 한국어 문장으로 찾아 바꾼다. 문장을 고치면 9개 언어 파일도 함께 고쳐야 하며, 빠지면 `alert-language.spec.ts`가 실패한다. 푸시는 `user_devices.language`(`infra/db/init/16-languages.sql`, 없으면 한국어)를 따른다.

### 2.6 보증 지킴이
`vehicles.delivered_on`(차 받은 날)에서 모든 기한이 시작된다. 고장 하나가 한 행이고, 수리는 순서가 있는 짧은 목록이라 `repairs`에 함께 둔다. 단계와 횟수는 저장하지 않고 읽을 때 `apps/backend/src/modules/warranty/warranty.ts`가 계산한다. 어떤 경고 코드가 고장인지는 `vehicle_alert_dictionary.car_fault`가 정한다.

```sql
CREATE TABLE vehicle_faults (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    alert_code  TEXT,
    serious     BOOLEAN NOT NULL DEFAULT FALSE,
    started_on  DATE NOT NULL,
    notified_on DATE,
    closed      BOOLEAN NOT NULL DEFAULT FALSE,
    repairs     JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(repairs) = 'array'),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 2.7 보험료 지킴이
차 한 대에 보험 하나다. 단계와 남은 거리는 저장하지 않고 읽을 때 `apps/backend/src/modules/insurance/insurance.ts`가 계산한다. 폰에 길 안내를 보낸 시각만 `insurance_guides`에 남기고, 그 시각이 든 주행의 거리를 더해 500 km까지의 추정치로 쓴다. **차의 목적지는 저장하지 않는다.** `vehicle_destination_wanted(차)`가 참일 때만(위치 동의 + 길 안내 켬) 차에 `DestinationLocation`, `DestinationName`을 달라고 한다.

```sql
CREATE TABLE insurance_plans (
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

CREATE TABLE insurance_guides (
    vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    sent_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (vehicle_id, sent_at)
);
```
