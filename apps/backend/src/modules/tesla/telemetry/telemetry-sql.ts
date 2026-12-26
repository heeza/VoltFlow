import type { AlertEventInput } from './alerts-record.mapper';
import type { SessionEffect, TelemetryRow } from './telemetry.types';

export interface SqlStatement {
  text: string;
  values: unknown[];
}

const SAMPLE_COLUMNS = 20;

export function buildTelemetryInsert(rows: TelemetryRow[]): SqlStatement {
  if (rows.length === 0) throw new Error('telemetry_insert_empty');
  const values: unknown[] = [];
  const tuples = rows.map((row, index) => {
    const base = index * SAMPLE_COLUMNS;
    values.push(
      row.ts,
      row.vehicleId,
      row.batteryLevel,
      row.usableBatteryLevel,
      row.estRangeKm,
      row.idealRangeKm,
      row.odometerKm,
      row.speedKph,
      row.gear,
      row.chargeState,
      row.chargerPowerKw,
      row.chargeEnergyAddedKwh,
      row.insideTempC,
      row.outsideTempC,
      row.sentryMode,
      row.locked,
      row.serviceMode,
      row.lat,
      row.lng,
      JSON.stringify(row.rawExtra),
    );
    const p = (offset: number) => `$${base + offset}`;
    return `(${p(1)}, ${p(2)}, ${p(3)}, ${p(4)}, ${p(5)}, ${p(6)}, ${p(7)}, ${p(8)}, ${p(9)}, ${p(10)}, ${p(11)}, ${p(12)}, ${p(13)}, ${p(14)}, ${p(15)}, ${p(16)}, ${p(17)}, CASE WHEN ${p(18)}::float8 IS NULL OR ${p(19)}::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(${p(19)}::float8, ${p(18)}::float8), 4326)::geography END, ${p(20)}::jsonb)`;
  });
  return {
    text: `INSERT INTO telemetry_samples (
  ts, vehicle_id, battery_level, usable_battery_level, est_range_km, ideal_range_km,
  odometer_km, speed_kph, gear, charge_state, charger_power_kw, charge_energy_added_kwh,
  inside_temp_c, outside_temp_c, sentry_mode, locked, service_mode, location, raw_extra
) VALUES ${tuples.join(', ')}`,
    values,
  };
}

export function buildSessionStatement(vehicleId: string, effect: SessionEffect): SqlStatement | null {
  if (effect.type === 'start_drive') {
    return {
      text: `INSERT INTO drives (
  id, vehicle_id, started_at, start_odometer_km, start_soc, start_location, status
) VALUES (
  $1, $2, $3, $4, $5,
  CASE WHEN $6::float8 IS NULL OR $7::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($7::float8, $6::float8), 4326)::geography END,
  'IN_PROGRESS'
)`,
      values: [
        effect.drive.id,
        vehicleId,
        effect.drive.startedAt,
        effect.drive.startOdometerKm,
        effect.drive.startSoc,
        effect.drive.startLat,
        effect.drive.startLng,
      ],
    };
  }
  if (effect.type === 'complete_drive') {
    return {
      text: `UPDATE drives SET
  ended_at = $2,
  end_odometer_km = $3,
  distance_km = $4,
  end_soc = $5,
  avg_outside_temp_c = $6,
  end_location = CASE WHEN $7::float8 IS NULL OR $8::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($8::float8, $7::float8), 4326)::geography END,
  status = 'COMPLETED'
WHERE id = $1 AND status = 'IN_PROGRESS'`,
      values: [
        effect.drive.id,
        effect.endedAt,
        effect.endOdometerKm,
        effect.distanceKm,
        effect.endSoc,
        effect.avgOutsideTempC,
        effect.endLat,
        effect.endLng,
      ],
    };
  }
  if (effect.type === 'start_charge') {
    return {
      text: `INSERT INTO charges (
  id, vehicle_id, started_at, start_soc, max_power_kw, energy_added_kwh, charge_type, location, status
) VALUES (
  $1, $2, $3, $4, $5, $6, $7,
  CASE WHEN $8::float8 IS NULL OR $9::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($9::float8, $8::float8), 4326)::geography END,
  'IN_PROGRESS'
)`,
      values: [
        effect.charge.id,
        vehicleId,
        effect.charge.startedAt,
        effect.charge.startSoc,
        effect.charge.maxPowerKw,
        effect.charge.energyAddedKwh,
        effect.charge.chargeType,
        effect.charge.lat,
        effect.charge.lng,
      ],
    };
  }
  if (effect.type === 'update_charge') {
    return {
      text: `UPDATE charges SET
  charge_type = $2,
  location = COALESCE(location,
    CASE WHEN $3::float8 IS NULL OR $4::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($4::float8, $3::float8), 4326)::geography END)
WHERE id = $1 AND status = 'IN_PROGRESS'`,
      values: [effect.charge.id, effect.charge.chargeType, effect.charge.lat, effect.charge.lng],
    };
  }
  if (effect.type === 'complete_charge') {
    return {
      text: `UPDATE charges SET
  ended_at = $2,
  end_soc = $3,
  energy_added_kwh = $4,
  max_power_kw = $5,
  charge_type = $6,
  status = 'COMPLETED'
WHERE id = $1 AND status = 'IN_PROGRESS'`,
      values: [
        effect.charge.id,
        effect.endedAt,
        effect.endSoc,
        effect.energyAddedKwh,
        effect.charge.maxPowerKw,
        effect.charge.chargeType,
      ],
    };
  }
  return {
    text: `UPDATE vehicles
SET current_state = $2, last_seen_at = $3, telemetry_enabled = TRUE
WHERE id = $1`,
    values: [vehicleId, effect.state, effect.seenAt],
  };
}

export const FIND_VEHICLE_BY_REF_SQL = 'SELECT id FROM vehicles WHERE vin = $1';
export const FIND_VEHICLES_BY_REFS_SQL = 'SELECT id, vin FROM vehicles WHERE vin = ANY($1)';

/**
 * One row per alert occurrence. `uq_alert_events_dedupe` (infra/db/init/02-tesla-live.sql)
 * makes the re-sent "recent alerts" collection idempotent and lets an alert that
 * later reports `ended_at` update the row it already created. An identical re-send
 * (or a repeated worker tick) writes nothing.
 */
export function buildAlertUpsert(vehicleId: string, event: AlertEventInput): SqlStatement {
  return {
    text: `INSERT INTO alert_events (
  vehicle_id, alert_type, severity, title, body, metadata, created_at
) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
ON CONFLICT (vehicle_id, (metadata->>'dedupe_key')) DO UPDATE SET
  severity = EXCLUDED.severity,
  title = EXCLUDED.title,
  body = EXCLUDED.body,
  metadata = EXCLUDED.metadata
WHERE (alert_events.severity, alert_events.title, alert_events.body, alert_events.metadata)
  IS DISTINCT FROM (EXCLUDED.severity, EXCLUDED.title, EXCLUDED.body, EXCLUDED.metadata)`,
    values: [
      vehicleId,
      event.alertType,
      event.severity,
      event.title,
      event.body,
      JSON.stringify(event.metadata),
      event.createdAt,
    ],
  };
}

export const LOAD_OPEN_DRIVE_SQL = `
SELECT id, started_at, start_odometer_km, start_soc,
       ST_Y(start_location::geometry) AS start_lat,
       ST_X(start_location::geometry) AS start_lng
FROM drives
WHERE vehicle_id = $1 AND status = 'IN_PROGRESS'
ORDER BY started_at DESC
LIMIT 1
`.trim();

export const LOAD_OPEN_CHARGE_SQL = `
SELECT id, started_at, start_soc, energy_added_kwh, max_power_kw, charge_type,
       ST_Y(location::geometry) AS lat,
       ST_X(location::geometry) AS lng
FROM charges
WHERE vehicle_id = $1 AND status = 'IN_PROGRESS'
ORDER BY started_at DESC
LIMIT 1
`.trim();

export const LOAD_VEHICLE_STATE_SQL = 'SELECT current_state FROM vehicles WHERE id = $1';

export const LOCK_LOCATION_ALLOWED_SQL = `
SELECT v.id FROM vehicles v
JOIN tesla_accounts a ON a.id = v.tesla_account_id
JOIN users u ON u.id = a.user_id
WHERE v.id = ANY($1::uuid[]) AND u.location_consent = 'AGREED'
ORDER BY u.id, v.id
FOR SHARE OF u
`.trim();
