/**
 * Data backup (GET /me/export). Every query lists its columns: secrets never leave the database —
 * no Tesla tokens (*_enc), refresh token hashes, push tokens, users.fcm_tokens, auth_subject,
 * store purchase ids, temporary key tokens or temporary key usage logs (guest IPs).
 * $1 = user id, $2 = row cap (callers ask for cap + 1 to detect truncation).
 */

const OWN_VEHICLES = `SELECT v.id FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id WHERE a.user_id = $1`;
const ISO = (column: string) => `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

export const EXPORT_PROFILE_SQL = `
SELECT u.id, u.email, u.nickname, u.auth_provider AS "authProvider", u.timezone,
       ${ISO('u.created_at')} AS "createdAt"
FROM users u WHERE u.id = $1`;

// A sold car keeps its history with `vin#retired:<id>`: export the real VIN and flag it.
export const EXPORT_VEHICLES_SQL = `
SELECT v.id, split_part(v.vin, '#', 1) AS vin, v.vin LIKE '%#retired:%' AS retired,
       v.display_name AS "displayName", v.model_code AS "modelCode", v.trim_badging AS "trimBadging",
       v.model_year AS "modelYear", v.battery_capacity_kwh::float8 AS "batteryCapacityKwh",
       to_char(v.delivered_on, 'YYYY-MM-DD') AS "deliveredOn", ${ISO('v.created_at')} AS "createdAt"
FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE a.user_id = $1 ORDER BY v.created_at LIMIT $2`;

/** Summary only: the route polyline and telemetry path stay out of the backup. */
export const EXPORT_DRIVES_SQL = `
SELECT d.id, d.vehicle_id AS "vehicleId", ${ISO('d.started_at')} AS "startedAt", ${ISO('d.ended_at')} AS "endedAt",
       d.status, d.distance_km::float8 AS "distanceKm", d.start_soc AS "startSoc", d.end_soc AS "endSoc",
       d.start_odometer_km::float8 AS "startOdometerKm", d.end_odometer_km::float8 AS "endOdometerKm",
       d.avg_outside_temp_c::float8 AS "avgOutsideTempC",
       ST_Y(d.start_location::geometry) AS "startLat", ST_X(d.start_location::geometry) AS "startLng",
       ST_Y(d.end_location::geometry) AS "endLat", ST_X(d.end_location::geometry) AS "endLng",
       d.start_address AS "startAddress", d.end_address AS "endAddress"
FROM drives d WHERE d.vehicle_id IN (${OWN_VEHICLES})
ORDER BY d.started_at DESC, d.id DESC LIMIT $2`;

export const EXPORT_CHARGES_SQL = `
SELECT c.id, c.vehicle_id AS "vehicleId", ${ISO('c.started_at')} AS "startedAt", ${ISO('c.ended_at')} AS "endedAt",
       c.status, c.charge_type AS "chargeType", c.start_soc AS "startSoc", c.end_soc AS "endSoc",
       c.energy_added_kwh::float8 AS "energyAddedKwh", c.energy_billed_kwh::float8 AS "energyBilledKwh",
       c.max_power_kw::float8 AS "maxPowerKw", c.unit_price_krw::float8 AS "unitPriceKrw",
       c.total_cost_krw AS "totalCostKrw", c.gas_savings_krw AS "gasSavingsKrw",
       c.is_cost_manual_override AS "isManualOverride", p.code AS "providerCode", p.name_ko AS "providerNameKo",
       c.matched_location_id AS "locationId",
       ST_Y(c.location::geometry) AS lat, ST_X(c.location::geometry) AS lng
FROM charges c LEFT JOIN kr_charging_providers p ON p.id = c.matched_provider_id
WHERE c.vehicle_id IN (${OWN_VEHICLES})
ORDER BY c.started_at DESC, c.id DESC LIMIT $2`;

export const EXPORT_BATTERY_HEALTH_SQL = `
SELECT s.vehicle_id AS "vehicleId", to_char(s.recorded_date, 'YYYY-MM-DD') AS "recordedDate",
       s.odometer_km::float8 AS "odometerKm", s.estimated_capacity_kwh::float8 AS "estimatedCapacityKwh",
       s.soh_percent::float8 AS "sohPercent", s.peer_percentile::float8 AS "peerPercentile",
       s.peer_cohort_size AS "peerCohortSize", s.range_based_full_range_km::float8 AS "rangeBasedFullRangeKm"
FROM battery_health_snapshots s WHERE s.vehicle_id IN (${OWN_VEHICLES})
ORDER BY s.recorded_date DESC, s.vehicle_id LIMIT $2`;

export const EXPORT_FAULTS_SQL = `
SELECT f.id, f.vehicle_id AS "vehicleId", f.title, f.alert_code AS "alertCode", f.serious,
       to_char(f.started_on, 'YYYY-MM-DD') AS "startedOn", to_char(f.notified_on, 'YYYY-MM-DD') AS "notifiedOn",
       f.closed, f.repairs, ${ISO('f.created_at')} AS "createdAt"
FROM vehicle_faults f WHERE f.vehicle_id IN (${OWN_VEHICLES})
ORDER BY f.created_at DESC, f.id LIMIT $2`;

export const EXPORT_INSURANCE_SQL = `
SELECT p.vehicle_id AS "vehicleId", to_char(p.renews_on, 'YYYY-MM-DD') AS "renewsOn", p.nav_app AS "navApp", p.insurer,
       p.premium_krw AS "premiumKrw", p.guide, to_char(p.applied_on, 'YYYY-MM-DD') AS "appliedOn",
       ${ISO('p.checked_at')} AS "checkedAt", p.checked_km AS "checkedKm", p.checked_score AS "checkedScore"
FROM insurance_plans p WHERE p.vehicle_id IN (${OWN_VEHICLES})
ORDER BY p.vehicle_id LIMIT $2`;

export const EXPORT_LOCATIONS_SQL = `
SELECT l.id, l.name, l.location_type AS "locationType", ST_Y(l.location::geometry) AS lat,
       ST_X(l.location::geometry) AS lng, l.radius_meters AS "radiusMeters", p.code AS "providerCode",
       l.custom_price_krw::float8 AS "customPriceKrw", l.use_tou_tariff AS "useTouTariff",
       l.charging_limit_applies AS "chargingLimitApplies"
FROM user_saved_locations l LEFT JOIN kr_charging_providers p ON p.id = l.provider_id
WHERE l.user_id = $1 ORDER BY l.name, l.id LIMIT $2`;

export const EXPORT_AUTOMATIONS_SQL = `
SELECT r.id, r.vehicle_id AS "vehicleId", r.name, r.is_enabled AS "isEnabled", r.trigger_type AS "triggerType",
       r.trigger_config AS "triggerConfig", r.conditions, r.actions, r.cooldown_mins AS "cooldownMins",
       ${ISO('r.last_triggered_at')} AS "lastTriggeredAt", ${ISO('r.created_at')} AS "createdAt"
FROM automation_rules r WHERE r.vehicle_id IN (${OWN_VEHICLES})
ORDER BY r.created_at, r.id LIMIT $2`;

export const EXPORT_TEMP_KEYS_SQL = `
SELECT k.id, k.vehicle_id AS "vehicleId", k.label, k.allowed_scopes AS "allowedScopes",
       ${ISO('k.expires_at')} AS "expiresAt", ${ISO('k.revoked_at')} AS "revokedAt",
       ${ISO('k.created_at')} AS "createdAt",
       COALESCE(jsonb_array_length(k.usage_logs), 0) AS "usageCount"
FROM temporary_keys k WHERE k.vehicle_id IN (${OWN_VEHICLES})
ORDER BY k.created_at DESC, k.id DESC LIMIT $2`;

export const EXPORT_ALERTS_SQL = `
SELECT e.id, e.vehicle_id AS "vehicleId", e.alert_type AS type, e.severity, e.title, e.body, e.metadata,
       e.is_read AS "isRead", ${ISO('e.created_at')} AS "createdAt"
FROM alert_events e WHERE e.vehicle_id IN (${OWN_VEHICLES})
ORDER BY e.created_at DESC, e.id DESC LIMIT $2`;

export const EXPORT_PREFERENCES_SQL = `
SELECT p.types, p.quiet_hours AS "quietHours" FROM notification_preferences p WHERE p.user_id = $1`;
