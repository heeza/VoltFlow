import { HttpException } from '@nestjs/common';
import type { Pool } from 'pg';
import {
  EXPORT_ALERTS_SQL, EXPORT_AUTOMATIONS_SQL, EXPORT_BATTERY_HEALTH_SQL, EXPORT_CHARGES_SQL, EXPORT_DRIVES_SQL, EXPORT_FAULTS_SQL,
  EXPORT_INSURANCE_SQL, EXPORT_LOCATIONS_SQL,
  EXPORT_PREFERENCES_SQL, EXPORT_PROFILE_SQL, EXPORT_TEMP_KEYS_SQL, EXPORT_VEHICLES_SQL,
} from './account-export-sql';

export const ACCOUNT_EXPORT_STORE = Symbol('ACCOUNT_EXPORT_STORE');

/** shortcut: the backup is one in-memory JSON document; stream it if accounts outgrow these caps. */
export const EXPORT_CAPS = {
  vehicles: 100, drives: 20_000, charges: 20_000, batteryHealth: 20_000, faults: 2_000, insurance: 100, savedLocations: 1_000,
  automationRules: 1_000, temporaryKeys: 5_000, alertEvents: 20_000,
} as const;

type Row = Record<string, unknown>;
export type ExportSection = keyof typeof EXPORT_CAPS;

export interface AccountExport {
  format: 'voltflow-backup';
  version: 1;
  exportedAt: string;
  profile: Row;
  notificationPreferences: Row | null;
  /** Sections that hit their cap; each holds the newest rows. */
  truncated: ExportSection[];
  vehicles: Row[];
  drives: Row[];
  charges: Row[];
  /** One row per car per day. */
  batteryHealth: Row[];
  /** Faults and repairs the owner wrote down (보증 지킴이). */
  faults: Row[];
  /** The car insurance the owner typed in (보험료 지킴이). */
  insurance: Row[];
  savedLocations: Row[];
  automationRules: Row[];
  temporaryKeys: Row[];
  alertEvents: Row[];
}

export interface AccountExportStore {
  /** Null when the account does not exist. */
  exportAccount(userId: string): Promise<AccountExport | null>;
}

const SECTION_SQL: Record<ExportSection, string> = {
  vehicles: EXPORT_VEHICLES_SQL, drives: EXPORT_DRIVES_SQL, charges: EXPORT_CHARGES_SQL,
  batteryHealth: EXPORT_BATTERY_HEALTH_SQL,
  faults: EXPORT_FAULTS_SQL,
  insurance: EXPORT_INSURANCE_SQL,
  savedLocations: EXPORT_LOCATIONS_SQL, automationRules: EXPORT_AUTOMATIONS_SQL,
  temporaryKeys: EXPORT_TEMP_KEYS_SQL, alertEvents: EXPORT_ALERTS_SQL,
};

type Query = (sql: string, params: unknown[]) => Promise<{ rows: Row[] }>;

/** Reads every section through `query`; the Postgres store runs it inside one read-only snapshot. */
export async function readAccountExport(query: Query, userId: string, now = new Date()): Promise<AccountExport | null> {
  const profile = (await query(EXPORT_PROFILE_SQL, [userId])).rows[0];
  if (!profile) return null;
  const sections = {} as Record<ExportSection, Row[]>;
  const truncated: ExportSection[] = [];
  for (const section of Object.keys(SECTION_SQL) as ExportSection[]) {
    const cap = EXPORT_CAPS[section];
    const { rows } = await query(SECTION_SQL[section], [userId, cap + 1]);
    if (rows.length > cap) truncated.push(section);
    sections[section] = rows.slice(0, cap);
  }
  const preferences = (await query(EXPORT_PREFERENCES_SQL, [userId])).rows[0] ?? null;
  return {
    format: 'voltflow-backup', version: 1, exportedAt: now.toISOString(), profile,
    notificationPreferences: preferences, truncated, ...sections,
  };
}

export class PostgresAccountExportStore implements AccountExportStore {
  constructor(private readonly pool: Pool | null) {}

  async exportAccount(userId: string): Promise<AccountExport | null> {
    if (!this.pool) throw new HttpException({ error: 'account_storage_unavailable' }, 503);
    const client = await this.pool.connect();
    try {
      // One snapshot so a drive and its vehicle cannot come from different moments.
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const result = await readAccountExport((sql, params) => client.query(sql, params), userId);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}
