import { LOCATION_USE_CONFLICT } from '../location-consent/location-use-sql';
import { hasPaidPlanSql } from '../subscriptions/subscriptions-sql';

/** Every car whose location the check read, whether or not an alert came of it. `checked` holds user_id and vehicle_id. */
const LOG_CHECKED = `logged AS (
  INSERT INTO location_use_log (user_id, vehicle_id, kind, hour, first_at, last_at)
  SELECT user_id, vehicle_id, 'ALERT', date_trunc('hour', now()), now(), now() FROM checked
  ${LOCATION_USE_CONFLICT}
)`;

/**
 * Idle vehicles with no drive or charge in progress, parked at least 4 hours (the park
 * starts at the last finished drive or charge). Per vehicle: the latest SOC since the
 * park start, the last SOC reading at or before 4 hours before it, and the latest
 * sentry state. Every lookup is LIMIT 1 on (vehicle_id, ts DESC) with a bounded lookback.
 * $1 = limit.
 */
export const LOAD_PARKED_WINDOWS_SQL = `
SELECT v.id AS vehicle_id,
       p.park_started_at,
       latest.ts AS latest_ts,
       latest.battery_level AS latest_soc,
       base.ts AS base_ts,
       base.battery_level AS base_soc,
       sentry.sentry_mode
FROM vehicles v
CROSS JOIN LATERAL (
  SELECT GREATEST(
    (SELECT max(d.ended_at) FROM drives d WHERE d.vehicle_id = v.id AND d.status = 'COMPLETED'),
    (SELECT max(c.ended_at) FROM charges c WHERE c.vehicle_id = v.id AND c.status = 'COMPLETED')
  ) AS park_started_at
) p
JOIN LATERAL (
  SELECT t.ts, t.battery_level FROM telemetry_samples t
  WHERE t.vehicle_id = v.id AND t.ts > p.park_started_at AND t.battery_level IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) latest ON TRUE
LEFT JOIN LATERAL (
  SELECT t.ts, t.battery_level FROM telemetry_samples t
  WHERE t.vehicle_id = v.id
    AND t.ts <= latest.ts - INTERVAL '4 hours'
    AND t.ts > p.park_started_at - INTERVAL '7 days'
    AND t.battery_level IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) base ON TRUE
LEFT JOIN LATERAL (
  SELECT t.sentry_mode FROM telemetry_samples t
  WHERE t.vehicle_id = v.id AND t.ts > p.park_started_at - INTERVAL '7 days' AND t.sentry_mode IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) sentry ON TRUE
WHERE v.current_state IN ('ASLEEP', 'ONLINE_IDLE')
  AND latest.ts >= p.park_started_at + INTERVAL '4 hours'
  AND NOT EXISTS (SELECT 1 FROM drives d WHERE d.vehicle_id = v.id AND d.status = 'IN_PROGRESS')
  AND NOT EXISTS (SELECT 1 FROM charges c WHERE c.vehicle_id = v.id AND c.status = 'IN_PROGRESS')
ORDER BY v.id
LIMIT $1
`.trim();

/**
 * Idle vehicles whose last known location is inside the owner's HOME radius, SOC at or
 * below the limit and the cable disconnected. Samples are partial, so each field is its
 * own last non-null value; an inner join drops vehicles with any of them unknown.
 * Filtering here keeps the LIMIT for vehicles that actually need a reminder.
 * $1 = lookback start, $2 = max SOC, $3 = limit.
 */
export const LOAD_HOME_UNPLUGGED_VEHICLES_SQL = `
WITH checked AS MATERIALIZED (
SELECT v.id AS vehicle_id, a.user_id, loc.location, soc.battery_level, cs.charge_state
FROM vehicles v
JOIN tesla_accounts a ON a.id = v.tesla_account_id
JOIN LATERAL (
  SELECT t.battery_level FROM telemetry_samples t
  WHERE t.vehicle_id = v.id AND t.ts > $1 AND t.battery_level IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) soc ON soc.battery_level <= $2
JOIN LATERAL (
  SELECT t.charge_state FROM telemetry_samples t
  WHERE t.vehicle_id = v.id AND t.ts > $1 AND t.charge_state IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) cs ON cs.charge_state = 'Disconnected'
JOIN LATERAL (
  SELECT t.location FROM telemetry_samples t
  WHERE t.vehicle_id = v.id AND t.ts > $1 AND t.location IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) loc ON TRUE
WHERE v.current_state IN ('ASLEEP', 'ONLINE_IDLE') AND vehicle_location_allowed(v.id)
), ${LOG_CHECKED}
SELECT c.vehicle_id, home.name AS home_name, c.battery_level, c.charge_state
FROM checked c
JOIN LATERAL (
  SELECT l.name FROM user_saved_locations l
  WHERE l.user_id = c.user_id
    AND l.location_type = 'HOME'
    AND ST_DWithin(l.location, c.location, l.radius_meters)
  ORDER BY l.radius_meters ASC, l.id ASC
  LIMIT 1
) home ON TRUE
ORDER BY c.vehicle_id
LIMIT $3
`.trim();

// The last explicit false identifies the episode even when an earlier true arrives late.
// The first true after it bounds which location samples belong to this episode.
export const SERVICE_MODE_MOVES_SQL = `
WITH checked AS MATERIALIZED (
SELECT v.id AS vehicle_id, a.user_id, episode.started, extract(epoch FROM previous.last_exit)::text AS episode FROM vehicles v
JOIN tesla_accounts a ON a.id = v.tesla_account_id
JOIN LATERAL (
  SELECT service_mode FROM telemetry_samples
  WHERE vehicle_id = v.id AND ts BETWEEN $1::timestamptz - interval '30 minutes' AND $1
  ORDER BY ts DESC LIMIT 1
) latest ON latest.service_mode
CROSS JOIN LATERAL (
  SELECT COALESCE(max(ts), '-infinity') AS last_exit FROM telemetry_samples
  WHERE vehicle_id = v.id AND ts <= $1 AND service_mode = false
) previous
JOIN LATERAL (
  SELECT ts AS started FROM telemetry_samples
  WHERE vehicle_id = v.id AND ts > previous.last_exit AND ts <= $1 AND service_mode
  ORDER BY ts LIMIT 1
) episode ON true
WHERE NOT EXISTS (SELECT 1 FROM alert_events WHERE vehicle_id = v.id AND alert_type = 'SERVICE_MODE_MOVE'
  AND created_at BETWEEN episode.started AND $1)
-- Service-mode detection is a paid feature (entitlements.serviceModeDetection).
AND ${hasPaidPlanSql('a.user_id')}
AND vehicle_location_allowed(v.id)
), ${LOG_CHECKED}
SELECT c.vehicle_id AS "vehicleId", c.episode FROM checked c
WHERE EXISTS (
  WITH points AS MATERIALIZED (
    SELECT ts, location FROM telemetry_samples WHERE vehicle_id = c.vehicle_id AND location IS NOT NULL
      AND ts BETWEEN GREATEST(c.started, $1::timestamptz - interval '30 minutes') AND $1
  )
  SELECT 1 FROM points a JOIN points b ON a.ts < b.ts
  -- If every point lies within 150 m of the first, no pair can be over 300 m apart.
  WHERE EXISTS (SELECT 1 FROM points p
    WHERE ST_Distance(p.location, (SELECT location FROM points LIMIT 1)) > 150)
    AND ST_Distance(a.location, b.location) > 300
)
ORDER BY c.vehicle_id LIMIT $2`;
