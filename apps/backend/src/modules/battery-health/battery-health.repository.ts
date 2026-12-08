import type { Pool } from 'pg';
import {
  LOAD_RANGE_SAMPLES_SQL,
  LOAD_RECENT_CHARGES_SQL,
  LOAD_SNAPSHOTS_SQL,
  LOAD_SOH_VEHICLES_SQL,
  UPDATE_PEER_PERCENTILES_SQL,
  UPSERT_SNAPSHOT_SQL,
} from './battery-health-sql';
import type { ChargeEstimateInput, RangeSample } from './soh-estimator';

export interface VehicleSohTarget {
  vehicleId: string;
  modelCode: string | null;
  trimBadging: string | null;
  modelYear: number | null;
  batteryCapacityKwh: number | null;
  odometerKm: number | null;
}

export interface SnapshotInput {
  vehicleId: string;
  recordedDate: string;
  odometerKm: number;
  estimatedCapacityKwh: number;
  sohPercent: number;
  rangeBasedFullRangeKm: number | null;
}

export interface SnapshotRow {
  recordedDate: string;
  odometerKm: number | null;
  estimatedCapacityKwh: number | null;
  sohPercent: number | null;
  peerPercentile: number | null;
  peerCohortSize: number | null;
  rangeBasedFullRangeKm: number | null;
}

export interface BatteryHealthStore {
  loadVehicles(limit: number): Promise<VehicleSohTarget[]>;
  loadRecentCharges(vehicleId: string, sinceIso: string): Promise<ChargeEstimateInput[]>;
  loadRangeSamples(vehicleId: string, sinceIso: string): Promise<RangeSample[]>;
  upsertSnapshot(snapshot: SnapshotInput): Promise<void>;
  /** Recomputes the day's cohort percentiles; returns the number of rows updated. */
  updatePeerPercentiles(recordedDate: string): Promise<number>;
  loadSnapshots(vehicleId: string, sinceDate: string | null, limit: number | null): Promise<SnapshotRow[]>;
}

function num(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function dateOnly(value: unknown): string {
  // pg parses DATE as local midnight, so ISO (UTC) would shift the day for positive offsets.
  if (value instanceof Date) {
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${value.getFullYear()}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

export class PostgresBatteryHealthStore implements BatteryHealthStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async loadVehicles(limit: number): Promise<VehicleSohTarget[]> {
    const result = await this.pool.query(LOAD_SOH_VEHICLES_SQL, [limit]);
    return result.rows
      .map((row) => {
        const vehicleId = text(row.vehicle_id);
        return vehicleId
          ? {
              vehicleId,
              modelCode: text(row.model_code),
              trimBadging: text(row.trim_badging),
              modelYear: num(row.model_year),
              batteryCapacityKwh: num(row.battery_capacity_kwh),
              odometerKm: num(row.odometer_km),
            }
          : null;
      })
      .filter((vehicle): vehicle is VehicleSohTarget => vehicle !== null);
  }

  async loadRecentCharges(vehicleId: string, sinceIso: string): Promise<ChargeEstimateInput[]> {
    const result = await this.pool.query(LOAD_RECENT_CHARGES_SQL, [vehicleId, sinceIso]);
    return result.rows.map((row) => ({
      startSoc: num(row.start_soc),
      endSoc: num(row.end_soc),
      energyAddedKwh: num(row.energy_added_kwh),
      avgOutsideTempC: num(row.avg_outside_temp_c),
    }));
  }

  async loadRangeSamples(vehicleId: string, sinceIso: string): Promise<RangeSample[]> {
    const result = await this.pool.query(LOAD_RANGE_SAMPLES_SQL, [vehicleId, sinceIso]);
    return result.rows.map((row) => ({
      batteryLevel: num(row.battery_level),
      idealRangeKm: num(row.ideal_range_km),
    }));
  }

  async upsertSnapshot(snapshot: SnapshotInput): Promise<void> {
    await this.pool.query(UPSERT_SNAPSHOT_SQL, [
      snapshot.vehicleId,
      snapshot.recordedDate,
      snapshot.odometerKm,
      snapshot.estimatedCapacityKwh,
      snapshot.sohPercent,
      snapshot.rangeBasedFullRangeKm,
    ]);
  }

  async updatePeerPercentiles(recordedDate: string): Promise<number> {
    const result = await this.pool.query(UPDATE_PEER_PERCENTILES_SQL, [recordedDate]);
    return result.rowCount ?? 0;
  }

  async loadSnapshots(vehicleId: string, sinceDate: string | null, limit: number | null): Promise<SnapshotRow[]> {
    const result = await this.pool.query(LOAD_SNAPSHOTS_SQL, [vehicleId, sinceDate, limit]);
    return result.rows.reverse().map((row) => ({
      recordedDate: dateOnly(row.recorded_date),
      odometerKm: num(row.odometer_km),
      estimatedCapacityKwh: num(row.estimated_capacity_kwh),
      sohPercent: num(row.soh_percent),
      peerPercentile: num(row.peer_percentile),
      peerCohortSize: num(row.peer_cohort_size),
      rangeBasedFullRangeKm: num(row.range_based_full_range_km),
    }));
  }
}

/** Test double. Seed `vehicles`, `charges`, `rangeSamples` and `snapshots`. */
export class InMemoryBatteryHealthStore implements BatteryHealthStore {
  readonly vehicles: VehicleSohTarget[] = [];
  readonly charges = new Map<string, ChargeEstimateInput[]>();
  readonly rangeSamples = new Map<string, RangeSample[]>();
  /** vehicleId -> rows. */
  readonly snapshots = new Map<string, SnapshotRow[]>();
  readonly snapshotInputs: SnapshotInput[] = [];
  percentileUpdates: string[] = [];

  async loadVehicles(limit: number): Promise<VehicleSohTarget[]> {
    return this.vehicles.slice(0, limit);
  }

  async loadRecentCharges(vehicleId: string): Promise<ChargeEstimateInput[]> {
    return this.charges.get(vehicleId) ?? [];
  }

  async loadRangeSamples(vehicleId: string): Promise<RangeSample[]> {
    return this.rangeSamples.get(vehicleId) ?? [];
  }

  async upsertSnapshot(snapshot: SnapshotInput): Promise<void> {
    this.snapshotInputs.push(snapshot);
    const rows = this.snapshots.get(snapshot.vehicleId) ?? [];
    const row: SnapshotRow = {
      recordedDate: snapshot.recordedDate,
      odometerKm: snapshot.odometerKm,
      estimatedCapacityKwh: snapshot.estimatedCapacityKwh,
      sohPercent: snapshot.sohPercent,
      peerPercentile: null,
      peerCohortSize: null,
      rangeBasedFullRangeKm: snapshot.rangeBasedFullRangeKm,
    };
    const existing = rows.findIndex((candidate) => candidate.recordedDate === snapshot.recordedDate);
    if (existing >= 0) rows[existing] = row;
    else rows.push(row);
    this.snapshots.set(snapshot.vehicleId, rows);
  }

  async updatePeerPercentiles(recordedDate: string): Promise<number> {
    this.percentileUpdates.push(recordedDate);
    return this.snapshots.size;
  }

  async loadSnapshots(vehicleId: string, sinceDate: string | null, limit: number | null): Promise<SnapshotRow[]> {
    return [...(this.snapshots.get(vehicleId) ?? [])]
      .filter((row) => sinceDate === null || row.recordedDate >= sinceDate)
      .sort((a, b) => b.recordedDate.localeCompare(a.recordedDate))
      .slice(0, limit ?? undefined)
      .reverse();
  }
}
