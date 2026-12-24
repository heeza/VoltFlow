import { HttpException } from '@nestjs/common';
import type { Pool } from 'pg';
import { UUID_PATTERN } from '../users/users.store';
import {
  DELETE_OLD_USE_LOG_SQL, ERASE_SAMPLE_LOCATIONS_SQL, ERASE_TRIP_LOCATIONS_SQL, FINISH_ERASURE_SQL, GET_CONSENT_SQL,
  LIST_USE_LOG_SQL, LOCK_CONSENT_SQL, OUTDATED_CONFIGS_SQL, OWN_VEHICLE_REFS_SQL, PENDING_ERASURES_SQL, SET_CONSENT_SQL,
} from './location-consent-sql';
import { LOG_ACCOUNT_VIEW_SQL, LOG_LOCATION_USE_SQL, type LocationUseKind } from './location-use-sql';

export type ConsentStatus = 'NONE' | 'AGREED' | 'PAUSED';
export interface LocationConsent { status: ConsentStatus; changedAt: Date | null }
export interface LocationUseRecord {
  kind: LocationUseKind;
  vehicleId: string;
  vehicleName: string | null;
  hour: Date;
  firstAt: Date;
  lastAt: Date;
}

type Action = 'AGREED' | 'PAUSED' | 'RESUMED' | 'WITHDRAWN';

export class LocationConsentStore {
  constructor(private readonly pool: Pool | null) {}

  get available(): boolean {
    return this.pool !== null;
  }

  async get(userId: string): Promise<LocationConsent> {
    return found((await this.database(userId).query<LocationConsent>(GET_CONSENT_SQL, [userId])).rows[0]);
  }

  /** Telemetry writes hold a share lock on the user row, so none that still saw the old answer can land after this. */
  async change(userId: string, to: ConsentStatus, termsVersion: string): Promise<LocationConsent> {
    const client = await this.database(userId).connect();
    try {
      await client.query('BEGIN');
      const current = found((await client.query<LocationConsent>(LOCK_CONSENT_SQL, [userId])).rows[0]);
      let result = current;
      if (current.status !== to) {
        if (to === 'PAUSED' && current.status === 'NONE') throw new HttpException({ error: 'location_consent_required' }, 409);
        result = (await client.query<LocationConsent>(SET_CONSENT_SQL, [userId, to, actionFor(current.status, to), termsVersion])).rows[0];
        if (to === 'NONE') for (const sql of ERASE_TRIP_LOCATIONS_SQL) await client.query(sql, [userId]);
      }
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async vehicles(userId: string): Promise<Array<{ id: string; vin: string }>> {
    return (await this.database(userId).query<{ id: string; vin: string }>(OWN_VEHICLE_REFS_SQL, [userId])).rows;
  }

  async finishErasures(): Promise<void> {
    if (!this.pool) return;
    const pending = await this.pool.query<{ userId: string; until: Date }>(PENDING_ERASURES_SQL);
    for (const { userId, until } of pending.rows) {
      await this.pool.query(ERASE_SAMPLE_LOCATIONS_SQL, [userId, until]);
      await this.pool.query(FINISH_ERASURE_SQL, [userId, until]);
    }
  }

  async deleteOldRecords(): Promise<void> {
    await this.pool?.query(DELETE_OLD_USE_LOG_SQL);
  }

  async outdatedConfigs(): Promise<string[]> {
    if (!this.pool) return [];
    return (await this.pool.query<{ id: string }>(OUTDATED_CONFIGS_SQL)).rows.map(({ id }) => id);
  }

  async records(userId: string, before: string | null, limit: number): Promise<LocationUseRecord[]> {
    return (await this.database(userId).query<LocationUseRecord>(LIST_USE_LOG_SQL, [userId, before, limit])).rows;
  }

  async logView(userId: string, vehicleId: string | null): Promise<void> {
    if (!this.pool) return;
    if (vehicleId) await this.pool.query(LOG_LOCATION_USE_SQL, [[vehicleId], 'VIEW']);
    else await this.pool.query(LOG_ACCOUNT_VIEW_SQL, [userId]);
  }

  private database(userId: string): Pool {
    if (!this.pool) throw new HttpException({ error: 'account_storage_unavailable' }, 503);
    if (!UUID_PATTERN.test(userId)) throw new HttpException({ error: 'account_not_found' }, 404);
    return this.pool;
  }
}

function found(row: LocationConsent | undefined): LocationConsent {
  if (!row) throw new HttpException({ error: 'account_not_found' }, 404);
  return row;
}

function actionFor(from: ConsentStatus, to: ConsentStatus): Action {
  if (to === 'NONE') return 'WITHDRAWN';
  if (to === 'PAUSED') return 'PAUSED';
  return from === 'PAUSED' ? 'RESUMED' : 'AGREED';
}
