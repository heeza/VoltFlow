/** Read and manual-correction queries for the charging history API. */

// node-postgres converts timestamps to millisecond Dates, but a keyset cursor needs the exact value.
const CHARGE_ENDED_AT = `to_char(c.ended_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ended_at`;

const CHARGE_COLUMNS = `
  c.id,
  c.vehicle_id,
  c.started_at,
  ${CHARGE_ENDED_AT},
  c.charge_type,
  c.energy_added_kwh,
  c.energy_billed_kwh,
  c.unit_price_krw,
  c.total_cost_krw,
  c.gas_savings_krw,
  c.is_cost_manual_override,
  (c.cost_breakdown->>'needsReview')::boolean AS needs_review,
  ST_Y(c.location::geometry) AS lat,
  ST_X(c.location::geometry) AS lng,
  p.id AS provider_id,
  p.code AS provider_code,
  p.name_ko AS provider_name_ko,
  l.id AS location_id,
  l.name AS location_name,
  l.location_type
`.trim();

const COMPLETED_CHARGES_FROM = `
FROM charges c
LEFT JOIN kr_charging_providers p ON p.id = c.matched_provider_id
LEFT JOIN user_saved_locations l ON l.id = c.matched_location_id
WHERE c.vehicle_id = $1
  AND c.status = 'COMPLETED'
  AND c.ended_at IS NOT NULL
`.trim();

/**
 * Keyset page, newest first. $2/$3 bound `ended_at` (inclusive), $4/$5 are the cursor
 * row `(ended_at, id)` and $6 the page size. A NULL bound is skipped.
 */
export const LIST_COMPLETED_CHARGES_SQL = `
SELECT ${CHARGE_COLUMNS}
${COMPLETED_CHARGES_FROM}
  AND ($2::timestamptz IS NULL OR c.ended_at >= $2)
  AND ($3::timestamptz IS NULL OR c.ended_at <= $3)
  AND ($4::timestamptz IS NULL OR (c.ended_at, c.id) < ($4, $5::uuid))
ORDER BY c.ended_at DESC, c.id DESC
LIMIT $6
`.trim();

/** Every finished session in [$2, $3) for the monthly summary. */
export const LIST_CHARGES_IN_RANGE_SQL = `
SELECT ${CHARGE_COLUMNS},
  c.cost_breakdown->'bands' AS tou_bands
${COMPLETED_CHARGES_FROM}
  AND c.ended_at >= $2
  AND c.ended_at < $3
ORDER BY c.ended_at DESC, c.id DESC
`.trim();

/**
 * Ownership is part of the lookup (charges -> vehicles -> tesla_accounts.user_id),
 * so a charge of another user is indistinguishable from one that does not exist.
 */
export const FIND_OWNED_CHARGE_SQL = `
SELECT c.id,
       c.charge_type,
       c.started_at,
       c.energy_added_kwh,
       c.cost_breakdown,
       ST_Y(c.location::geometry) AS lat,
       ST_X(c.location::geometry) AS lng
FROM charges c
JOIN vehicles v ON v.id = c.vehicle_id
JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE c.id = $1 AND a.user_id = $2
`.trim();

/**
 * Manual tariff correction. The ownership check is repeated here so the write can
 * never land on a row the caller does not own. $1 = charge, $2 = user.
 */
export const SAVE_MANUAL_TARIFF_SQL = `
UPDATE charges c SET
  energy_billed_kwh = $3,
  unit_price_krw = $4,
  total_cost_krw = $5,
  gas_savings_krw = $6,
  matched_provider_id = $7,
  cost_breakdown = $8::jsonb,
  is_cost_manual_override = TRUE
WHERE c.id = $1
  AND EXISTS (
    SELECT 1
    FROM vehicles v
    JOIN tesla_accounts a ON a.id = v.tesla_account_id
    WHERE v.id = c.vehicle_id AND a.user_id = $2
  )
RETURNING c.id,
          c.vehicle_id,
          c.started_at,
          ${CHARGE_ENDED_AT},
          c.charge_type,
          c.energy_added_kwh,
          c.energy_billed_kwh,
          c.unit_price_krw,
          c.total_cost_krw,
          c.gas_savings_krw,
          c.is_cost_manual_override,
          (c.cost_breakdown->>'needsReview')::boolean AS needs_review,
          ST_Y(c.location::geometry) AS lat,
          ST_X(c.location::geometry) AS lng,
          (SELECT p.id FROM kr_charging_providers p WHERE p.id = c.matched_provider_id) AS provider_id,
          (SELECT p.code FROM kr_charging_providers p WHERE p.id = c.matched_provider_id) AS provider_code,
          (SELECT p.name_ko FROM kr_charging_providers p WHERE p.id = c.matched_provider_id) AS provider_name_ko,
          (SELECT l.id FROM user_saved_locations l WHERE l.id = c.matched_location_id) AS location_id,
          (SELECT l.name FROM user_saved_locations l WHERE l.id = c.matched_location_id) AS location_name,
          (SELECT l.location_type FROM user_saved_locations l WHERE l.id = c.matched_location_id) AS location_type
`.trim();

/**
 * Providers with the tariff rows in force today: the newest `effective_from` per
 * (charger type, membership, season, TOU band, hours). A provider without tariffs is
 * still listed.
 */
export const LIST_PROVIDERS_WITH_TARIFFS_SQL = `
SELECT p.id,
       p.code,
       p.name_ko,
       p.logo_url,
       t.charger_type,
       t.membership_type,
       t.season,
       t.tou_band,
       t.start_hour,
       t.end_hour,
       t.price_per_kwh,
       to_char(t.effective_from, 'YYYY-MM-DD') AS effective_from
FROM kr_charging_providers p
LEFT JOIN LATERAL (
  SELECT DISTINCT ON (t.charger_type, t.membership_type, t.season, t.tou_band, t.start_hour, t.end_hour)
         t.charger_type, t.membership_type, t.season, t.tou_band, t.start_hour, t.end_hour, t.price_per_kwh, t.effective_from
  FROM kr_charging_tariffs t
  WHERE t.provider_id = p.id
    AND t.effective_from <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Seoul')::date
  ORDER BY t.charger_type, t.membership_type, t.season, t.tou_band, t.start_hour, t.end_hour,
           t.effective_from DESC, t.id DESC
) t ON TRUE
ORDER BY p.code ASC, t.charger_type ASC, t.membership_type ASC, t.season ASC, t.tou_band ASC, t.start_hour ASC
`.trim();
