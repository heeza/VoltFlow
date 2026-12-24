import type { VehicleEvent } from './automation.types';

export const lockRuleOwnerSql = `SELECT pg_advisory_xact_lock(hashtextextended('automation-user:' || $1::uuid::text, 0))`;
export const lockRuleVehicleSql = `SELECT pg_advisory_xact_lock(hashtextextended('automation-vehicle:' || $1::uuid::text, 0))`;

export const ruleOwnerCapReachedSql = `
SELECT count(*) >= $2::integer AS reached
FROM automation_rules r
JOIN vehicles v ON v.id = r.vehicle_id
JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE a.user_id = $1
  -- A sold car's rules stay as disabled history (see RETIRE_FOREIGN_VEHICLE_SQL) and use no quota.
  AND v.vin NOT LIKE '%#retired:%'
`;

export const insertRuleSql = `
INSERT INTO automation_rules (
  vehicle_id, name, is_enabled, trigger_type, trigger_config, conditions, actions, cooldown_mins, created_at
)
SELECT $1, $2, $3, $4, $5, $6, $7, $8, clock_timestamp()
WHERE (SELECT count(*) FROM automation_rules WHERE vehicle_id = $1) < 20
RETURNING *
`;

export const updateRuleSql = `
WITH updated AS (
  UPDATE automation_rules
  SET name = $3, is_enabled = $4, trigger_type = $5, trigger_config = $6,
      conditions = $7, actions = $8, cooldown_mins = $9,
      last_evaluated_at = CASE
        WHEN (NOT is_enabled AND $4) OR trigger_type <> $5 OR trigger_config <> $6
        THEN clock_timestamp() ELSE last_evaluated_at END
  WHERE vehicle_id = $1 AND id = $2
  RETURNING *
), canceled AS (
  UPDATE automation_runs
  SET finished_at = clock_timestamp(), outcomes = (
    SELECT jsonb_agg(CASE outcome->>'status'
      WHEN 'pending' THEN '{"status":"canceled"}'::jsonb
      WHEN 'dispatching' THEN '{"status":"uncertain"}'::jsonb
      ELSE outcome END ORDER BY ordinality)
    FROM jsonb_array_elements(outcomes) WITH ORDINALITY AS entries(outcome, ordinality)
  )
  WHERE rule_id IN (SELECT id FROM updated) AND finished_at IS NULL
)
SELECT * FROM updated
`;

export const recordEvaluationSql = `
WITH run AS (
  INSERT INTO automation_runs (rule_id, fired_at, started_at, actions, outcomes)
  SELECT $1, $3, $2, $4, $5 WHERE $3::timestamptz IS NOT NULL
  ON CONFLICT (rule_id, fired_at) DO NOTHING
  RETURNING *
), advanced AS (
  UPDATE automation_rules
  SET last_evaluated_at = $2,
      last_triggered_at = CASE WHEN EXISTS (SELECT 1 FROM run) THEN $2 ELSE last_triggered_at END
  WHERE id = $1
)
SELECT * FROM run
`;

const eventQueries: Record<VehicleEvent, string> = {
  CHARGE_STARTED: 'SELECT max(started_at) AS ts FROM charges WHERE vehicle_id = $1 AND started_at > $2 AND started_at <= $3',
  CHARGE_COMPLETED: "SELECT max(ended_at) AS ts FROM charges WHERE vehicle_id = $1 AND ended_at > $2 AND ended_at <= $3 AND status = 'COMPLETED'",
  DRIVE_STARTED: 'SELECT max(started_at) AS ts FROM drives WHERE vehicle_id = $1 AND started_at > $2 AND started_at <= $3',
  PARKED: "SELECT max(ended_at) AS ts FROM drives WHERE vehicle_id = $1 AND ended_at > $2 AND ended_at <= $3 AND status = 'COMPLETED'",
};

export function vehicleEventSql(event: VehicleEvent): string {
  return eventQueries[event];
}

export const geofenceTransitionSql = `
WITH fence AS (
  SELECT l.location, l.radius_meters FROM user_saved_locations l
  JOIN tesla_accounts a ON a.user_id = l.user_id
  JOIN vehicles v ON v.tesla_account_id = a.id
  WHERE v.id = $1 AND l.id = $4 AND vehicle_location_allowed(v.id)
), points AS (
  (SELECT ts, location FROM telemetry_samples
   WHERE vehicle_id = $1 AND ts <= $2 AND location IS NOT NULL
   ORDER BY ts DESC, ST_AsEWKB(location::geometry) DESC LIMIT 1)
  UNION ALL
  SELECT ts, location FROM telemetry_samples
  WHERE vehicle_id = $1 AND ts > $2 AND ts <= $3 AND location IS NOT NULL
), locations AS (
  SELECT ts, ST_DWithin(points.location, fence.location, fence.radius_meters) AS inside,
         ST_AsEWKB(points.location::geometry) AS point_key
  FROM points CROSS JOIN fence
), transitions AS (
  SELECT ts, inside, lag(inside) OVER (ORDER BY ts, point_key) AS was_inside FROM locations
)
SELECT max(ts) AS ts FROM transitions
WHERE ts > $2 AND inside = $5 AND was_inside = NOT $5
`;

export const vehicleContextSql = `
WITH position AS (
  SELECT location FROM telemetry_samples
  WHERE vehicle_id = $1 AND ts <= $2 AND location IS NOT NULL AND vehicle_location_allowed($1)
  ORDER BY ts DESC LIMIT 1
)
SELECT
  (SELECT battery_level FROM telemetry_samples
    WHERE vehicle_id = $1 AND ts <= $2 AND battery_level IS NOT NULL ORDER BY ts DESC LIMIT 1) AS "soc",
  (SELECT outside_temp_c::float8 FROM telemetry_samples
    WHERE vehicle_id = $1 AND ts <= $2 AND outside_temp_c IS NOT NULL ORDER BY ts DESC LIMIT 1) AS "outsideTempC",
  (SELECT charge_state FROM telemetry_samples
    WHERE vehicle_id = $1 AND ts <= $2 AND charge_state IS NOT NULL ORDER BY ts DESC LIMIT 1) AS "chargeState",
  (SELECT sentry_mode FROM telemetry_samples
    WHERE vehicle_id = $1 AND ts <= $2 AND sentry_mode IS NOT NULL ORDER BY ts DESC LIMIT 1) AS "sentryMode",
  (SELECT ST_Y(location::geometry) FROM position) AS lat,
  (SELECT ST_X(location::geometry) FROM position) AS lng,
  (SELECT l.location_type FROM position p
    JOIN user_saved_locations l ON ST_DWithin(p.location, l.location, l.radius_meters)
    JOIN tesla_accounts a ON a.user_id = l.user_id
    JOIN vehicles v ON v.tesla_account_id = a.id
    WHERE v.id = $1 ORDER BY ST_Distance(p.location, l.location), l.id LIMIT 1) AS "locationType"
`;

export const notifySql = `
INSERT INTO alert_events (vehicle_id, alert_type, severity, title, body, metadata, created_at)
VALUES ($1, 'AUTOMATION', 'INFO', $2, $3, $4, $5)
ON CONFLICT (vehicle_id, (metadata->>'dedupe_key')) DO NOTHING
`;
