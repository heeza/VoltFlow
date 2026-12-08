import type { Pool, PoolClient } from 'pg';
import type { AlertEventInput } from './alerts-record.mapper';
import {
  buildAlertUpsert,
  buildSessionStatement,
  buildTelemetryInsert,
  FIND_VEHICLE_BY_REF_SQL,
  FIND_VEHICLES_BY_REFS_SQL,
  LOAD_OPEN_CHARGE_SQL,
  LOAD_OPEN_DRIVE_SQL,
  LOAD_VEHICLE_STATE_SQL,
} from './telemetry-sql';
import type { SessionEffect, SessionSnapshot, TelemetryRow, VehicleSleepState } from './telemetry.types';

export interface VehicleRecord {
  id: string;
}

export interface OpenSession {
  vehicleId: string;
  snapshot: SessionSnapshot;
}

export interface TelemetryWrite {
  vehicleId: string;
  row: TelemetryRow;
  next: SessionSnapshot;
  effects: SessionEffect[];
}

export interface AlertWrite {
  vehicleId: string;
  events: AlertEventInput[];
}

export interface StoredAlert extends AlertEventInput {
  id: string;
  vehicleId: string;
}

export interface TelemetryRepository {
  findVehicleByRef(vehicleRef: string): Promise<VehicleRecord | null>;
  findVehiclesByRefs(vehicleRefs: string[]): Promise<Map<string, string>>;
  loadSession(vehicleId: string): Promise<SessionSnapshot | null>;
  openSessions(): Promise<OpenSession[]>;
  persist(input: {
    vehicleId: string;
    row: TelemetryRow;
    next: SessionSnapshot;
    effects: SessionEffect[];
  }): Promise<void>;
  /** One transaction for a whole poll: every sample row, effect and alert, or nothing. */
  persistBatch(input: { writes: TelemetryWrite[]; alerts: AlertWrite[] }): Promise<void>;
  persistAlerts(input: { vehicleId: string; events: AlertEventInput[] }): Promise<void>;
  applySession(vehicleId: string, next: SessionSnapshot, effects: SessionEffect[]): Promise<void>;
}

export interface StoredDrive {
  id: string;
  vehicleId: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  startedAt: string;
  endedAt: string | null;
  distanceKm: number | null;
  energyAddedKwh?: never;
}

export interface StoredCharge {
  id: string;
  vehicleId: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  startedAt: string;
  endedAt: string | null;
  energyAddedKwh: number | null;
  maxPowerKw: number | null;
  chargeType: string;
}

export class InMemoryTelemetryRepository implements TelemetryRepository {
  readonly vehicles = new Map<string, { id: string; currentState: string; lastSeenAt: string | null; telemetryEnabled: boolean }>();
  readonly refs = new Map<string, string>();
  readonly samples: TelemetryRow[] = [];
  readonly drives: Array<
    StoredDrive & {
      startOdometerKm: number | null;
      startSoc: number | null;
      startLat: number | null;
      startLng: number | null;
    }
  > = [];
  readonly charges: StoredCharge[] = [];
  readonly alerts: StoredAlert[] = [];
  private readonly sessions = new Map<string, SessionSnapshot>();

  seed(vehicleRef: string, vehicleId: string): void {
    this.refs.set(vehicleRef, vehicleId);
    this.vehicles.set(vehicleId, {
      id: vehicleId,
      currentState: 'ASLEEP',
      lastSeenAt: null,
      telemetryEnabled: false,
    });
  }

  async findVehicleByRef(vehicleRef: string): Promise<VehicleRecord | null> {
    const id = this.refs.get(vehicleRef);
    return id ? { id } : null;
  }

  async findVehiclesByRefs(vehicleRefs: string[]): Promise<Map<string, string>> {
    const found = new Map<string, string>();
    for (const ref of vehicleRefs) {
      const id = this.refs.get(ref);
      if (id) found.set(ref, id);
    }
    return found;
  }

  async loadSession(vehicleId: string): Promise<SessionSnapshot | null> {
    return this.sessions.get(vehicleId) ?? null;
  }

  async openSessions(): Promise<OpenSession[]> {
    return [...this.sessions.entries()].map(([vehicleId, snapshot]) => ({ vehicleId, snapshot }));
  }

  async persist(input: {
    vehicleId: string;
    row: TelemetryRow;
    next: SessionSnapshot;
    effects: SessionEffect[];
  }): Promise<void> {
    this.samples.push(input.row);
    await this.applySession(input.vehicleId, input.next, input.effects);
  }

  async persistAlerts(input: { vehicleId: string; events: AlertEventInput[] }): Promise<void> {
    for (const event of input.events) {
      const existing = this.alerts.find(
        (row) => row.vehicleId === input.vehicleId && row.dedupeKey === event.dedupeKey,
      );
      if (existing) {
        existing.severity = event.severity;
        existing.title = event.title;
        existing.body = event.body;
        existing.metadata = event.metadata;
        continue;
      }
      this.alerts.push({ id: `alert-${this.alerts.length + 1}`, vehicleId: input.vehicleId, ...event });
    }
  }

  async persistBatch(input: { writes: TelemetryWrite[]; alerts: AlertWrite[] }): Promise<void> {
    for (const write of input.writes) {
      this.samples.push(write.row);
    }
    for (const write of input.writes) {
      this.sessions.set(write.vehicleId, write.next);
      for (const effect of write.effects) {
        this.applyEffect(write.vehicleId, effect);
      }
    }
    for (const alertWrite of input.alerts) {
      await this.persistAlerts(alertWrite);
    }
  }

  async applySession(vehicleId: string, next: SessionSnapshot, effects: SessionEffect[]): Promise<void> {
    this.sessions.set(vehicleId, next);
    for (const effect of effects) {
      this.applyEffect(vehicleId, effect);
    }
  }

  private applyEffect(vehicleId: string, effect: SessionEffect): void {
    if (effect.type === 'start_drive') {
      this.drives.push({
        id: effect.drive.id,
        vehicleId,
        status: 'IN_PROGRESS',
        startedAt: effect.drive.startedAt,
        endedAt: null,
        distanceKm: null,
        startOdometerKm: effect.drive.startOdometerKm,
        startSoc: effect.drive.startSoc,
        startLat: effect.drive.startLat,
        startLng: effect.drive.startLng,
      });
      return;
    }
    if (effect.type === 'complete_drive') {
      const drive = this.drives.find((row) => row.id === effect.drive.id);
      if (drive) {
        drive.status = 'COMPLETED';
        drive.endedAt = effect.endedAt;
        drive.distanceKm = effect.distanceKm;
      }
      return;
    }
    if (effect.type === 'start_charge') {
      this.charges.push({
        id: effect.charge.id,
        vehicleId,
        status: 'IN_PROGRESS',
        startedAt: effect.charge.startedAt,
        endedAt: null,
        energyAddedKwh: effect.charge.energyAddedKwh,
        maxPowerKw: effect.charge.maxPowerKw,
        chargeType: effect.charge.chargeType,
      });
      return;
    }
    if (effect.type === 'complete_charge') {
      const charge = this.charges.find((row) => row.id === effect.charge.id);
      if (charge) {
        charge.status = 'COMPLETED';
        charge.endedAt = effect.endedAt;
        charge.energyAddedKwh = effect.energyAddedKwh;
        charge.maxPowerKw = effect.charge.maxPowerKw;
      }
      return;
    }
    const vehicle = this.vehicles.get(vehicleId);
    if (vehicle) {
      vehicle.currentState = effect.state;
      vehicle.lastSeenAt = effect.seenAt;
      vehicle.telemetryEnabled = true;
    }
  }
}

export interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
}

export class PostgresTelemetryRepository implements TelemetryRepository {
  private readonly sessions = new Map<string, SessionSnapshot>();

  constructor(private readonly pool: Pool) {}

  async findVehicleByRef(vehicleRef: string): Promise<VehicleRecord | null> {
    const result = await this.pool.query(FIND_VEHICLE_BY_REF_SQL, [vehicleRef]);
    const id = result.rows[0]?.id;
    return typeof id === 'string' ? { id } : null;
  }

  async findVehiclesByRefs(vehicleRefs: string[]): Promise<Map<string, string>> {
    const found = new Map<string, string>();
    if (vehicleRefs.length === 0) return found;
    const result = await this.pool.query(FIND_VEHICLES_BY_REFS_SQL, [vehicleRefs]);
    for (const row of result.rows) {
      if (typeof row.vin === 'string' && typeof row.id === 'string') found.set(row.vin, row.id);
    }
    return found;
  }

  async loadSession(vehicleId: string): Promise<SessionSnapshot | null> {
    const cached = this.sessions.get(vehicleId);
    if (cached) return cached;
    const hydrated = await this.hydrateSession(vehicleId);
    if (hydrated) this.sessions.set(vehicleId, hydrated);
    return hydrated;
  }

  async openSessions(): Promise<OpenSession[]> {
    return [...this.sessions.entries()].map(([vehicleId, snapshot]) => ({ vehicleId, snapshot }));
  }

  async persist(input: {
    vehicleId: string;
    row: TelemetryRow;
    next: SessionSnapshot;
    effects: SessionEffect[];
  }): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const insert = buildTelemetryInsert([input.row]);
      await client.query(insert.text, insert.values);
      await this.writeEffects(client, input.vehicleId, input.effects);
      await client.query('COMMIT');
      this.sessions.set(input.vehicleId, input.next);
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // The original persist error is the one callers retry.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async applySession(vehicleId: string, next: SessionSnapshot, effects: SessionEffect[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await this.writeEffects(client, vehicleId, effects);
      await client.query('COMMIT');
      this.sessions.set(vehicleId, next);
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // The original session update is the one callers retry.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async persistAlerts(input: { vehicleId: string; events: AlertEventInput[] }): Promise<void> {
    if (input.events.length === 0) return;
    await this.persistBatch({ writes: [], alerts: [{ vehicleId: input.vehicleId, events: input.events }] });
  }

  async persistBatch(input: { writes: TelemetryWrite[]; alerts: AlertWrite[] }): Promise<void> {
    if (input.writes.length === 0 && input.alerts.length === 0) return;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      if (input.writes.length > 0) {
        const insert = buildTelemetryInsert(input.writes.map((write) => write.row));
        await client.query(insert.text, insert.values);
        for (const write of input.writes) {
          await this.writeEffects(client, write.vehicleId, write.effects);
        }
      }
      for (const alertWrite of input.alerts) {
        for (const event of alertWrite.events) {
          const statement = buildAlertUpsert(alertWrite.vehicleId, event);
          await client.query(statement.text, statement.values);
        }
      }
      await client.query('COMMIT');
      // The session cache may only move after the transaction is durable.
      for (const write of input.writes) {
        this.sessions.set(write.vehicleId, write.next);
      }
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // The original batch write is the one callers retry.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  private async writeEffects(client: QueryClient, vehicleId: string, effects: SessionEffect[]): Promise<void> {
    for (const effect of effects) {
      const statement = buildSessionStatement(vehicleId, effect);
      if (statement) await client.query(statement.text, statement.values);
    }
  }

  private async hydrateSession(vehicleId: string): Promise<SessionSnapshot | null> {
    const [driveResult, chargeResult, stateResult] = await Promise.all([
      this.pool.query(LOAD_OPEN_DRIVE_SQL, [vehicleId]),
      this.pool.query(LOAD_OPEN_CHARGE_SQL, [vehicleId]),
      this.pool.query(LOAD_VEHICLE_STATE_SQL, [vehicleId]),
    ]);
    const driveRow = driveResult.rows[0];
    const chargeRow = chargeResult.rows[0];
    if (!driveRow && !chargeRow) return null;
    const started = iso(driveRow?.started_at);
    const chargeStarted = iso(chargeRow?.started_at);
    return {
      currentState: sleepState(stateResult.rows[0]?.current_state),
      drive: driveRow && started
        ? {
            id: String(driveRow.id),
            startedAt: started,
            startOdometerKm: num(driveRow.start_odometer_km),
            startSoc: num(driveRow.start_soc),
            startLat: num(driveRow.start_lat),
            startLng: num(driveRow.start_lng),
            pendingParkSince: null,
            outsideTempSumC: 0,
            outsideTempSamples: 0,
            lastOdometerKm: num(driveRow.start_odometer_km),
            lastSoc: num(driveRow.start_soc),
            lastLat: num(driveRow.start_lat),
            lastLng: num(driveRow.start_lng),
          }
        : undefined,
      charge: chargeRow && chargeStarted
        ? {
            id: String(chargeRow.id),
            startedAt: chargeStarted,
            startSoc: num(chargeRow.start_soc),
            maxPowerKw: num(chargeRow.max_power_kw),
            energyAddedKwh: num(chargeRow.energy_added_kwh),
            lat: num(chargeRow.lat),
            lng: num(chargeRow.lng),
            chargeType: chargeRow.charge_type === 'DC_FAST' ? 'DC_FAST' : 'AC_SLOW',
            lastSoc: num(chargeRow.start_soc),
          }
        : undefined,
    };
  }
}

function num(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return null;
}

function sleepState(value: unknown): VehicleSleepState {
  if (value === 'ASLEEP' || value === 'ONLINE_IDLE' || value === 'DRIVING' || value === 'CHARGING' || value === 'SERVICE_MODE') {
    return value;
  }
  return 'ONLINE_IDLE';
}

export type { PoolClient };
