import { PARK_END_HOLD_MS } from '../tesla.constants';
import type {
  ChargeSession,
  DriveSession,
  ParsedSample,
  SessionEffect,
  SessionSeed,
  SessionSnapshot,
  VehicleSleepState,
} from './telemetry.types';

/**
 * Drive / charge session reducer from docs/02 §3.2.
 * A drive ends only after the gear stays in P for two minutes.
 * Charge energy is the latest session total reported by the car, not a sum of samples.
 */
export function reduceSession(
  prev: SessionSnapshot,
  sample: ParsedSample,
  ids: { driveId: string; chargeId: string },
  seed?: SessionSeed | null,
): { next: SessionSnapshot; effects: SessionEffect[] } {
  const effects: SessionEffect[] = [];
  let drive = prev.drive ? { ...prev.drive } : undefined;
  let charge = prev.charge ? { ...prev.charge } : undefined;
  // A session can open on a Gear-only or ChargeState-only record, so fall back
  // to the last known values instead of starting the session with nulls.
  const startOdometerKm = sample.odometerKm ?? seed?.odometerKm ?? null;
  const startSoc = sample.batteryLevel ?? seed?.batteryLevel ?? null;
  const startLat = sample.lat ?? seed?.lat ?? null;
  const startLng = sample.lng ?? seed?.lng ?? null;
  const driving = sample.gear === 'D' || sample.gear === 'R';
  const parked = sample.gear === 'P';
  const chargingNow = sample.chargeState === 'Charging' || sample.chargeState === 'Starting';
  const chargeDone =
    sample.chargeState === 'Complete' ||
    sample.chargeState === 'Disconnected' ||
    sample.chargeState === 'Stopped' ||
    sample.chargeState === 'NoPower';

  if (driving && !drive) {
    drive = {
      id: ids.driveId,
      startedAt: sample.ts,
      startOdometerKm,
      startSoc,
      startLat,
      startLng,
      pendingParkSince: null,
      outsideTempSumC: 0,
      outsideTempSamples: 0,
      lastOdometerKm: startOdometerKm,
      lastSoc: startSoc,
      lastLat: startLat,
      lastLng: startLng,
    };
    effects.push({ type: 'start_drive', drive: { ...drive } });
  }

  if (drive) {
    if (sample.odometerKm != null) drive.lastOdometerKm = sample.odometerKm;
    if (sample.batteryLevel != null) drive.lastSoc = sample.batteryLevel;
    if (sample.lat != null && sample.lng != null) {
      drive.lastLat = sample.lat;
      drive.lastLng = sample.lng;
    }
    if (sample.outsideTempC != null) {
      drive.outsideTempSumC += sample.outsideTempC;
      drive.outsideTempSamples += 1;
    }
    if (parked) {
      if (!drive.pendingParkSince) drive.pendingParkSince = sample.ts;
    } else if (sample.gear != null) {
      drive.pendingParkSince = null;
    }
    // A later sample can omit Gear. The hold still ends once two minutes have passed.
    if (drive.pendingParkSince && elapsedMs(drive.pendingParkSince, sample.ts) >= PARK_END_HOLD_MS) {
      effects.push(completeDrive(drive, sample.ts));
      drive = undefined;
    }
  }

  if (chargingNow && !charge) {
    charge = {
      id: ids.chargeId,
      startedAt: sample.ts,
      startSoc,
      maxPowerKw: sample.chargerPowerKw,
      energyAddedKwh: sample.chargeEnergyAddedKwh,
      lat: startLat,
      lng: startLng,
      chargeType: sample.dcCharging ? 'DC_FAST' : 'AC_SLOW',
      lastSoc: startSoc,
    };
    effects.push({ type: 'start_charge', charge: { ...charge } });
  }

  if (charge && !chargeDone) {
    const { chargeType, lat } = charge;
    if (sample.chargerPowerKw != null) {
      charge.maxPowerKw =
        charge.maxPowerKw == null ? sample.chargerPowerKw : Math.max(charge.maxPowerKw, sample.chargerPowerKw);
    }
    if (sample.chargeEnergyAddedKwh != null) charge.energyAddedKwh = sample.chargeEnergyAddedKwh;
    if (sample.batteryLevel != null) charge.lastSoc = sample.batteryLevel;
    if (sample.dcCharging) charge.chargeType = 'DC_FAST';
    if (charge.lat == null && sample.lat != null && sample.lng != null) {
      charge.lat = sample.lat;
      charge.lng = sample.lng;
    }
    if (prev.charge && (charge.chargeType !== chargeType || charge.lat !== lat)) {
      effects.push({ type: 'update_charge', charge: { ...charge } });
    }
  }

  if (charge && chargeDone) {
    if (sample.chargeEnergyAddedKwh != null) charge.energyAddedKwh = sample.chargeEnergyAddedKwh;
    if (sample.batteryLevel != null) charge.lastSoc = sample.batteryLevel;
    effects.push({
      type: 'complete_charge',
      charge: { ...charge },
      endedAt: sample.ts,
      endSoc: charge.lastSoc,
      energyAddedKwh: charge.energyAddedKwh,
    });
    charge = undefined;
  }

  const currentState = resolveState(sample, driving, chargingNow, charge, drive, prev.currentState, Boolean(prev.drive) && !drive);
  effects.push({ type: 'update_vehicle_state', state: currentState, seenAt: sample.ts });
  return { next: { currentState, drive, charge }, effects };
}

/**
 * Close a drive that has already been in P for two minutes when no newer sample arrived.
 * Returns null when the hold is still running or there is no hold.
 */
export function expireParkHold(
  snapshot: SessionSnapshot,
  nowIso: string,
): { next: SessionSnapshot; effects: SessionEffect[] } | null {
  const drive = snapshot.drive;
  if (!drive?.pendingParkSince || elapsedMs(drive.pendingParkSince, nowIso) < PARK_END_HOLD_MS) return null;
  const effect = completeDrive(drive, nowIso);
  const currentState: VehicleSleepState = snapshot.charge
    ? 'CHARGING'
    : snapshot.currentState === 'SERVICE_MODE'
      ? 'SERVICE_MODE'
      : 'ONLINE_IDLE';
  const next: SessionSnapshot = { currentState, charge: snapshot.charge };
  return {
    next,
    effects: [effect, { type: 'update_vehicle_state', state: currentState, seenAt: nowIso }],
  };
}

function completeDrive(drive: DriveSession, endedAt: string): SessionEffect {
  const endOdometerKm = drive.lastOdometerKm;
  const distanceKm =
    drive.startOdometerKm != null && endOdometerKm != null && endOdometerKm >= drive.startOdometerKm
      ? roundTo(endOdometerKm - drive.startOdometerKm, 2)
      : null;
  const avgOutsideTempC =
    drive.outsideTempSamples > 0 ? roundTo(drive.outsideTempSumC / drive.outsideTempSamples, 1) : null;
  return {
    type: 'complete_drive',
    drive: { ...drive },
    endedAt,
    distanceKm,
    endSoc: drive.lastSoc,
    endOdometerKm,
    avgOutsideTempC,
    endLat: drive.lastLat,
    endLng: drive.lastLng,
  };
}

function resolveState(
  sample: ParsedSample,
  driving: boolean,
  chargingNow: boolean,
  charge: ChargeSession | undefined,
  drive: DriveSession | undefined,
  previous: VehicleSleepState,
  closedDrive: boolean,
): VehicleSleepState {
  if (sample.serviceMode === true) return 'SERVICE_MODE';
  if (driving) return 'DRIVING';
  if (closedDrive || sample.gear === 'P' || sample.gear === 'N') {
    return chargingNow || charge ? 'CHARGING' : 'ONLINE_IDLE';
  }
  if (chargingNow) return 'CHARGING';
  if (sample.chargeState && !charge) return 'ONLINE_IDLE';
  if (drive) return previous === 'SERVICE_MODE' && sample.serviceMode !== false ? 'SERVICE_MODE' : 'DRIVING';
  if (charge) return 'CHARGING';
  if (sample.serviceMode === false && previous === 'SERVICE_MODE') return 'ONLINE_IDLE';
  if (previous === 'ASLEEP') return 'ONLINE_IDLE';
  return previous;
}

function elapsedMs(startIso: string, endIso: string): number {
  const elapsed = Date.parse(endIso) - Date.parse(startIso);
  return Number.isFinite(elapsed) ? elapsed : -1;
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
