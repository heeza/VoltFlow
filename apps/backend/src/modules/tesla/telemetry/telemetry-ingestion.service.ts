import { randomUUID } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import { parseFleetAlertsPayload, toAlertEvent } from './alerts-record.mapper';
import { decodeTelemetryRecord, parseFleetTelemetryPayload } from './telemetry-record.mapper';
import { expireParkHold, reduceSession } from './session-state-machine';
import type { TelemetryRecordType } from './telemetry-stream';
import type { TelemetryRepository } from './telemetry.repository';
import {
  mergeVehicleCache,
  toTelemetryRow,
  vehicleStateCacheKey,
  type VehicleCacheSnapshot,
} from './telemetry.types';
import { TELEMETRY_REPOSITORY, TESLA_CONFIG, VEHICLE_STATE_CACHE, type TeslaConfig } from '../tesla.tokens';

export interface VehicleStateCache {
  get(vehicleRef: string): Promise<VehicleCacheSnapshot | null>;
  set(vehicleRef: string, snapshot: VehicleCacheSnapshot): Promise<void>;
}

export class InMemoryVehicleStateCache implements VehicleStateCache {
  readonly entries = new Map<string, string>();

  async get(vehicleRef: string): Promise<VehicleCacheSnapshot | null> {
    const raw = this.entries.get(vehicleStateCacheKey(vehicleRef));
    if (!raw) return null;
    return JSON.parse(raw) as VehicleCacheSnapshot;
  }

  async set(vehicleRef: string, snapshot: VehicleCacheSnapshot): Promise<void> {
    this.entries.set(vehicleStateCacheKey(vehicleRef), JSON.stringify(snapshot));
  }
}

export type IngestStatus =
  | { status: 'stored'; vehicleId: string; effectTypes: string[] }
  | { status: 'alerts'; vehicleId: string; alertCount: number; skipped: number }
  | { status: 'unmapped' }
  | { status: 'invalid'; reason: string };

/**
 * Shape of a record that reached the stream without a record type (entries
 * written before the bridge carried one, or a misrouted publish).
 */
export function detectTelemetryRecordType(payload: string): TelemetryRecordType | null {
  const record = decodeTelemetryRecord(payload);
  if (!record) return null;
  // An `alerts` key always means an alerts record: storing it as vehicle data
  // would leave a row of nulls in telemetry_samples.
  if ('alerts' in record) return 'alerts';
  return 'V';
}

/**
 * The channel type wins for alerts, and a payload that carries `alerts` is
 * never treated as vehicle data even when the channel said `V`.
 */
function resolveRecordType(payload: string, declared?: TelemetryRecordType): TelemetryRecordType | null {
  if (declared === 'alerts') return 'alerts';
  const detected = detectTelemetryRecordType(payload);
  if (detected === 'alerts') return 'alerts';
  return declared ?? detected;
}

@Injectable()
export class TelemetryIngestionService {
  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(TELEMETRY_REPOSITORY) private readonly repository: TelemetryRepository,
    @Inject(VEHICLE_STATE_CACHE) private readonly cache: VehicleStateCache,
  ) {}

  async ingestPayload(payload: string, recordType?: TelemetryRecordType): Promise<IngestStatus> {
    const resolved = resolveRecordType(payload, recordType);
    if (resolved === 'alerts') return this.ingestAlerts(payload);
    if (resolved === 'V') return this.ingestVehicleData(payload);
    return { status: 'invalid', reason: 'invalid_payload' };
  }

  private async ingestAlerts(payload: string): Promise<IngestStatus> {
    const parsed = parseFleetAlertsPayload(payload);
    if (!parsed.ok) return { status: 'invalid', reason: parsed.reason };
    const vehicle = await this.repository.findVehicleByRef(parsed.vehicleRef);
    if (!vehicle) return { status: 'unmapped' };
    const events = parsed.alerts.map(toAlertEvent);
    if (events.length > 0) await this.repository.persistAlerts({ vehicleId: vehicle.id, events });
    return { status: 'alerts', vehicleId: vehicle.id, alertCount: events.length, skipped: parsed.skipped };
  }

  private async ingestVehicleData(payload: string): Promise<IngestStatus> {
    const parsed = parseFleetTelemetryPayload(payload, { distanceUnit: this.config.telemetryDistanceUnit });
    if (!parsed.ok) return { status: 'invalid', reason: parsed.reason };
    const vehicle = await this.repository.findVehicleByRef(parsed.vehicleRef);
    if (!vehicle) return { status: 'unmapped' };

    const previous = await this.readCache(parsed.vehicleRef);
    const snapshot = (await this.repository.loadSession(vehicle.id)) ?? { currentState: 'ASLEEP' as const };
    const reduced = reduceSession(
      snapshot,
      parsed.sample,
      { driveId: randomUUID(), chargeId: randomUUID() },
      previous,
    );
    await this.repository.persist({
      vehicleId: vehicle.id,
      row: toTelemetryRow(vehicle.id, parsed.sample),
      next: reduced.next,
      effects: reduced.effects,
    });
    try {
      await this.cache.set(
        parsed.vehicleRef,
        mergeVehicleCache(previous, {
          vehicleId: vehicle.id,
          state: reduced.next.currentState,
          batteryLevel: parsed.sample.batteryLevel,
          odometerKm: parsed.sample.odometerKm,
          chargeState: parsed.sample.chargeState,
          gear: parsed.sample.gear,
          locked: parsed.sample.locked,
          sentryMode: parsed.sample.sentryMode,
          serviceMode: parsed.sample.serviceMode,
          lat: parsed.sample.lat,
          lng: parsed.sample.lng,
          seenAt: parsed.sample.ts,
        }),
      );
    } catch {
      // The Timescale write already succeeded. Cache loss must not drop the sample.
    }
    return { status: 'stored', vehicleId: vehicle.id, effectTypes: reduced.effects.map((effect) => effect.type) };
  }

  /** A cache read must never drop a sample; a failure just means no seed values. */
  private async readCache(vehicleRef: string): Promise<VehicleCacheSnapshot | null> {
    try {
      return await this.cache.get(vehicleRef);
    } catch {
      return null;
    }
  }

  /** Finish drives whose park hold has already lasted two minutes without a new sample. */
  async expireParkHolds(now: Date): Promise<number> {
    const open = await this.repository.openSessions();
    let closed = 0;
    for (const session of open) {
      const expired = expireParkHold(session.snapshot, now.toISOString());
      if (!expired) continue;
      await this.repository.applySession(session.vehicleId, expired.next, expired.effects);
      closed += 1;
    }
    return closed;
  }
}
