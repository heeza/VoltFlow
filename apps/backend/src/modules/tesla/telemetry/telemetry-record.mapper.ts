import { MILES_TO_KM } from '../tesla.constants';
import type { Gear, ParsedSample } from './telemetry.types';

export type ParseResult =
  | { ok: true; vehicleRef: string; sample: ParsedSample; signals: number }
  | { ok: false; reason: 'invalid_payload' | 'vehicle_ref_missing' };

export function parseFleetTelemetryPayload(
  payload: string,
  options: { distanceUnit: 'miles' | 'km' },
): ParseResult {
  const record = decodeTelemetryRecord(payload);
  if (!record) return { ok: false, reason: 'invalid_payload' };

  const vehicleRef = readVehicleRef(record);
  if (!vehicleRef) return { ok: false, reason: 'vehicle_ref_missing' };
  const ts = readTimestamp(record.createdAt ?? record.timestamp ?? record.ts);
  if (!ts) return { ok: false, reason: 'invalid_payload' };

  const fields = new Map<string, unknown>();
  if (Array.isArray(record.data)) {
    for (const item of record.data) {
      const datum = asRecord(item);
      if (!datum || typeof datum.key !== 'string') continue;
      const value = datum.value;
      if (asRecord(value)?.invalid === true) continue;
      fields.set(datum.key, unwrapValue(value));
    }
  } else {
    for (const [key, value] of Object.entries(record)) {
      if (key === 'vin' || key === 'createdAt' || key === 'timestamp' || key === 'isResend' || key === 'data') continue;
      fields.set(key, unwrapValue(value));
    }
  }

  const toKm = (value: number | null) => convertDistance(value, options.distanceUnit);
  const batteryLevel = roundInt(readNumber(fields.get('BatteryLevel')));
  const soc = roundInt(readNumber(fields.get('Soc')));
  const acPower = readNumber(fields.get('ACChargingPower'));
  const dcPower = readNumber(fields.get('DCChargingPower'));
  const acEnergy = readNumber(fields.get('ACChargingEnergyIn'));
  const dcEnergy = readNumber(fields.get('DCChargingEnergyIn'));
  const location = readLocation(fields.get('Location'));
  const destination = readLocation(fields.get('DestinationLocation'));
  const destinationName = fields.get('DestinationName');
  const dcCharging = (dcPower ?? 0) > 0 || (dcEnergy ?? 0) > 0 || readBool(fields.get('FastChargerPresent')) === true;

  const rawExtra: Record<string, unknown> = {};
  const rated = toKm(readNumber(fields.get('RatedRange')));
  if (rated != null) rawExtra.rated_range_km = roundTo(rated, 2);
  copyExtra(rawExtra, 'tpms_fl', readNumber(fields.get('TpmsPressureFl')));
  copyExtra(rawExtra, 'tpms_fr', readNumber(fields.get('TpmsPressureFr')));
  copyExtra(rawExtra, 'tpms_rl', readNumber(fields.get('TpmsPressureRl')));
  copyExtra(rawExtra, 'tpms_rr', readNumber(fields.get('TpmsPressureRr')));
  copyExtra(rawExtra, 'charge_limit_soc', readNumber(fields.get('ChargeLimitSoc')));
  copyExtra(rawExtra, 'charger_voltage', readNumber(fields.get('ChargerVoltage')));
  copyExtra(rawExtra, 'seat_heater_left', readNumber(fields.get('SeatHeaterLeft')));
  copyExtra(rawExtra, 'hvac_power', fields.get('HvacPower'));
  copyExtra(rawExtra, 'defrost_mode', fields.get('DefrostMode'));
  copyExtra(rawExtra, 'charge_port_door_open', readBool(fields.get('ChargePortDoorOpen')));
  copyExtra(rawExtra, 'door_state', fields.get('DoorState'));
  if (record.isResend === true || record.is_resend === true) rawExtra.is_resend = true;

  const sample: ParsedSample = {
    ts,
    gear: normalizeGear(fields.get('Gear')),
    chargeState: normalizeChargeState(fields.get('DetailedChargeState') ?? fields.get('ChargeState')),
    batteryLevel: batteryLevel ?? soc,
    usableBatteryLevel: soc,
    estRangeKm: roundNullable(toKm(readNumber(fields.get('EstBatteryRange'))), 2),
    idealRangeKm: roundNullable(toKm(readNumber(fields.get('IdealBatteryRange'))), 2),
    odometerKm: roundNullable(toKm(readNumber(fields.get('Odometer'))), 2),
    speedKph: roundNullable(toKm(readNumber(fields.get('VehicleSpeed'))), 1),
    chargerPowerKw: roundNullable(activeNumber(dcPower, acPower), 2),
    chargeEnergyAddedKwh: roundNullable(activeNumber(dcEnergy, acEnergy), 3),
    insideTempC: roundNullable(readNumber(fields.get('InsideTemp')), 1),
    outsideTempC: roundNullable(readNumber(fields.get('OutsideTemp')), 1),
    sentryMode: readBool(fields.get('SentryMode')),
    locked: readBool(fields.get('Locked')),
    serviceMode: readBool(fields.get('ServiceMode')),
    lat: location?.lat ?? null,
    lng: location?.lng ?? null,
    // A car without a destination may send zeros.
    destination: destination && (destination.lat !== 0 || destination.lng !== 0)
      ? { ...destination, name: typeof destinationName === 'string' && destinationName.trim() ? destinationName.trim().slice(0, 100) : null }
      : null,
    dcCharging,
    rawExtra,
  };
  // Tesla bills every field sent, an invalid one included.
  return { ok: true, vehicleRef, sample, signals: Array.isArray(record.data) ? record.data.length : fields.size };
}

export function parseTeslaLocationString(input: string): { lat: number; lng: number } | null {
  const match = input.match(/^\(\s*([+-]?\d+(?:\.\d+)?)\s*([NS])\s*,\s*([+-]?\d+(?:\.\d+)?)\s*([EW])\s*\)$/i);
  if (!match) return null;
  let lat = Number(match[1]);
  let lng = Number(match[3]);
  if (match[2].toUpperCase() === 'S') lat = -Math.abs(lat);
  if (match[2].toUpperCase() === 'N') lat = Math.abs(lat);
  if (match[4].toUpperCase() === 'W') lng = -Math.abs(lng);
  if (match[4].toUpperCase() === 'E') lng = Math.abs(lng);
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/** Size, shape and JSON guards shared by every telemetry record parser. */
export function decodeTelemetryRecord(payload: string): Record<string, unknown> | null {
  if (!payload || payload.length > 1_000_000) return null;
  const trimmed = payload.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  return asRecord(parsed);
}

export function readVehicleRef(record: Record<string, unknown>): string | null {
  const value = record.vin ?? record.vehicleRef;
  if (typeof value !== 'string') return null;
  const ref = value.trim();
  if (!ref || ref.length > 64 || /\s/.test(ref)) return null;
  return ref;
}

export function readTimestamp(value: unknown): string | null {
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value > 10_000_000_000 ? value : value * 1000;
    return new Date(ms).toISOString();
  }
  const record = asRecord(value);
  if (record && (typeof record.seconds === 'number' || typeof record.seconds === 'string')) {
    const seconds = Number(record.seconds);
    const nanos = Number(record.nanos ?? 0);
    if (!Number.isFinite(seconds)) return null;
    return new Date(seconds * 1000 + nanos / 1_000_000).toISOString();
  }
  return null;
}

function unwrapValue(value: unknown): unknown {
  if (typeof value !== 'object' || value == null || Array.isArray(value)) return value;
  const record = value as Record<string, unknown>;
  if ('locationValue' in record || 'location_value' in record) return record.locationValue ?? record.location_value;
  const preferred = [
    'stringValue',
    'string_value',
    'intValue',
    'int_value',
    'longValue',
    'long_value',
    'floatValue',
    'float_value',
    'doubleValue',
    'double_value',
    'booleanValue',
    'boolean_value',
    'shiftStateValue',
    'shift_state_value',
    'chargingValue',
    'charging_value',
    'detailedChargeStateValue',
    'sentryModeStateValue',
    'sentry_mode_state_value',
  ];
  for (const key of preferred) {
    if (record[key] !== undefined) return record[key];
  }
  const keys = Object.keys(record).filter((key) => key !== 'invalid');
  if (keys.length === 1) return record[keys[0]];
  return record;
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function readBool(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value !== 'string') return null;
  const upper = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (['TRUE', '1', 'ON', 'YES'].includes(upper)) return true;
  if (['FALSE', '0', 'OFF', 'NO'].includes(upper)) return false;
  if (upper.includes('SENTRYMODESTATEOFF') || upper === 'SENTRYMODESTATEUNKNOWN') return false;
  if (upper.startsWith('SENTRYMODESTATE')) return true;
  return null;
}

function readLocation(value: unknown): { lat: number; lng: number } | null {
  if (typeof value === 'string') return parseTeslaLocationString(value.trim());
  const record = asRecord(value);
  if (!record) return null;
  const lat = readNumber(record.latitude ?? record.lat);
  const lng = readNumber(record.longitude ?? record.lng);
  if (lat == null || lng == null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function normalizeGear(value: unknown): Gear | null {
  if (typeof value !== 'string') return null;
  const upper = value.toUpperCase().replace(/[^A-Z]/g, '');
  const gears: Record<string, Gear> = {
    P: 'P',
    R: 'R',
    N: 'N',
    D: 'D',
    PARK: 'P',
    REVERSE: 'R',
    NEUTRAL: 'N',
    DRIVE: 'D',
    SHIFTSTATEP: 'P',
    SHIFTSTATER: 'R',
    SHIFTSTATEN: 'N',
    SHIFTSTATED: 'D',
  };
  return gears[upper] ?? null;
}

function normalizeChargeState(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const upper = value.toUpperCase().replace(/[^A-Z]/g, '');
  if (upper.includes('DISCONNECT')) return 'Disconnected';
  if (upper.includes('NOPOWER')) return 'NoPower';
  if (upper.includes('COMPLETE')) return 'Complete';
  if (upper.includes('START')) return 'Starting';
  if (upper.includes('STOP')) return 'Stopped';
  if (upper.includes('CHARGING')) return 'Charging';
  return null;
}

function convertDistance(value: number | null, unit: 'miles' | 'km'): number | null {
  if (value == null) return null;
  return unit === 'miles' ? value * MILES_TO_KM : value;
}

function activeNumber(primary: number | null, secondary: number | null): number | null {
  if (primary != null && primary > 0) return primary;
  if (secondary != null) return secondary;
  return primary;
}

function roundInt(value: number | null): number | null {
  if (value == null) return null;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function roundNullable(value: number | null, digits: number): number | null {
  if (value == null) return null;
  return roundTo(value, digits);
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function copyExtra(target: Record<string, unknown>, key: string, value: unknown): void {
  if (value == null) return;
  target[key] = value;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
