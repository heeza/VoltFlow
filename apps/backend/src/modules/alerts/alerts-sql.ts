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
SELECT v.id AS vehicle_id, home.name AS home_name, soc.battery_level, cs.charge_state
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
JOIN LATERAL (
  SELECT l.name FROM user_saved_locations l
  WHERE l.user_id = a.user_id
    AND l.location_type = 'HOME'
    AND ST_DWithin(l.location, loc.location, l.radius_meters)
  ORDER BY l.radius_meters ASC, l.id ASC
  LIMIT 1
) home ON TRUE
WHERE v.current_state IN ('ASLEEP', 'ONLINE_IDLE')
ORDER BY v.id
LIMIT $3
`.trim();
