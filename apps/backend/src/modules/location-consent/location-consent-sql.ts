export const GET_CONSENT_SQL = `
SELECT location_consent AS status, location_consent_at AS "changedAt" FROM users WHERE id = $1`;

export const LOCK_CONSENT_SQL = `${GET_CONSENT_SQL} FOR UPDATE`;

/** Whole milliseconds, because the mark travels through a JS Date before FINISH_ERASURE_SQL compares it. */
export const SET_CONSENT_SQL = `
WITH event AS (
  INSERT INTO location_consent_events (user_id, action, terms_version) VALUES ($1, $3, $4)
)
UPDATE users SET location_consent = $2, location_consent_at = now(),
  location_erase_until = CASE WHEN $2 = 'NONE' THEN date_trunc('milliseconds', now()) + interval '1 minute' ELSE location_erase_until END
WHERE id = $1
RETURNING location_consent AS status, location_consent_at AS "changedAt"`;

const OWN_VEHICLES = `SELECT v.id FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id WHERE a.user_id = $1`;

/**
 * Withdrawal (위치정보법 제24조 제4항) also destroys the use records. Costs, distances and charging companies stay,
 * and so do the places the user registered. $1 = user id.
 */
export const ERASE_TRIP_LOCATIONS_SQL = [
  `UPDATE drives SET start_location = NULL, end_location = NULL, start_address = NULL, end_address = NULL, route_polyline = NULL
   WHERE vehicle_id IN (${OWN_VEHICLES})`,
  `UPDATE charges SET location = NULL, matched_location_id = NULL WHERE vehicle_id IN (${OWN_VEHICLES})`,
  'DELETE FROM location_use_log WHERE user_id = $1',
];

export const PENDING_ERASURES_SQL = `
SELECT id AS "userId", location_erase_until AS until FROM users WHERE location_erase_until IS NOT NULL`;

/** Runs after the withdrawal answered: years of samples can take a while. $1 = user id, $2 = until. */
export const ERASE_SAMPLE_LOCATIONS_SQL = `
UPDATE telemetry_samples SET location = NULL
WHERE vehicle_id IN (${OWN_VEHICLES}) AND location IS NOT NULL AND ts <= $2`;

/** A second withdrawal during the erasure moved the mark, so its own run has to clear it. */
export const FINISH_ERASURE_SQL = `
UPDATE users SET location_erase_until = NULL WHERE id = $1 AND location_erase_until = $2`;

export const OWN_VEHICLE_REFS_SQL = `
SELECT v.id, v.vin FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id WHERE a.user_id = $1`;

export const DELETE_OLD_USE_LOG_SQL = `
DELETE FROM location_use_log l USING users u
WHERE u.id = l.user_id AND (l.hour < now() - interval '6 months' OR u.location_consent = 'NONE')`;

/** Cars whose accepted telemetry config does not match the owner's consent. */
export const OUTDATED_CONFIGS_SQL = `
SELECT v.id FROM vehicles v
WHERE v.telemetry_enabled AND v.vin NOT LIKE '%#retired:%'
  AND v.telemetry_has_location IS DISTINCT FROM vehicle_location_allowed(v.id)
ORDER BY v.id LIMIT 200`;

/** Newest hours first. $1 = user id, $2 = before this hour (nullable), $3 = limit. */
export const LIST_USE_LOG_SQL = `
SELECT l.kind, l.vehicle_id AS "vehicleId", COALESCE(v.display_name, '모델 ' || v.model_code) AS "vehicleName",
       l.hour, l.first_at AS "firstAt", l.last_at AS "lastAt"
FROM location_use_log l JOIN vehicles v ON v.id = l.vehicle_id
WHERE l.user_id = $1 AND ($2::timestamptz IS NULL OR l.hour < $2)
ORDER BY l.hour DESC, l.kind, l.vehicle_id LIMIT $3`;
