BEGIN;

CREATE TABLE IF NOT EXISTS vehicle_alert_dictionary (
    alert_name TEXT PRIMARY KEY,
    severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'WARNING', 'INFO')),
    title_ko TEXT NOT NULL,
    guide_ko TEXT NOT NULL
);

-- Best-effort placeholders: code names come from Tesla Model Y / Model 3 Owner's Manual,
-- Troubleshooting Alerts. Local severity and Korean summaries require editorial validation.
-- https://www.tesla.com/ownersmanual/2020_2024_modely/en_qa/GUID-9A3F0F72-71F4-433D-B68B-0A472A9359DF.html
INSERT INTO vehicle_alert_dictionary (alert_name, severity, title_ko, guide_ko) VALUES
('APP_w009','WARNING','자동 긴급 제동 사용 불가','주변 상황을 확인하며 직접 제동하세요.'),
('APP_w048','INFO','운전자 보조 기능 일시 제한','직접 운전하고 차량 화면에서 기능 복구 여부를 확인하세요.'),
('APP_w207','INFO','오토스티어 일시 제한','직접 조향하고 차량 화면을 확인하세요.'),
('APP_w218','WARNING','오토스티어 제한 속도 초과','즉시 직접 조향하세요.'),
('APP_w222','INFO','전방 카메라 시야 제한','직접 운전하고 안전하게 주차한 후 카메라 시야를 확인하세요.'),
('APP_w224','INFO','카메라 보정 중','보정이 끝날 때까지 직접 운전하세요.'),
('APP_w304','WARNING','카메라 시야 확보 필요','안전한 곳에 주차한 뒤 카메라를 가리는 물체를 확인하세요.'),
('BMS_a027','WARNING','출력 제한 및 재시동 불가 가능성','차량 화면의 경고를 확인하고 서비스를 예약하세요.'),
('BMS_a035','CRITICAL','재시동 불가 가능성','차량 화면의 안내를 따르고 서비스에 연락하세요.'),
('BMS_a059','CRITICAL','재시동 불가 가능성','차량 화면의 안내를 따르고 서비스에 연락하세요.'),
('BMS_a066','WARNING','충전 한도 및 주행 가능 거리 감소 가능성','차량의 충전 안내를 확인하고 서비스를 예약하세요.'),
('BMS_a067','WARNING','고전압 배터리 성능 제한','가까운 시일 내에 서비스를 예약하세요.'),
('BMS_a068','WARNING','고전압 배터리 점검 필요','가속 및 충전이 제한될 수 있습니다. 서비스를 예약하세요.'),
('BMS_a069','WARNING','배터리 잔량 부족','차량 화면을 확인하고 충전하세요.'),
('BMS_a074','WARNING','배터리 최대 충전량 감소','서비스를 예약하고 차량의 충전 안내를 확인하세요.'),
('BMS_a079','WARNING','낮아진 최대 충전량 도달','차량의 충전 한도를 확인하고 서비스를 예약하세요.'),
('BMS_a123','WARNING','충전 불가','서비스를 예약하세요.'),
('CC_a001','WARNING','충전 설비 접지 점검 필요','다른 충전기를 사용하고 설비 점검을 요청하세요.'),
('CC_a011','WARNING','월 커넥터 과열','충전을 중단하고 장비가 식은 후 화면의 안내를 따르세요.'),
('VCFRONT_a192','WARNING','전력 절약을 위한 일부 기능 제한','차량 화면에서 전원 계통의 다른 경고를 확인하세요.')
ON CONFLICT (alert_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS user_devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('ios','android')),
    push_token TEXT NOT NULL UNIQUE,
    app_version TEXT,
    registration UUID NOT NULL DEFAULT uuid_generate_v4()
);
CREATE INDEX IF NOT EXISTS idx_user_devices_owner ON user_devices(user_id);

CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    types JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(types) = 'object'),
    quiet_hours JSONB
);
ALTER TABLE alert_events ADD COLUMN IF NOT EXISTS pushed_at TIMESTAMPTZ;
ALTER TABLE alert_events ADD COLUMN IF NOT EXISTS push_status TEXT NOT NULL DEFAULT 'pending';
CREATE INDEX IF NOT EXISTS idx_alert_events_inbox ON alert_events(vehicle_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_alert_events_pending ON alert_events(created_at, id) WHERE push_status = 'pending';
COMMIT;
