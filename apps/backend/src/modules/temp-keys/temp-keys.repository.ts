import type { Pool } from 'pg';
import {
  APPEND_TEMP_KEY_USAGE_SQL,
  FIND_ACTIVE_TEMP_KEY_SQL,
  INSERT_TEMP_KEY_SQL,
  LIST_TEMP_KEYS_SQL,
  LOCK_KEY_CREATOR_SQL,
  LOCK_OWNED_VEHICLE_SQL,
  REVOKE_TEMP_KEY_SQL,
  TEMP_KEY_USAGE_SQL,
} from './temp-keys-sql';

export const TEMP_KEY_SCOPES = ['unlock', 'lock', 'trunk', 'frunk', 'flash_lights', 'honk'] as const;
export type TempKeyScope = typeof TEMP_KEY_SCOPES[number];

/**
 * Commands a guest needs to get into, load or secure the car are worth waking it for.
 * Honk and flash only help find a car, so they answer `vehicle_asleep` instead (Sleep Guard, docs/01 §5).
 */
export const WAKING_TEMP_KEY_SCOPES: ReadonlySet<TempKeyScope> = new Set<TempKeyScope>(['unlock', 'lock', 'trunk', 'frunk']);

export interface CreateTempKey {
  label: string | null;
  scopes: TempKeyScope[];
  expiresInMinutes: number;
}

export interface TempKeySummary {
  id: string;
  label: string | null;
  scopes: TempKeyScope[];
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
}

export interface PublicTempKey {
  label: string | null;
  vehicle_display_name: string | null;
  scopes: TempKeyScope[];
  expires_at: Date;
}

export interface ActiveTempKey extends PublicTempKey {
  id: string;
  vehicle_id: string;
}

export interface TempKeyUsage {
  time: string;
  command: TempKeyScope | null;
  accepted: boolean;
  reason: string | null;
}

export interface TempKeyStore {
  create(
    userId: string, vehicleId: string, tokenHash: string, input: CreateTempKey, monthlyLimit: number,
  ): Promise<TempKeySummary | 'limit' | 'plan_limit' | null>;
  list(userId: string, vehicleId: string): Promise<TempKeySummary[]>;
  revoke(userId: string, vehicleId: string, keyId: string): Promise<boolean>;
  usage(userId: string, vehicleId: string, keyId: string): Promise<TempKeyUsage[] | null>;
  findActive(tokenHash: string): Promise<ActiveTempKey | null>;
  appendUsage(keyId: string, entry: TempKeyUsage): Promise<void>;
}

export class PostgresTempKeyStore implements TempKeyStore {
  constructor(private readonly pool: Pool) {}

  async create(userId: string, vehicleId: string, tokenHash: string, input: CreateTempKey, monthlyLimit: number) {
    const client = await this.pool.connect();
    let discardConnection = false;
    try {
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      await client.query(LOCK_KEY_CREATOR_SQL, [userId]);
      const locked = await client.query(LOCK_OWNED_VEHICLE_SQL, [vehicleId, userId]);
      if (!locked.rowCount) {
        await client.query('ROLLBACK');
        return null;
      }
      const { rows: [{ reached, ...key }] } = await client.query<TempKeySummary & { reached: boolean }>(INSERT_TEMP_KEY_SQL, [
        vehicleId, userId, tokenHash, input.label, input.scopes, input.expiresInMinutes,
        Number.isFinite(monthlyLimit) ? monthlyLimit : null,
      ]);
      await client.query('COMMIT');
      if (reached) return 'plan_limit';
      return key.id ? key : 'limit';
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        discardConnection = true;
      }
      throw error;
    } finally {
      client.release(discardConnection);
    }
  }

  async list(userId: string, vehicleId: string) {
    const result = await this.pool.query<TempKeySummary>(LIST_TEMP_KEYS_SQL, [vehicleId, userId]);
    return result.rows;
  }

  async revoke(userId: string, vehicleId: string, keyId: string) {
    const result = await this.pool.query(REVOKE_TEMP_KEY_SQL, [vehicleId, userId, keyId]);
    return (result.rowCount ?? 0) > 0;
  }

  async usage(userId: string, vehicleId: string, keyId: string) {
    const result = await this.pool.query<{ usage_logs: TempKeyUsage[] }>(TEMP_KEY_USAGE_SQL, [vehicleId, userId, keyId]);
    return result.rows[0]?.usage_logs ?? null;
  }

  async findActive(tokenHash: string) {
    const result = await this.pool.query<ActiveTempKey>(FIND_ACTIVE_TEMP_KEY_SQL, [tokenHash]);
    return result.rows[0] ?? null;
  }

  async appendUsage(keyId: string, entry: TempKeyUsage) {
    await this.pool.query(APPEND_TEMP_KEY_USAGE_SQL, [keyId, JSON.stringify(entry)]);
  }
}
