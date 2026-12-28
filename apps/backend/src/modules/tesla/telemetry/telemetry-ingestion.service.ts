import { randomUUID } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import { parseFleetAlertsPayload, toAlertEvent, type AlertEventInput } from './alerts-record.mapper';
import { decodeTelemetryRecord, parseFleetTelemetryPayload } from './telemetry-record.mapper';
import { expireParkHold, reduceSession } from './session-state-machine';
import { DestinationFeed } from './destination-feed';
import type { BatchOutcome, StreamEntry, TelemetryRecordType } from './telemetry-stream';
import type { AlertWrite, TelemetryRepository, TelemetryWrite } from './telemetry.repository';
import {
  mergeVehicleCache,
  toTelemetryRow,
  vehicleStateCacheKey,
  type ParsedSample,
  type VehicleCacheSnapshot,
} from './telemetry.types';
import { TeslaUsageService } from '../usage/tesla-usage.service';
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

function toOutcome(status: IngestStatus['status']): BatchOutcome {
  if (status === 'stored') return 'stored';
  if (status === 'alerts') return 'alerts';
  if (status === 'unmapped') return 'unmapped';
  return 'invalid';
}

function append<T>(target: Map<string, T[]>, key: string, value: T): void {
  const list = target.get(key);
  if (list) list.push(value);
  else target.set(key, [value]);
}

/**
 * `update_vehicle_state` only rewrites the vehicle row, so inside one
 * transaction only the last state per vehicle is observable. Every other effect
 * keeps its position.
 */
function collapseVehicleStateEffects(writes: TelemetryWrite[]): TelemetryWrite[] {
  const lastStateWrite = new Map<string, number>();
  writes.forEach((write, index) => {
    if (write.effects.some((effect) => effect.type === 'update_vehicle_state')) {
      lastStateWrite.set(write.vehicleId, index);
    }
  });
  return writes.map((write, index) => {
    if (lastStateWrite.get(write.vehicleId) === index) return write;
    return { ...write, effects: write.effects.filter((effect) => effect.type !== 'update_vehicle_state') };
  });
}

@Injectable()
export class TelemetryIngestionService {
  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(TELEMETRY_REPOSITORY) private readonly repository: TelemetryRepository,
    @Inject(VEHICLE_STATE_CACHE) private readonly cache: VehicleStateCache,
    private readonly usage: TeslaUsageService,
    private readonly destinations: DestinationFeed = new DestinationFeed(),
  ) {}

  async ingestPayload(payload: string, recordType?: TelemetryRecordType): Promise<IngestStatus> {
    const resolved = resolveRecordType(payload, recordType);
    if (resolved === 'alerts') return this.ingestAlerts(payload);
    if (resolved === 'V') return this.ingestVehicleData(payload);
    return { status: 'invalid', reason: 'invalid_payload' };
  }

  /**
   * One poll, one transaction. The batch is all-or-nothing, so any failure
   * falls back to the per-record path: a single bad record then costs only
   * itself instead of the whole poll, and the entries before it stay committed.
   */
  async ingestBatch(entries: StreamEntry[]): Promise<BatchOutcome[]> {
    if (entries.length === 0) return [];
    try {
      return await this.writeBatch(entries);
    } catch {
      return this.writeEach(entries);
    }
  }

  private async writeEach(entries: StreamEntry[]): Promise<BatchOutcome[]> {
    const outcomes: BatchOutcome[] = [];
    for (const entry of entries) {
      try {
        const result = await this.ingestPayload(entry.payload, entry.recordType);
        outcomes.push(toOutcome(result.status));
      } catch {
        outcomes.push('failed');
        // Later entries were never written; the worker stops at the first failure.
        break;
      }
    }
    return outcomes;
  }

  private async writeBatch(entries: StreamEntry[]): Promise<BatchOutcome[]> {
    const outcomes: BatchOutcome[] = new Array<BatchOutcome>(entries.length).fill('failed');
    const samplesByRef = new Map<string, Array<{ index: number; sample: ParsedSample; signals: number }>>();
    const alertsByRef = new Map<string, Array<{ index: number; events: AlertEventInput[] }>>();

    entries.forEach((entry, index) => {
      const recordType = resolveRecordType(entry.payload, entry.recordType);
      if (recordType === 'alerts') {
        const parsed = parseFleetAlertsPayload(entry.payload);
        if (!parsed.ok) {
          outcomes[index] = 'invalid';
          return;
        }
        append(alertsByRef, parsed.vehicleRef, { index, events: parsed.alerts.map(toAlertEvent) });
        return;
      }
      if (recordType !== 'V') {
        outcomes[index] = 'invalid';
        return;
      }
      const parsed = parseFleetTelemetryPayload(entry.payload, { distanceUnit: this.config.telemetryDistanceUnit });
      if (!parsed.ok) {
        outcomes[index] = 'invalid';
        return;
      }
      append(samplesByRef, parsed.vehicleRef, { index, sample: parsed.sample, signals: parsed.signals });
    });

    const refs = [...new Set([...samplesByRef.keys(), ...alertsByRef.keys()])];
    const vehicleIds = await this.repository.findVehiclesByRefs(refs);
    const writes: TelemetryWrite[] = [];
    const signals = new Map<string, number>();
    const alerts: AlertWrite[] = [];
    const cacheUpdates: Array<{ vehicleRef: string; snapshot: VehicleCacheSnapshot }> = [];
    const destinations = new Map<string, ParsedSample>();

    for (const ref of refs) {
      const vehicleId = vehicleIds.get(ref);
      const samples = samplesByRef.get(ref) ?? [];
      const alertRecords = alertsByRef.get(ref) ?? [];
      if (!vehicleId) {
        for (const item of samples) outcomes[item.index] = 'unmapped';
        for (const item of alertRecords) outcomes[item.index] = 'unmapped';
        continue;
      }
      if (samples.length > 0) {
        signals.set(vehicleId, samples.reduce((sum, item) => sum + item.signals, 0));
        let snapshot = (await this.repository.loadSession(vehicleId)) ?? { currentState: 'ASLEEP' as const };
        let cached = await this.readCache(ref);
        for (const item of samples) {
          if (item.sample.destination) destinations.set(vehicleId, item.sample);
          const reduced = reduceSession(
            snapshot,
            item.sample,
            { driveId: randomUUID(), chargeId: randomUUID() },
            cached,
          );
          snapshot = reduced.next;
          writes.push({
            vehicleId,
            row: toTelemetryRow(vehicleId, item.sample),
            next: reduced.next,
            effects: reduced.effects,
          });
          cached = mergeVehicleCache(cached, {
            vehicleId,
            state: reduced.next.currentState,
            batteryLevel: item.sample.batteryLevel,
            odometerKm: item.sample.odometerKm,
            chargeState: item.sample.chargeState,
            gear: item.sample.gear,
            locked: item.sample.locked,
            sentryMode: item.sample.sentryMode,
            serviceMode: item.sample.serviceMode,
            lat: item.sample.lat,
            lng: item.sample.lng,
            estRangeKm: item.sample.estRangeKm,
            idealRangeKm: item.sample.idealRangeKm,
            insideTempC: item.sample.insideTempC,
            outsideTempC: item.sample.outsideTempC,
            seenAt: item.sample.ts,
          });
          outcomes[item.index] = 'stored';
        }
        if (cached) cacheUpdates.push({ vehicleRef: ref, snapshot: cached });
      }
      for (const item of alertRecords) {
        if (item.events.length > 0) alerts.push({ vehicleId, events: item.events });
        outcomes[item.index] = 'alerts';
      }
    }

    const allowed = await this.repository.persistBatch({ writes: collapseVehicleStateEffects(writes), alerts });
    await this.countSignals(signals);
    await this.writeCache(cacheUpdates, allowed);
    for (const [vehicleId, sample] of destinations) if (allowed.has(vehicleId)) this.destinations.publish(vehicleId, sample);
    return outcomes;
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
    const allowed = await this.repository.persist({
      vehicleId: vehicle.id,
      row: toTelemetryRow(vehicle.id, parsed.sample),
      next: reduced.next,
      effects: reduced.effects,
    });
    await this.countSignals(new Map([[vehicle.id, parsed.signals]]));
    await this.writeCache([
      {
        vehicleRef: parsed.vehicleRef,
        snapshot: mergeVehicleCache(previous, {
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
          estRangeKm: parsed.sample.estRangeKm,
          idealRangeKm: parsed.sample.idealRangeKm,
          insideTempC: parsed.sample.insideTempC,
          outsideTempC: parsed.sample.outsideTempC,
          seenAt: parsed.sample.ts,
        }),
      },
    ], allowed);
    if (allowed.has(vehicle.id)) this.destinations.publish(vehicle.id, parsed.sample);
    return { status: 'stored', vehicleId: vehicle.id, effectTypes: reduced.effects.map((effect) => effect.type) };
  }

  /** The samples are stored by now, so a lost count must not fail them. */
  private async countSignals(signals: Map<string, number>): Promise<void> {
    try {
      await this.usage.addSignals(signals);
    } catch {
      console.error('tesla_signal_count_failed');
    }
  }

  /** The samples are stored by now, so a lost cache write must not fail them. */
  private async writeCache(updates: Array<{ vehicleRef: string; snapshot: VehicleCacheSnapshot }>, allowed: Set<string>): Promise<void> {
    const located: typeof updates = [];
    for (const { vehicleRef, snapshot } of updates) {
      const keep = allowed.has(snapshot.vehicleId);
      try {
        await this.cache.set(vehicleRef, keep ? snapshot : { ...snapshot, lat: null, lng: null });
        if (keep && snapshot.lat != null) located.push({ vehicleRef, snapshot });
      } catch {
        // Same as above.
      }
    }
    if (located.length === 0) return;
    // A withdrawal between the commit and the cache write already cleared the cache, so look once more.
    try {
      const still = await this.repository.locationAllowed(located.map(({ snapshot }) => snapshot.vehicleId));
      for (const { vehicleRef, snapshot } of located) {
        if (!still.has(snapshot.vehicleId)) await this.cache.set(vehicleRef, { ...snapshot, lat: null, lng: null });
      }
    } catch {
      console.error('vehicle_state_cache_consent_check_failed');
    }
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
