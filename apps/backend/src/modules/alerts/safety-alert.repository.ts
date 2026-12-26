import type { Pool } from 'pg';
import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';
import { buildAlertUpsert } from '../tesla/telemetry/telemetry-sql';
import { toBayStay, type BayStay } from './charging-bay';
import { BAY_STAY_SQL, BAY_STAYS_SQL, LOAD_HOME_UNPLUGGED_VEHICLES_SQL, LOAD_PARKED_WINDOWS_SQL, SERVICE_MODE_MOVES_SQL } from './alerts-sql';
import { UNPLUGGED_MAX_SOC_PCT, type HomeParkedSnapshot, type ParkedWindow, type SocReading } from './safety-alerts';

const HOME_SNAPSHOT_LOOKBACK_DAYS = 30;
const DAY_MS = 86_400_000;

export interface SafetyAlertStore {
  loadServiceMoves(now: string, limit: number): Promise<ServiceMove[]>;
  /** Vehicles parked at least 4 hours. */
  loadParkedWindows(limit: number): Promise<ParkedWindow[]>;
  /** Vehicles at HOME that already match the unplugged-reminder condition. */
  loadHomeUnpluggedSnapshots(nowIso: string, limit: number): Promise<HomeParkedSnapshot[]>;
  /** Cars that still stand where they charged, with the time the bay's limit runs out. */
  loadBayStays(nowIso: string, limit: number): Promise<BayStay[]>;
  loadBayStay(vehicleId: string, nowIso: string): Promise<BayStay | null>;
  /** Idempotent per `metadata.dedupe_key`: a repeat updates the row it already created. */
  saveAlert(vehicleId: string, alert: AlertEventInput): Promise<void>;
}

interface ServiceMove { vehicleId: string; episode: string }

/** Test double. Seed it directly. */
export class InMemorySafetyAlertStore implements SafetyAlertStore {
  readonly moves: ServiceMove[] = [];
  async loadServiceMoves(_now: string, limit: number) { return this.moves.slice(0, limit); }
  readonly parked: ParkedWindow[] = [];
  readonly home: HomeParkedSnapshot[] = [];
  readonly bays: BayStay[] = [];
  readonly alerts = new Map<string, { vehicleId: string; alert: AlertEventInput }>();

  async loadParkedWindows(limit: number): Promise<ParkedWindow[]> {
    return this.parked.slice(0, limit);
  }

  async loadHomeUnpluggedSnapshots(_nowIso: string, limit: number): Promise<HomeParkedSnapshot[]> {
    return this.home.slice(0, limit);
  }

  async loadBayStays(_nowIso: string, limit: number): Promise<BayStay[]> {
    return this.bays.slice(0, limit);
  }

  async loadBayStay(vehicleId: string): Promise<BayStay | null> {
    return this.bays.find((bay) => bay.vehicleId === vehicleId) ?? null;
  }

  async saveAlert(vehicleId: string, alert: AlertEventInput): Promise<void> {
    this.alerts.set(`${vehicleId}|${alert.dedupeKey}`, { vehicleId, alert });
  }
}

export class PostgresSafetyAlertStore implements SafetyAlertStore {
  constructor(private readonly pool: Pool) {}

  async loadServiceMoves(now: string, limit: number) {
    return (await this.pool.query<ServiceMove>(SERVICE_MODE_MOVES_SQL, [now, limit])).rows;
  }

  async loadParkedWindows(limit: number): Promise<ParkedWindow[]> {
    const result = await this.pool.query(LOAD_PARKED_WINDOWS_SQL, [limit]);
    return result.rows.map((row) => {
      return {
        vehicleId: String(row.vehicle_id),
        parkStartedAt: toIso(row.park_started_at),
        latest: toReading(row.latest_ts, row.latest_soc),
        base: toReading(row.base_ts, row.base_soc),
        sentryMode: typeof row.sentry_mode === 'boolean' ? row.sentry_mode : null,
      };
    });
  }

  async loadHomeUnpluggedSnapshots(nowIso: string, limit: number): Promise<HomeParkedSnapshot[]> {
    const since = new Date(Date.parse(nowIso) - HOME_SNAPSHOT_LOOKBACK_DAYS * DAY_MS).toISOString();
    const result = await this.pool.query(LOAD_HOME_UNPLUGGED_VEHICLES_SQL, [since, UNPLUGGED_MAX_SOC_PCT, limit]);
    return result.rows.map((row) => ({
      vehicleId: String(row.vehicle_id),
      homeName: String(row.home_name),
      soc: toNumber(row.battery_level),
      chargeState: row.charge_state == null ? null : String(row.charge_state),
    }));
  }

  async loadBayStays(nowIso: string, limit: number): Promise<BayStay[]> {
    return (await this.pool.query(BAY_STAYS_SQL, [nowIso, limit])).rows.map(toBayStay);
  }

  async loadBayStay(vehicleId: string, nowIso: string): Promise<BayStay | null> {
    const row = (await this.pool.query(BAY_STAY_SQL, [nowIso, vehicleId])).rows[0];
    return row ? toBayStay(row) : null;
  }

  async saveAlert(vehicleId: string, alert: AlertEventInput): Promise<void> {
    const statement = buildAlertUpsert(vehicleId, alert);
    await this.pool.query(statement.text, statement.values);
  }
}

function toIso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}

function toReading(ts: unknown, soc: unknown): SocReading | null {
  const value = toNumber(soc);
  return ts == null || value == null ? null : { ts: toIso(ts), soc: value };
}

function toNumber(value: unknown): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
