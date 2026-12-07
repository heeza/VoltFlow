import { randomUUID } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import { parseFleetTelemetryPayload } from './telemetry-record.mapper';
import { expireParkHold, reduceSession } from './session-state-machine';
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
  | { status: 'unmapped' }
  | { status: 'invalid'; reason: string };

@Injectable()
export class TelemetryIngestionService {
  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(TELEMETRY_REPOSITORY) private readonly repository: TelemetryRepository,
    @Inject(VEHICLE_STATE_CACHE) private readonly cache: VehicleStateCache,
  ) {}

  async ingestPayload(payload: string): Promise<IngestStatus> {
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
