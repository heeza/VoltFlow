/** Vehicles idle with no drive or charge in progress; the park starts at the last finished one. */
export const LOAD_PARKED_VEHICLES_SQL = `
SELECT v.id AS vehicle_id, p.park_started_at
FROM vehicles v
CROSS JOIN LATERAL (
  SELECT GREATEST(
    (SELECT max(d.ended_at) FROM drives d WHERE d.vehicle_id = v.id AND d.status = 'COMPLETED'),
    (SELECT max(c.ended_at) FROM charges c WHERE c.vehicle_id = v.id AND c.status = 'COMPLETED')
  ) AS park_started_at
) p
WHERE v.current_state IN ('ASLEEP', 'ONLINE_IDLE')
  AND p.park_started_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM drives d WHERE d.vehicle_id = v.id AND d.status = 'IN_PROGRESS')
  AND NOT EXISTS (SELECT 1 FROM charges c WHERE c.vehicle_id = v.id AND c.status = 'IN_PROGRESS')
ORDER BY v.id
LIMIT $1
`.trim();

/** Last SOC at or before the park start. Bounded lookback keeps the hypertable scan to recent chunks. */
export const LOAD_PARK_START_SOC_SQL = `
SELECT battery_level
FROM telemetry_samples
WHERE vehicle_id = $1 AND ts <= $2 AND ts > $2::timestamptz - INTERVAL '7 days' AND battery_level IS NOT NULL
ORDER BY ts DESC
LIMIT 1
`.trim();

export const LOAD_PARKED_SOC_READINGS_SQL = `
SELECT ts, battery_level
FROM telemetry_samples
WHERE vehicle_id = $1 AND ts > $2 AND battery_level IS NOT NULL
ORDER BY ts ASC
`.trim();

/** Sentry on at the park start or at any point since; null when never reported. */
export const LOAD_PARKED_SENTRY_SQL = `
SELECT CASE
  WHEN EXISTS (SELECT 1 FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND sentry_mode) THEN TRUE
  ELSE (
    SELECT sentry_mode FROM telemetry_samples
    WHERE vehicle_id = $1 AND ts <= $2 AND ts > $2::timestamptz - INTERVAL '7 days' AND sentry_mode IS NOT NULL
    ORDER BY ts DESC LIMIT 1
  )
END AS sentry_mode
`.trim();

/**
 * Idle vehicles whose last known location is inside the owner's HOME radius, with the
 * last known SOC and charge state. Samples are partial, so each field is its own
 * last non-null value; an inner join drops vehicles with any of them unknown.
 * $1 = lookback start, $2 = limit.
 */
export const LOAD_HOME_PARKED_VEHICLES_SQL = `
SELECT v.id AS vehicle_id, home.name AS home_name, soc.battery_level, cs.charge_state
FROM vehicles v
JOIN tesla_accounts a ON a.id = v.tesla_account_id
JOIN LATERAL (
  SELECT t.location FROM telemetry_samples t
  WHERE t.vehicle_id = v.id AND t.ts > $1 AND t.location IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) loc ON TRUE
JOIN LATERAL (
  SELECT t.battery_level FROM telemetry_samples t
  WHERE t.vehicle_id = v.id AND t.ts > $1 AND t.battery_level IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) soc ON TRUE
JOIN LATERAL (
  SELECT t.charge_state FROM telemetry_samples t
  WHERE t.vehicle_id = v.id AND t.ts > $1 AND t.charge_state IS NOT NULL
  ORDER BY t.ts DESC LIMIT 1
) cs ON TRUE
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
LIMIT $2
`.trim();
