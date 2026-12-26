/** Saved locations (`user_saved_locations`) as the API reads and writes them. */

const LOCATION_RETURN_COLUMNS = `
  id,
  name,
  location_type,
  ST_Y(location::geometry) AS lat,
  ST_X(location::geometry) AS lng,
  radius_meters,
  provider_id,
  custom_price_krw,
  use_tou_tariff,
  charging_limit_applies
`.trim();

/** Same columns, qualified with the `l` alias used by the SELECT queries. */
const LOCATION_COLUMNS = `
  l.id,
  l.name,
  l.location_type,
  ST_Y(l.location::geometry) AS lat,
  ST_X(l.location::geometry) AS lng,
  l.radius_meters,
  l.provider_id,
  l.custom_price_krw,
  l.use_tou_tariff,
  l.charging_limit_applies
`.trim();

export const LIST_LOCATIONS_SQL = `
SELECT ${LOCATION_COLUMNS}
FROM user_saved_locations l
WHERE l.user_id = $1
ORDER BY l.location_type ASC, l.name ASC, l.id ASC
`.trim();

/** Ownership is part of the lookup: another user's location must look like it does not exist. */
export const FIND_OWNED_LOCATION_SQL = `
SELECT ${LOCATION_COLUMNS}
FROM user_saved_locations l
WHERE l.user_id = $1 AND l.id = $2
`.trim();

/** $2 = location id to ignore (the row being patched), or NULL. */
export const COUNT_HOME_LOCATIONS_SQL = `
SELECT count(*)::int AS home_count
FROM user_saved_locations
WHERE user_id = $1
  AND location_type = 'HOME'
  AND ($2::uuid IS NULL OR id <> $2::uuid)
`.trim();

export const PROVIDER_EXISTS_SQL = 'SELECT 1 FROM kr_charging_providers WHERE id = $1';

/** $1 = user, $2 = lng, $3 = lat, $4 = radius, $5 = name, $6 = type, $7 = provider, $8 = price, $9 = use TOU, $10 = bay limit applies. */
export const INSERT_LOCATION_SQL = `
INSERT INTO user_saved_locations
  (user_id, name, location_type, location, radius_meters, provider_id, custom_price_krw, use_tou_tariff, charging_limit_applies)
VALUES ($1, $5, $6, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, $4, $7, $8, $9, $10)
RETURNING ${LOCATION_RETURN_COLUMNS}
`.trim();

export const DELETE_OWNED_LOCATION_SQL = 'DELETE FROM user_saved_locations WHERE id = $1 AND user_id = $2';

/** Column names come from this whitelist, never from the request. */
export const UPDATABLE_LOCATION_COLUMNS: Record<string, string> = {
  name: 'name',
  locationType: 'location_type',
  radiusMeters: 'radius_meters',
  providerId: 'provider_id',
  customPriceKrw: 'custom_price_krw',
  useTouTariff: 'use_tou_tariff',
  chargingLimitApplies: 'charging_limit_applies',
};

/** lat/lng always move together: one geography point built from both. */
export function buildUpdateLocationStatement(
  locationId: string,
  userId: string,
  patch: Record<string, unknown>,
): { text: string; values: unknown[] } {
  const sets: string[] = [];
  const values: unknown[] = [];
  const push = (fragment: string, ...params: unknown[]) => {
    let next = values.length;
    sets.push(fragment.replace(/\?/g, () => `$${(next += 1)}`));
    values.push(...params);
  };

  for (const [key, column] of Object.entries(UPDATABLE_LOCATION_COLUMNS)) {
    if (key in patch) push(`${column} = ?`, patch[key]);
  }
  if ('lat' in patch && 'lng' in patch) {
    push('location = ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography', patch.lng, patch.lat);
  }
  values.push(locationId, userId);

  return {
    text: `UPDATE user_saved_locations l
SET ${sets.join(', ')}
WHERE l.id = $${values.length - 1} AND l.user_id = $${values.length}
RETURNING ${LOCATION_COLUMNS}`,
    values,
  };
}
