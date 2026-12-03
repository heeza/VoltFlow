import { randomUUID } from 'crypto';
import type { Pool } from 'pg';

export interface StoredTeslaAccount {
  id: string;
  userId: string;
  teslaUserSub: string;
  region: string;
  accessTokenEnc: Buffer;
  refreshTokenEnc: Buffer;
  tokenExpiresAt: Date;
}

export interface TeslaAccountRepository {
  upsert(account: Omit<StoredTeslaAccount, 'id'>): Promise<StoredTeslaAccount>;
  findById(id: string): Promise<StoredTeslaAccount | null>;
}

export class InMemoryTeslaAccountRepository implements TeslaAccountRepository {
  readonly accounts = new Map<string, StoredTeslaAccount>();

  async upsert(account: Omit<StoredTeslaAccount, 'id'>): Promise<StoredTeslaAccount> {
    const existing = [...this.accounts.values()].find(
      (row) => row.userId === account.userId && row.teslaUserSub === account.teslaUserSub,
    );
    const stored: StoredTeslaAccount = {
      id: existing?.id ?? randomUUID(),
      ...account,
      accessTokenEnc: Buffer.from(account.accessTokenEnc),
      refreshTokenEnc: Buffer.from(account.refreshTokenEnc),
    };
    this.accounts.set(stored.id, stored);
    return stored;
  }

  async findById(id: string): Promise<StoredTeslaAccount | null> {
    const found = this.accounts.get(id);
    return found ? { ...found, accessTokenEnc: Buffer.from(found.accessTokenEnc), refreshTokenEnc: Buffer.from(found.refreshTokenEnc) } : null;
  }
}

export const TESLA_ACCOUNT_UPSERT_SQL = `
INSERT INTO tesla_accounts (
  user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at
) VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (user_id, tesla_user_sub) DO UPDATE SET
  region = EXCLUDED.region,
  access_token_enc = EXCLUDED.access_token_enc,
  refresh_token_enc = EXCLUDED.refresh_token_enc,
  token_expires_at = EXCLUDED.token_expires_at,
  updated_at = NOW()
RETURNING id
`.trim();

export class PostgresTeslaAccountRepository implements TeslaAccountRepository {
  constructor(private readonly pool: Pool) {}

  async upsert(account: Omit<StoredTeslaAccount, 'id'>): Promise<StoredTeslaAccount> {
    const result = await this.pool.query(TESLA_ACCOUNT_UPSERT_SQL, [
      account.userId,
      account.teslaUserSub,
      account.region,
      account.accessTokenEnc,
      account.refreshTokenEnc,
      account.tokenExpiresAt,
    ]);
    const id = result.rows[0]?.id;
    if (typeof id !== 'string') throw new Error('tesla_account_persist_failed');
    return { id, ...account };
  }

  async findById(id: string): Promise<StoredTeslaAccount | null> {
    const result = await this.pool.query(
      `SELECT id, user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at
       FROM tesla_accounts WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      teslaUserSub: String(row.tesla_user_sub),
      region: String(row.region),
      accessTokenEnc: Buffer.from(row.access_token_enc),
      refreshTokenEnc: Buffer.from(row.refresh_token_enc),
      tokenExpiresAt: new Date(row.token_expires_at),
    };
  }
}
