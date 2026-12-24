import type { SqlStatement } from '../tesla/telemetry/telemetry-sql';

/** Finished sessions that still have no settlement and were not corrected by hand. */
export const LOAD_UNSETTLED_CHARGES_SQL = `
SELECT c.id,
       c.vehicle_id,
       c.started_at,
       c.ended_at,
       c.charge_type,
       c.energy_added_kwh,
       ST_Y(allowed.location::geometry) AS lat,
       ST_X(allowed.location::geometry) AS lng
FROM charges c
LEFT JOIN LATERAL (SELECT c.location WHERE vehicle_location_allowed(c.vehicle_id)) allowed ON TRUE
WHERE c.status = 'COMPLETED'
  AND c.ended_at IS NOT NULL
  AND c.total_cost_krw IS NULL
  AND c.is_cost_manual_override = FALSE
ORDER BY c.ended_at ASC
LIMIT $1
`.trim();

export const LOAD_CHARGE_ENERGY_SAMPLES_SQL = `
SELECT ts, charge_energy_added_kwh
FROM telemetry_samples
WHERE vehicle_id = $1 AND ts >= $2 AND ts <= $3
ORDER BY ts ASC
`.trim();

/** Saved location of the vehicle owner, matched by its own radius. */
export const FIND_USER_LOCATION_SQL = `
SELECT l.id,
       l.name,
       l.provider_id,
       l.custom_price_krw,
       l.use_tou_tariff
FROM user_saved_locations l
JOIN vehicles v ON v.id = $1
JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE l.user_id = a.user_id
  AND ST_DWithin(l.location, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography, l.radius_meters)
ORDER BY l.radius_meters ASC, l.id ASC
LIMIT 1
`.trim();

export const FIND_NEAREST_STATION_SQL = `
SELECT s.id, s.name, s.provider_id, s.charger_type
FROM kr_charging_stations s
WHERE ST_DWithin(s.location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3)
ORDER BY ST_Distance(s.location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) ASC
LIMIT 1
`.trim();

export const LOAD_PROVIDER_SQL = 'SELECT id, code, name_ko FROM kr_charging_providers WHERE id = $1';

/**
 * Season-specific rows win over `ALL`, and the newest effective date wins.
 * Callers collapse the result per TOU band.
 */
export const LOAD_PROVIDER_TARIFFS_SQL = `
SELECT tou_band, start_hour, end_hour, price_per_kwh
FROM kr_charging_tariffs
WHERE provider_id = $1
  AND charger_type = $2
  AND membership_type = $3
  AND season IN ('ALL', $4)
  AND effective_from <= $5::date
ORDER BY (season = $4) DESC, effective_from DESC, id ASC
`.trim();

export function buildSaveSettlementStatement(
  chargeId: string,
  values: {
    energyBilledKwh: number;
    unitPriceKrw: number;
    totalCostKrw: number;
    gasSavingsKrw: number;
    matchedLocationId: string | null;
    matchedProviderId: string | null;
    costBreakdown: Record<string, unknown>;
  },
): SqlStatement {
  return {
    text: `UPDATE charges SET
  energy_billed_kwh = $2,
  unit_price_krw = $3,
  total_cost_krw = $4,
  gas_savings_krw = $5,
  -- The owner may have withdrawn while this was being worked out.
  matched_location_id = CASE WHEN vehicle_location_allowed(vehicle_id) THEN $6::uuid END,
  matched_provider_id = $7,
  cost_breakdown = $8::jsonb
WHERE id = $1
  AND total_cost_krw IS NULL
  AND is_cost_manual_override = FALSE`,
    values: [
      chargeId,
      values.energyBilledKwh,
      values.unitPriceKrw,
      values.totalCostKrw,
      values.gasSavingsKrw,
      values.matchedLocationId,
      values.matchedProviderId,
      JSON.stringify(values.costBreakdown),
    ],
  };
}
