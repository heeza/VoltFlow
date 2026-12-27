import type { Pool } from 'pg';
import { resolveNominalCapacityKwh } from '../battery-health/soh-estimator';
import type { DriveRow, DriveSummaryRow } from './drives-mapper';
import { FIND_DRIVE_SQL, LIST_DRIVES_SQL, LOAD_DRIVE_PATH_SQL, SUMMARY_DRIVES_SQL } from './drives-sql';

export interface DriveListQuery {
  vehicleId: string;
  from: string | null;
  to: string | null;
  cursor: { startedAt: string; id: string } | null;
  limit: number;
}

export interface PathPoint {
  ts: string;
  lat: number;
  lng: number;
}

export interface DrivesStore {
  listDrives(query: DriveListQuery): Promise<DriveRow[]>;
  summarizeDrives(vehicleId: string, from: string | null, to: string | null): Promise<DriveSummaryRow>;
  /** Null when the drive does not exist under this vehicle. */
  findDrive(vehicleId: string, driveId: string): Promise<{ startedAt: string; endedAt: string } | null>;
  loadPathPoints(vehicleId: string, driveId: string, maxPoints: number): Promise<PathPoint[]>;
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

/** Tesla does not report the pack size, so it usually comes from the model. */
function packKwh(row: Record<string, unknown>): number | null {
  const text = (value: unknown) => (typeof value === 'string' ? value : null);
  return resolveNominalCapacityKwh(num(row.battery_capacity_kwh), text(row.model_code), text(row.trim_badging));
}

function toDriveRow(row: Record<string, unknown>): DriveRow | null {
  const id = typeof row.id === 'string' ? row.id : null;
  const startedAt = iso(row.started_at);
  if (!id || !startedAt) return null;
  return {
    id,
    startedAt,
    endedAt: iso(row.ended_at),
    distanceKm: num(row.distance_km),
    startSoc: num(row.start_soc),
    endSoc: num(row.end_soc),
    avgOutsideTempC: num(row.avg_outside_temp_c),
    startLat: num(row.start_lat),
    startLng: num(row.start_lng),
    endLat: num(row.end_lat),
    endLng: num(row.end_lng),
    batteryCapacityKwh: packKwh(row),
  };
}

export class PostgresDrivesStore implements DrivesStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async listDrives(query: DriveListQuery): Promise<DriveRow[]> {
    const result = await this.pool.query(LIST_DRIVES_SQL, [
      query.vehicleId,
      query.from,
      query.to,
      query.cursor?.startedAt ?? null,
      query.cursor?.id ?? null,
      query.limit,
    ]);
    return result.rows.map(toDriveRow).filter((row): row is DriveRow => row !== null);
  }

  async summarizeDrives(vehicleId: string, from: string | null, to: string | null): Promise<DriveSummaryRow> {
    const result = await this.pool.query(SUMMARY_DRIVES_SQL, [vehicleId, from, to]);
    const row = result.rows[0] ?? {};
    const pack = packKwh(row);
    const energy = (socUsed: unknown) => (pack == null ? 0 : ((num(socUsed) ?? 0) / 100) * pack);
    return {
      driveCount: num(row.drive_count) ?? 0,
      totalDistanceKm: num(row.total_distance_km) ?? 0,
      totalEnergyKwh: energy(row.total_soc_used),
      efficiencyDistanceKm: pack == null ? 0 : (num(row.efficiency_distance_km) ?? 0),
      efficiencyEnergyKwh: energy(row.efficiency_soc_used),
    };
  }

  async findDrive(vehicleId: string, driveId: string): Promise<{ startedAt: string; endedAt: string } | null> {
    const result = await this.pool.query(FIND_DRIVE_SQL, [vehicleId, driveId]);
    const row = result.rows[0];
    const startedAt = row ? iso(row.started_at) : null;
    const endedAt = row ? iso(row.ended_at) : null;
    return startedAt && endedAt ? { startedAt, endedAt } : null;
  }

  async loadPathPoints(vehicleId: string, driveId: string, maxPoints: number): Promise<PathPoint[]> {
    const result = await this.pool.query(LOAD_DRIVE_PATH_SQL, [vehicleId, driveId, maxPoints]);
    return result.rows
      .map((row) => ({ ts: iso(row.ts), lat: num(row.lat), lng: num(row.lng) }))
      .filter((point): point is PathPoint => point.ts !== null && point.lat !== null && point.lng !== null);
  }
}

/** Test double. Seed `rows` and `paths`; ordering, filtering and keyset paging run in memory. */
export class InMemoryDrivesStore implements DrivesStore {
  readonly rows: DriveRow[] = [];
  readonly paths = new Map<string, PathPoint[]>();

  async listDrives(query: DriveListQuery): Promise<DriveRow[]> {
    return this.rows
      .filter((row) => this.matches(row, query))
      .sort((a, b) => (a.startedAt === b.startedAt ? (a.id < b.id ? 1 : -1) : a.startedAt < b.startedAt ? 1 : -1))
      .slice(0, query.limit);
  }

  private matches(row: DriveRow, query: DriveListQuery): boolean {
    if (query.from && row.startedAt < query.from) return false;
    if (query.to && row.startedAt > query.to) return false;
    if (row.distanceKm !== null && row.distanceKm < 0.1) return false;
    if (!query.cursor) return true;
    return (
      row.startedAt < query.cursor.startedAt ||
      (row.startedAt === query.cursor.startedAt && row.id < query.cursor.id)
    );
  }

  async summarizeDrives(vehicleId: string, from: string | null, to: string | null): Promise<DriveSummaryRow> {
    const rows = await this.listDrives({ vehicleId, from, to, cursor: null, limit: Number.MAX_SAFE_INTEGER });
    const energy = (row: DriveRow): number | null =>
      row.startSoc == null || row.endSoc == null || row.batteryCapacityKwh == null
        ? null
        : ((row.startSoc - row.endSoc) / 100) * row.batteryCapacityKwh;
    const usable = rows.filter((row) => (row.distanceKm ?? 0) >= 0.5 && energy(row) !== null);
    return {
      driveCount: rows.length,
      totalDistanceKm: rows.reduce((sum, row) => sum + (row.distanceKm ?? 0), 0),
      totalEnergyKwh: rows.reduce((sum, row) => sum + (energy(row) ?? 0), 0),
      efficiencyDistanceKm: usable.reduce((sum, row) => sum + (row.distanceKm ?? 0), 0),
      efficiencyEnergyKwh: usable.reduce((sum, row) => sum + (energy(row) ?? 0), 0),
    };
  }

  async findDrive(vehicleId: string, driveId: string): Promise<{ startedAt: string; endedAt: string } | null> {
    const row = this.rows.find((candidate) => candidate.id === driveId && candidate.endedAt !== null);
    return row && row.endedAt ? { startedAt: row.startedAt, endedAt: row.endedAt } : null;
  }

  async loadPathPoints(_vehicleId: string, driveId: string, maxPoints: number): Promise<PathPoint[]> {
    return (this.paths.get(driveId) ?? []).slice(0, maxPoints);
  }
}
