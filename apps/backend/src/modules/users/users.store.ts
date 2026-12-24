import { HttpException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { SocialIdentity } from './social-identity.service';
import {
  CREATE_FAMILY_SQL, CREATE_REFRESH_SQL, DELETE_USER_CARS_SQL, DELETE_USER_SQL, GET_REFRESH_SQL, GET_USER_SQL, LOCK_FAMILY_SQL, LOCK_USER_SQL,
  LOGOUT_SQL, REVOKE_FAMILY_SQL, UPSERT_USER_SQL, USE_REFRESH_SQL,
} from './users-sql';

export const USERS_STORE = Symbol('USERS_STORE');
export const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export interface UserAccount {
  id: string;
  email: string | null;
  provider: string;
  created_at: Date;
}

export interface UsersStore {
  startSession(identity: SocialIdentity, hash: string): Promise<string>;
  rotateRefresh(hash: string, successorHash: string): Promise<string | null>;
  logout(userId: string, hash: string): Promise<void>;
  find(userId: string): Promise<UserAccount | null>;
  delete(userId: string): Promise<boolean>;
}

export class PostgresUsersStore implements UsersStore {
  constructor(private readonly pool: Pool | null) {}

  async startSession(identity: SocialIdentity, hash: string): Promise<string> {
    return this.transaction(async (client) => {
      const result = await client.query<{ id: string }>(UPSERT_USER_SQL, [identity.provider, identity.subject, identity.email]);
      const { id: userId } = result.rows[0];
      const familyId = randomUUID();
      await client.query(CREATE_FAMILY_SQL, [familyId, userId]);
      await client.query(CREATE_REFRESH_SQL, [hash, familyId]);
      return userId;
    });
  }

  async rotateRefresh(hash: string, successorHash: string): Promise<string | null> {
    return this.transaction(async (client) => {
      const locked = await client.query<{ id: string; user_id: string; revoked_at: Date | null }>(LOCK_FAMILY_SQL, [hash]);
      const family = locked.rows[0];
      if (!family || family.revoked_at) return null;

      // Read after locking so a competing rotation's used_at is visible.
      const result = await client.query<{ used_at: Date | null; expired: boolean }>(GET_REFRESH_SQL, [hash]);
      const token = result.rows[0];
      if (token.used_at) {
        await client.query(REVOKE_FAMILY_SQL, [family.id]);
        return null;
      }
      if (token.expired) return null;

      await client.query(USE_REFRESH_SQL, [hash]);
      await client.query(CREATE_REFRESH_SQL, [successorHash, family.id]);
      return family.user_id;
    });
  }

  async logout(userId: string, hash: string): Promise<void> {
    if (UUID_PATTERN.test(userId)) await this.database().query(LOGOUT_SQL, [hash, userId]);
  }

  async find(userId: string): Promise<UserAccount | null> {
    if (!UUID_PATTERN.test(userId)) return null;
    const result = await this.database().query<UserAccount>(GET_USER_SQL, [userId]);
    return result.rows[0] ?? null;
  }

  async delete(userId: string): Promise<boolean> {
    if (!UUID_PATTERN.test(userId)) return false;
    try {
      return await this.transaction(async (client) => {
        // Telemetry writes lock the user before the car; the same order here cannot deadlock with them.
        await client.query(LOCK_USER_SQL, [userId]);
        await client.query(DELETE_USER_CARS_SQL, [userId]);
        return (await client.query(DELETE_USER_SQL, [userId])).rowCount === 1;
      });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === '23503') {
        throw new HttpException({ error: 'account_deletion_conflict' }, 409);
      }
      throw error;
    }
  }

  private database(): Pool {
    if (!this.pool) throw new HttpException({ error: 'account_storage_unavailable' }, 503);
    return this.pool;
  }

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.database().connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      const result = await work(client);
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
