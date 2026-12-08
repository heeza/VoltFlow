import type { Pool } from 'pg';
import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';
import { buildAlertUpsert } from '../tesla/telemetry/telemetry-sql';
import {
  LOAD_HOME_PARKED_VEHICLES_SQL,
  LOAD_PARK_START_SOC_SQL,
  LOAD_PARKED_SENTRY_SQL,
  LOAD_PARKED_SOC_READINGS_SQL,
  LOAD_PARKED_VEHICLES_SQL,
} from './alerts-sql';
import type { HomeParkedSnapshot, ParkedWindow } from './safety-alerts';

const HOME_SNAPSHOT_LOOKBACK_DAYS = 30;
const DAY_MS = 86_400_000;

export interface SafetyAlertStore {
  loadParkedWindows(limit: number): Promise<ParkedWindow[]>;
  loadHomeParkedSnapshots(nowIso: string, limit: number): Promise<HomeParkedSnapshot[]>;
  /** Idempotent per `metadata.dedupe_key`: a repeat updates the row it already created. */
  saveAlert(vehicleId: string, alert: AlertEventInput): Promise<void>;
}

/** Test double. Seed it directly. */
export class InMemorySafetyAlertStore implements SafetyAlertStore {
  readonly parked: ParkedWindow[] = [];
  readonly home: HomeParkedSnapshot[] = [];
  readonly alerts = new Map<string, { vehicleId: string; alert: AlertEventInput }>();

  async loadParkedWindows(limit: number): Promise<ParkedWindow[]> {
    return this.parked.slice(0, limit);
  }

  async loadHomeParkedSnapshots(_nowIso: string, limit: number): Promise<HomeParkedSnapshot[]> {
    return this.home.slice(0, limit);
  }

  async saveAlert(vehicleId: string, alert: AlertEventInput): Promise<void> {
    this.alerts.set(`${vehicleId}|${alert.dedupeKey}`, { vehicleId, alert });
  }
}

export class PostgresSafetyAlertStore implements SafetyAlertStore {
  constructor(private readonly pool: Pool) {}

  async loadParkedWindows(limit: number): Promise<ParkedWindow[]> {
    const parked = await this.pool.query(LOAD_PARKED_VEHICLES_SQL, [limit]);
    const windows: ParkedWindow[] = [];
    for (const row of parked.rows) {
      windows.push(await this.loadParkedWindow(String(row.vehicle_id), toIso(row.park_started_at)));
    }
    return windows;
  }

  async loadHomeParkedSnapshots(nowIso: string, limit: number): Promise<HomeParkedSnapshot[]> {
    const since = new Date(Date.parse(nowIso) - HOME_SNAPSHOT_LOOKBACK_DAYS * DAY_MS).toISOString();
    const result = await this.pool.query(LOAD_HOME_PARKED_VEHICLES_SQL, [since, limit]);
    return result.rows.map((row) => ({
      vehicleId: String(row.vehicle_id),
      homeName: String(row.home_name),
      soc: toNumber(row.battery_level),
      chargeState: row.charge_state == null ? null : String(row.charge_state),
    }));
  }

  async saveAlert(vehicleId: string, alert: AlertEventInput): Promise<void> {
    const statement = buildAlertUpsert(vehicleId, alert);
    await this.pool.query(statement.text, statement.values);
  }

  private async loadParkedWindow(vehicleId: string, parkStartedAt: string): Promise<ParkedWindow> {
    const [start, readings, sentry] = await Promise.all([
      this.pool.query(LOAD_PARK_START_SOC_SQL, [vehicleId, parkStartedAt]),
      this.pool.query(LOAD_PARKED_SOC_READINGS_SQL, [vehicleId, parkStartedAt]),
      this.pool.query(LOAD_PARKED_SENTRY_SQL, [vehicleId, parkStartedAt]),
    ]);
    const sentryMode = sentry.rows[0]?.sentry_mode;
    return {
      vehicleId,
      parkStartedAt,
      startSoc: toNumber(start.rows[0]?.battery_level),
      readings: readings.rows.map((row) => ({ ts: toIso(row.ts), soc: Number(row.battery_level) })),
      sentryMode: typeof sentryMode === 'boolean' ? sentryMode : null,
    };
  }
}

function toIso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}

function toNumber(value: unknown): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
