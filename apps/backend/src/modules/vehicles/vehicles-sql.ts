export const LIST_USER_VEHICLES_SQL = `
SELECT v.id, v.vin, v.display_name, v.model_code, v.trim_badging, v.model_year,
       v.battery_capacity_kwh, v.virtual_key_paired, v.telemetry_enabled, v.supports_ble,
       v.ble_local_name, v.current_state, v.last_seen_at
FROM vehicles v
JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE a.user_id = $1
ORDER BY v.created_at ASC
`.trim();

/** The VIN does not tell every Model Y L from a Model Y, so the owner may switch between those two only. */
export const SET_MODEL_Y_VARIANT_SQL = `
UPDATE vehicles SET model_code = $2 WHERE id = $1 AND model_code IN ('Y', 'Y L') RETURNING model_code
`.trim();

export const LOAD_VEHICLE_SQL = `
SELECT id, vin, display_name, current_state, last_seen_at, ble_local_name,
       vehicle_location_allowed(id) AS location_allowed
FROM vehicles WHERE id = $1
`.trim();

/**
 * Last non-null value per signal: samples are partial, so the newest row alone is
 * mostly nulls. Each lookup is LIMIT 1 on (vehicle_id, ts DESC) within 30 days.
 */
export const LOAD_LAST_KNOWN_SIGNALS_SQL = `
SELECT
  (SELECT battery_level FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND battery_level IS NOT NULL ORDER BY ts DESC LIMIT 1) AS battery_level,
  (SELECT est_range_km FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND est_range_km IS NOT NULL ORDER BY ts DESC LIMIT 1) AS est_range_km,
  (SELECT ideal_range_km FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND ideal_range_km IS NOT NULL ORDER BY ts DESC LIMIT 1) AS ideal_range_km,
  (SELECT odometer_km FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND odometer_km IS NOT NULL ORDER BY ts DESC LIMIT 1) AS odometer_km,
  (SELECT charge_state FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND charge_state IS NOT NULL ORDER BY ts DESC LIMIT 1) AS charge_state,
  (SELECT gear FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND gear IS NOT NULL ORDER BY ts DESC LIMIT 1) AS gear,
  (SELECT locked FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND locked IS NOT NULL ORDER BY ts DESC LIMIT 1) AS locked,
  (SELECT sentry_mode FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND sentry_mode IS NOT NULL ORDER BY ts DESC LIMIT 1) AS sentry_mode,
  (SELECT service_mode FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND service_mode IS NOT NULL ORDER BY ts DESC LIMIT 1) AS service_mode,
  (SELECT inside_temp_c FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND inside_temp_c IS NOT NULL ORDER BY ts DESC LIMIT 1) AS inside_temp_c,
  (SELECT outside_temp_c FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND outside_temp_c IS NOT NULL ORDER BY ts DESC LIMIT 1) AS outside_temp_c,
  (SELECT ST_Y(location::geometry) || ',' || ST_X(location::geometry) FROM telemetry_samples WHERE vehicle_id = $1 AND ts > $2 AND location IS NOT NULL ORDER BY ts DESC LIMIT 1) AS lat_lng
`.trim();
