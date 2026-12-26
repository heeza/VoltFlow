-- Sample account for running the app against a local server. Never run it on a real database.
-- Sign in with --dart-define=DEV_REFRESH_TOKEN=voltflow-dev-refresh-token-0000000000000000 (debug and profile builds only).
-- Running it again resets the account and makes that token valid again.
BEGIN;
DELETE FROM tesla_accounts WHERE user_id = '00000000-0000-4000-8000-000000000001';
DELETE FROM users WHERE id = '00000000-0000-4000-8000-000000000001';
INSERT INTO users (id, email, nickname, auth_provider, location_consent, location_consent_at) VALUES ('00000000-0000-4000-8000-000000000001', 'dev@example.invalid', '개발', 'dev', 'AGREED', NOW());
INSERT INTO subscriptions (user_id, plan_code, status, expires_at) VALUES ('00000000-0000-4000-8000-000000000001', 'pro', 'active', NOW() + INTERVAL '1 year');
INSERT INTO user_refresh_families (id, user_id) VALUES ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-000000000001');
INSERT INTO user_refresh_tokens (token_hash, family_id, expires_at)
VALUES ('04b3d44f48254809f3783f50ce6f40dce0617aadd315e0fe634f6c91e18d8e9a', '00000000-0000-4000-8000-0000000000f1', NOW() + INTERVAL '30 days');

INSERT INTO tesla_accounts (id, user_id, tesla_user_sub, access_token_enc, refresh_token_enc, token_expires_at)
VALUES ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001', 'dev-sub', '\x00', '\x00', NOW() + INTERVAL '8 hours');
INSERT INTO vehicles (id, tesla_account_id, vin, tesla_vehicle_id, display_name, model_code, battery_capacity_kwh, virtual_key_paired, telemetry_enabled, current_state, last_seen_at)
VALUES ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 'DEVSAMPLE00000001', 1, '모델 Y', 'modely', 60, TRUE, TRUE, 'ONLINE_IDLE', NOW());

INSERT INTO user_saved_locations (id, user_id, name, location_type, location, custom_price_krw) VALUES
 ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-000000000001', '우리 아파트', 'HOME', ST_SetSRID(ST_MakePoint(127.0600, 37.3000), 4326), 189),
 ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-000000000001', '판교 회사', 'WORK', ST_SetSRID(ST_MakePoint(127.1080, 37.4020), 4326), NULL);

INSERT INTO telemetry_samples (ts, vehicle_id, battery_level, est_range_km, odometer_km, charge_state, gear, locked, sentry_mode, inside_temp_c, outside_temp_c, location)
VALUES (NOW(), '00000000-0000-4000-8000-0000000000c1', 72, 312, 24810, 'Disconnected', 'P', TRUE, TRUE, 21, 3, ST_SetSRID(ST_MakePoint(127.0600, 37.3000), 4326));

-- Recent charges. Early in a month some of them fall in the month before.
INSERT INTO charges (vehicle_id, started_at, ended_at, charge_type, energy_added_kwh, energy_billed_kwh, unit_price_krw, total_cost_krw, gas_savings_krw, matched_location_id, matched_provider_id, cost_breakdown, status)
SELECT '00000000-0000-4000-8000-0000000000c1', s, s + c.long, c.type, c.kwh, c.kwh / .9, c.price, round(c.kwh / .9 * c.price), round(c.kwh * 840 - c.kwh / .9 * c.price), c.place, p.id, c.breakdown, 'COMPLETED'
FROM (VALUES
  (INTERVAL '23 hours 10 minutes', INTERVAL '7 hours 10 minutes', 'AC_SLOW', 38.4, 189, '00000000-0000-4000-8000-0000000000b1'::uuid, 'POWERCUBE', '{}'::jsonb),
  (INTERVAL '-1 day 19 hours 20 minutes', INTERVAL '25 minutes', 'SUPERCHARGER', 32.5, 339, NULL, 'SUPERCHARGER', '{}'),
  (INTERVAL '-3 days 14 hours', INTERVAL '32 minutes', 'DC_FAST', 28.0, 348.4, NULL, 'MOE', '{"needsReview": true}'),
  (INTERVAL '-6 days 22 hours 30 minutes', INTERVAL '6 hours 40 minutes', 'AC_SLOW', 36.0, 189, '00000000-0000-4000-8000-0000000000b1', 'POWERCUBE', '{}')
) AS c(at, long, type, kwh, price, place, code, breakdown)
JOIN kr_charging_providers p ON p.code = c.code
CROSS JOIN LATERAL (SELECT (date_trunc('day', NOW() AT TIME ZONE 'Asia/Seoul') - INTERVAL '2 days' + c.at) AT TIME ZONE 'Asia/Seoul' AS s) t;

-- Commutes, with a route for each.
WITH d AS (
  INSERT INTO drives (vehicle_id, started_at, ended_at, distance_km, start_soc, end_soc, avg_outside_temp_c, start_location, end_location, status)
  SELECT '00000000-0000-4000-8000-0000000000c1', s, s + INTERVAL '31 minutes', km, 80, 80 - used, temp,
         ST_SetSRID(ST_MakePoint(CASE WHEN back THEN 127.1080 ELSE 127.0600 END, CASE WHEN back THEN 37.4020 ELSE 37.3000 END), 4326),
         ST_SetSRID(ST_MakePoint(CASE WHEN back THEN 127.0600 ELSE 127.1080 END, CASE WHEN back THEN 37.3000 ELSE 37.4020 END), 4326), 'COMPLETED'
  FROM (VALUES (1, INTERVAL '18 hours 40 minutes', 25.2, 6, 6.0, TRUE), (1, INTERVAL '8 hours 9 minutes', 24.6, 7, 1.0, FALSE),
               (2, INTERVAL '19 hours 5 minutes', 25.0, 6, 5.0, TRUE), (2, INTERVAL '8 hours 12 minutes', 24.6, 7, 2.0, FALSE)) AS v(ago, at, km, used, temp, back)
  CROSS JOIN LATERAL (SELECT (date_trunc('day', NOW() AT TIME ZONE 'Asia/Seoul') - make_interval(days => ago) + at) AT TIME ZONE 'Asia/Seoul' AS s) t
  RETURNING started_at, vehicle_id, ST_X(start_location::geometry) AS x0, ST_Y(start_location::geometry) AS y0, ST_X(end_location::geometry) AS x1, ST_Y(end_location::geometry) AS y1
)
INSERT INTO telemetry_samples (ts, vehicle_id, gear, location)
SELECT d.started_at + make_interval(secs => i * 30), d.vehicle_id, 'D',
       ST_SetSRID(ST_MakePoint(d.x0 + (d.x1 - d.x0) * f + .016 * sin(f * 9.4), d.y0 + (d.y1 - d.y0) * f + .008 * sin(f * 12.6)), 4326)
FROM d CROSS JOIN generate_series(0, 62) AS i CROSS JOIN LATERAL (SELECT i / 62.0 AS f) t;

INSERT INTO battery_health_snapshots (vehicle_id, recorded_date, odometer_km, estimated_capacity_kwh, soh_percent, peer_percentile)
SELECT '00000000-0000-4000-8000-0000000000c1', CURRENT_DATE - (11 - i) * 30, 2000 + i * 2073, 60 * soh / 100, soh, 86
FROM generate_series(0, 11) AS i CROSS JOIN LATERAL (SELECT round((99.6 - 3.2 * (i / 11.0) ^ .7)::numeric, 1) AS soh) t;

INSERT INTO alert_events (vehicle_id, alert_type, severity, title, body, is_read, created_at) VALUES
 ('00000000-0000-4000-8000-0000000000c1', 'PHANTOM_DRAIN', 'WARNING', '주차 중에 배터리가 빨리 줄었습니다', '주차 중 4시간 동안 배터리가 3% 줄었습니다(시간당 0.8%). 감시 모드가 켜져 있습니다.', FALSE, NOW() - INTERVAL '3 hours'),
 ('00000000-0000-4000-8000-0000000000c1', 'UNPLUGGED_REMINDER', 'WARNING', '충전기가 꽂혀 있지 않습니다', '우리 아파트에 주차 중이고 배터리가 46%입니다. 충전기를 꽂아 주세요.', TRUE, NOW() - INTERVAL '26 hours');

INSERT INTO automation_rules (vehicle_id, name, trigger_type, trigger_config, conditions, actions) VALUES
 ('00000000-0000-4000-8000-0000000000c1', '충전기가 빠져 있으면 알림', 'SCHEDULE', '{"cron": "0 21 * * *"}', '[]', '[{"type": "PUSH_NOTIFY", "message": "충전기가 꽂혀 있지 않습니다."}]'),
 ('00000000-0000-4000-8000-0000000000c1', '추운 평일 아침에 히터 켜기', 'SCHEDULE', '{"cron": "50 7 * * 1-5"}', '[]', '[{"type": "TESLA_COMMAND", "command": "climate_on", "params": {}}]');
COMMIT;
