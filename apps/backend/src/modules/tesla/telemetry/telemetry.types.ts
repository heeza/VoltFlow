export type VehicleSleepState = 'ASLEEP' | 'ONLINE_IDLE' | 'DRIVING' | 'CHARGING' | 'SERVICE_MODE';
export type Gear = 'P' | 'R' | 'N' | 'D';
export type ChargeType = 'AC_SLOW' | 'DC_FAST';

export interface ParsedSample {
  ts: string;
  gear: Gear | null;
  chargeState: string | null;
  batteryLevel: number | null;
  usableBatteryLevel: number | null;
  estRangeKm: number | null;
  idealRangeKm: number | null;
  odometerKm: number | null;
  speedKph: number | null;
  chargerPowerKw: number | null;
  chargeEnergyAddedKwh: number | null;
  insideTempC: number | null;
  outsideTempC: number | null;
  sentryMode: boolean | null;
  locked: boolean | null;
  serviceMode: boolean | null;
  lat: number | null;
  lng: number | null;
  /** Where the car's navigation is set to go. Not stored. */
  destination: { lat: number; lng: number; name: string | null } | null;
  dcCharging: boolean;
  rawExtra: Record<string, unknown>;
}

export interface TelemetryRow {
  vehicleId: string;
  ts: string;
  batteryLevel: number | null;
  usableBatteryLevel: number | null;
  estRangeKm: number | null;
  idealRangeKm: number | null;
  odometerKm: number | null;
  speedKph: number | null;
  gear: Gear | null;
  chargeState: string | null;
  chargerPowerKw: number | null;
  chargeEnergyAddedKwh: number | null;
  insideTempC: number | null;
  outsideTempC: number | null;
  sentryMode: boolean | null;
  locked: boolean | null;
  serviceMode: boolean | null;
  lat: number | null;
  lng: number | null;
  rawExtra: Record<string, unknown>;
}

export interface DriveSession {
  id: string;
  startedAt: string;
  startOdometerKm: number | null;
  startSoc: number | null;
  startLat: number | null;
  startLng: number | null;
  pendingParkSince: string | null;
  outsideTempSumC: number;
  outsideTempSamples: number;
  lastOdometerKm: number | null;
  lastSoc: number | null;
  lastLat: number | null;
  lastLng: number | null;
}

export interface ChargeSession {
  id: string;
  startedAt: string;
  startSoc: number | null;
  maxPowerKw: number | null;
  energyAddedKwh: number | null;
  lat: number | null;
  lng: number | null;
  chargeType: ChargeType;
  lastSoc: number | null;
}

export interface SessionSnapshot {
  currentState: VehicleSleepState;
  drive?: DriveSession;
  charge?: ChargeSession;
}

/**
 * Last known signal values. A session can start on a partial record (for
 * example a Gear-only update), so the reducer seeds the missing metrics from
 * what the vehicle already reported instead of leaving them null forever.
 */
export interface SessionSeed {
  odometerKm?: number | null;
  batteryLevel?: number | null;
  lat?: number | null;
  lng?: number | null;
}

export type SessionEffect =
  | { type: 'start_drive'; drive: DriveSession }
  | {
      type: 'complete_drive';
      drive: DriveSession;
      endedAt: string;
      distanceKm: number | null;
      endSoc: number | null;
      endOdometerKm: number | null;
      avgOutsideTempC: number | null;
      endLat: number | null;
      endLng: number | null;
    }
  | { type: 'start_charge'; charge: ChargeSession }
  /** The charger turned out to be a fast one, or the place became known, after the session opened. */
  | { type: 'update_charge'; charge: ChargeSession }
  | {
      type: 'complete_charge';
      charge: ChargeSession;
      endedAt: string;
      endSoc: number | null;
      energyAddedKwh: number | null;
    }
  | { type: 'update_vehicle_state'; state: VehicleSleepState; seenAt: string };

export interface VehicleCacheSnapshot {
  vehicleId: string;
  state: VehicleSleepState;
  batteryLevel: number | null;
  odometerKm: number | null;
  chargeState: string | null;
  gear: Gear | null;
  locked: boolean | null;
  sentryMode: boolean | null;
  serviceMode: boolean | null;
  lat: number | null;
  lng: number | null;
  /** Optional: snapshots cached before these were added do not carry them. */
  estRangeKm?: number | null;
  idealRangeKm?: number | null;
  insideTempC?: number | null;
  outsideTempC?: number | null;
  seenAt: string;
}

export function vehicleStateCacheKey(vehicleRef: string): string {
  return `vehicle:state:${vehicleRef}`;
}

/** Keep the last known value when a record does not include that signal. */
export function mergeVehicleCache(
  previous: VehicleCacheSnapshot | null,
  update: VehicleCacheSnapshot,
): VehicleCacheSnapshot {
  if (!previous || previous.vehicleId !== update.vehicleId) return update;
  const hasLocation = update.lat != null && update.lng != null;
  return {
    vehicleId: update.vehicleId,
    state: update.state,
    seenAt: update.seenAt,
    batteryLevel: update.batteryLevel ?? previous.batteryLevel,
    odometerKm: update.odometerKm ?? previous.odometerKm,
    chargeState: update.chargeState ?? previous.chargeState,
    gear: update.gear ?? previous.gear,
    locked: update.locked ?? previous.locked,
    sentryMode: update.sentryMode ?? previous.sentryMode,
    serviceMode: update.serviceMode ?? previous.serviceMode,
    lat: hasLocation ? update.lat : previous.lat,
    lng: hasLocation ? update.lng : previous.lng,
    estRangeKm: update.estRangeKm ?? previous.estRangeKm ?? null,
    idealRangeKm: update.idealRangeKm ?? previous.idealRangeKm ?? null,
    insideTempC: update.insideTempC ?? previous.insideTempC ?? null,
    outsideTempC: update.outsideTempC ?? previous.outsideTempC ?? null,
  };
}

export function toTelemetryRow(vehicleId: string, sample: ParsedSample): TelemetryRow {
  return {
    vehicleId,
    ts: sample.ts,
    batteryLevel: sample.batteryLevel,
    usableBatteryLevel: sample.usableBatteryLevel,
    estRangeKm: sample.estRangeKm,
    idealRangeKm: sample.idealRangeKm,
    odometerKm: sample.odometerKm,
    speedKph: sample.speedKph,
    gear: sample.gear,
    chargeState: sample.chargeState,
    chargerPowerKw: sample.chargerPowerKw,
    chargeEnergyAddedKwh: sample.chargeEnergyAddedKwh,
    insideTempC: sample.insideTempC,
    outsideTempC: sample.outsideTempC,
    sentryMode: sample.sentryMode,
    locked: sample.locked,
    serviceMode: sample.serviceMode,
    lat: sample.lat,
    lng: sample.lng,
    rawExtra: sample.rawExtra,
  };
}
