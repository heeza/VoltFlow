import type { Pool, PoolClient } from 'pg';
import {
  buildSessionStatement,
  buildTelemetryInsert,
  FIND_VEHICLE_BY_REF_SQL,
} from './telemetry-sql';
import type { SessionEffect, SessionSnapshot, TelemetryRow } from './telemetry.types';

export interface VehicleRecord {
  id: string;
}

export interface TelemetryRepository {
  findVehicleByRef(vehicleRef: string): Promise<VehicleRecord | null>;
  loadSession(vehicleId: string): Promise<SessionSnapshot | null>;
  persist(input: {
    vehicleId: string;
    row: TelemetryRow;
    next: SessionSnapshot;
    effects: SessionEffect[];
  }): Promise<void>;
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
  readonly drives: Array<StoredDrive & { startOdometerKm: number | null }> = [];
  readonly charges: StoredCharge[] = [];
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

  async loadSession(vehicleId: string): Promise<SessionSnapshot | null> {
    return this.sessions.get(vehicleId) ?? null;
  }

  async persist(input: {
    vehicleId: string;
    row: TelemetryRow;
    next: SessionSnapshot;
    effects: SessionEffect[];
  }): Promise<void> {
    this.samples.push(input.row);
    this.sessions.set(input.vehicleId, input.next);
    for (const effect of input.effects) {
      this.applyEffect(input.vehicleId, effect);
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

  async loadSession(vehicleId: string): Promise<SessionSnapshot | null> {
    return this.sessions.get(vehicleId) ?? null;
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
      for (const effect of input.effects) {
        const statement = buildSessionStatement(input.vehicleId, effect);
        if (statement) await client.query(statement.text, statement.values);
      }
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
}

export type { PoolClient };
