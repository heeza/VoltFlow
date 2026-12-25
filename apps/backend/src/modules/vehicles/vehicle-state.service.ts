import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import type { VehicleCacheSnapshot, VehicleSleepState } from '../tesla/telemetry/telemetry.types';
import { LIST_USER_VEHICLES_SQL, LOAD_LAST_KNOWN_SIGNALS_SQL, LOAD_VEHICLE_SQL, SET_MODEL_Y_VARIANT_SQL } from './vehicles-sql';
import { VEHICLE_STATE_READER } from './vehicles.tokens';

const SIGNAL_LOOKBACK_MS = 30 * 86_400_000;
const SLEEP_STATES: readonly VehicleSleepState[] = ['ASLEEP', 'ONLINE_IDLE', 'DRIVING', 'CHARGING', 'SERVICE_MODE'];

/** Reads the Redis snapshot the telemetry worker keeps (keyed by VIN). */
export interface VehicleStateReader {
  get(vehicleRef: string): Promise<VehicleCacheSnapshot | null>;
}

export interface VehicleSummary {
  id: string;
  vin: string;
  displayName: string | null;
  modelCode: string | null;
  trimBadging: string | null;
  modelYear: number | null;
  batteryCapacityKwh: number | null;
  virtualKeyPaired: boolean;
  telemetryEnabled: boolean;
  supportsBle: boolean;
  bleLocalName: string | null;
  state: VehicleSleepState;
  lastSeenAt: string | null;
}

export interface VehicleStateView {
  vehicleId: string;
  displayName: string | null;
  state: VehicleSleepState;
  lastSeenAt: string | null;
  minutesSinceSeen: number | null;
  /** Sleep Guard: this read never wakes the car. */
  sleepGuard: { active: boolean; wakeUpTriggered: false };
  source: 'cache' | 'database';
  batteryLevel: number | null;
  estRangeKm: number | null;
  idealRangeKm: number | null;
  odometerKm: number | null;
  chargeState: string | null;
  gear: string | null;
  locked: boolean | null;
  sentryMode: boolean | null;
  serviceMode: boolean | null;
  insideTempC: number | null;
  outsideTempC: number | null;
  location: { lat: number; lng: number } | null;
  bleLocalName: string | null;
}

@Injectable()
export class VehicleStateService {
  clock: () => number = () => Date.now();

  constructor(
    @Inject(POSTGRES_POOL) private readonly pool: Pool | null,
    @Inject(VEHICLE_STATE_READER) private readonly cache: VehicleStateReader,
  ) {}

  async listForUser(userId: string): Promise<VehicleSummary[]> {
    if (!this.pool) return [];
    const result = await this.pool.query(LIST_USER_VEHICLES_SQL, [userId]);
    return result.rows.map((row) => ({
      id: String(row.id),
      vin: String(row.vin),
      displayName: str(row.display_name),
      modelCode: str(row.model_code),
      trimBadging: str(row.trim_badging),
      modelYear: num(row.model_year),
      batteryCapacityKwh: num(row.battery_capacity_kwh),
      virtualKeyPaired: row.virtual_key_paired === true,
      telemetryEnabled: row.telemetry_enabled === true,
      supportsBle: row.supports_ble === true,
      bleLocalName: str(row.ble_local_name),
      state: sleepState(row.current_state),
      lastSeenAt: iso(row.last_seen_at),
    }));
  }

  /** False when the car is not a Model Y. */
  async setModelYVariant(vehicleId: string, modelCode: string): Promise<boolean> {
    if (!this.pool) return false;
    return (await this.pool.query(SET_MODEL_Y_VARIANT_SQL, [vehicleId, modelCode])).rows.length > 0;
  }

  /** Null when the vehicle row does not exist. Ownership is checked by VehicleOwnerGuard first. */
  async stateOf(vehicleId: string): Promise<VehicleStateView | null> {
    if (!this.pool) return null;
    const found = await this.pool.query(LOAD_VEHICLE_SQL, [vehicleId]);
    const vehicle = found.rows[0];
    if (!vehicle) return null;
    const cached = await this.safeCacheRead(String(vehicle.vin));
    return cached ? this.fromCache(vehicle, cached) : this.fromDatabase(vehicle);
  }

  private async safeCacheRead(vin: string): Promise<VehicleCacheSnapshot | null> {
    try {
      return await this.cache.get(vin);
    } catch {
      return null;
    }
  }

  private fromCache(vehicle: Record<string, unknown>, cached: VehicleCacheSnapshot): VehicleStateView {
    return {
      ...this.base(vehicle, cached.state, cached.seenAt, 'cache'),
      batteryLevel: cached.batteryLevel,
      odometerKm: cached.odometerKm,
      chargeState: cached.chargeState,
      gear: cached.gear,
      locked: cached.locked,
      sentryMode: cached.sentryMode,
      serviceMode: cached.serviceMode,
      estRangeKm: cached.estRangeKm ?? null,
      idealRangeKm: cached.idealRangeKm ?? null,
      insideTempC: cached.insideTempC ?? null,
      outsideTempC: cached.outsideTempC ?? null,
      location: vehicle.location_allowed === true && cached.lat != null && cached.lng != null ? { lat: cached.lat, lng: cached.lng } : null,
    };
  }

  private async fromDatabase(vehicle: Record<string, unknown>): Promise<VehicleStateView> {
    const since = new Date(this.clock() - SIGNAL_LOOKBACK_MS).toISOString();
    const signals = (await this.pool!.query(LOAD_LAST_KNOWN_SIGNALS_SQL, [vehicle.id, since])).rows[0] ?? {};
    return {
      ...this.base(vehicle, sleepState(vehicle.current_state), iso(vehicle.last_seen_at), 'database'),
      batteryLevel: num(signals.battery_level),
      estRangeKm: num(signals.est_range_km),
      idealRangeKm: num(signals.ideal_range_km),
      odometerKm: num(signals.odometer_km),
      chargeState: str(signals.charge_state),
      gear: str(signals.gear),
      locked: bool(signals.locked),
      sentryMode: bool(signals.sentry_mode),
      serviceMode: bool(signals.service_mode),
      insideTempC: num(signals.inside_temp_c),
      outsideTempC: num(signals.outside_temp_c),
      location: vehicle.location_allowed === true ? latLng(signals.lat_lng) : null,
    };
  }

  private base(vehicle: Record<string, unknown>, state: VehicleSleepState, seenAt: string | null, source: 'cache' | 'database') {
    const seenMs = seenAt ? Date.parse(seenAt) : NaN;
    return {
      vehicleId: String(vehicle.id),
      displayName: str(vehicle.display_name),
      state,
      lastSeenAt: seenAt,
      minutesSinceSeen: Number.isFinite(seenMs) ? Math.max(0, Math.floor((this.clock() - seenMs) / 60_000)) : null,
      sleepGuard: { active: state === 'ASLEEP', wakeUpTriggered: false as const },
      source,
      batteryLevel: null,
      estRangeKm: null,
      idealRangeKm: null,
      odometerKm: null,
      chargeState: null,
      gear: null,
      locked: null,
      sentryMode: null,
      serviceMode: null,
      insideTempC: null,
      outsideTempC: null,
      location: null,
      bleLocalName: str(vehicle.ble_local_name),
    };
  }
}

function sleepState(value: unknown): VehicleSleepState {
  return SLEEP_STATES.includes(value as VehicleSleepState) ? (value as VehicleSleepState) : 'ASLEEP';
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function num(value: unknown): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function bool(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function iso(value: unknown): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function latLng(value: unknown): { lat: number; lng: number } | null {
  if (typeof value !== 'string') return null;
  const [lat, lng] = value.split(',').map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}
