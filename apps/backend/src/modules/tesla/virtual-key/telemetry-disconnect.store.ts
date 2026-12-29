import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';

export interface PendingDisconnectTokens {
  accessTokenEnc: Buffer;
  refreshTokenEnc: Buffer;
  tokenExpiresAt: Date;
}

export interface DueTelemetryDisconnect extends PendingDisconnectTokens {
  id: string;
  vin: string;
  attempts: number;
}

export interface PurgeObsoleteResult {
  expired: number;
  reregistered: number;
}

export interface TelemetryDisconnectStore {
  enqueueForVehicle(vehicleId: string, lastError: string, nextAttemptAt: Date): Promise<boolean>;
  purgeObsolete(now: Date): Promise<PurgeObsoleteResult>;
  findDue(now: Date, limit: number): Promise<DueTelemetryDisconnect[]>;
  remove(id: string): Promise<void>;
  reschedule(id: string, nextAttemptAt: Date, lastError: string, updatedTokens?: PendingDisconnectTokens): Promise<void>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const ENQUEUE_DISCONNECT_SQL = `
INSERT INTO pending_telemetry_disconnects (vin, access_token_enc, refresh_token_enc, token_expires_at, last_error, next_attempt_at, expires_at)
SELECT v.vin, a.access_token_enc, a.refresh_token_enc, a.token_expires_at, $2, $3, NOW() + INTERVAL '7 days'
FROM vehicles v
INNER JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE v.id = $1 AND v.vin NOT LIKE '%#retired:%'
ON CONFLICT (vin) DO UPDATE SET
  access_token_enc = EXCLUDED.access_token_enc,
  refresh_token_enc = EXCLUDED.refresh_token_enc,
  token_expires_at = EXCLUDED.token_expires_at,
  attempts = 0,
  last_error = EXCLUDED.last_error,
  next_attempt_at = EXCLUDED.next_attempt_at,
  expires_at = EXCLUDED.expires_at
RETURNING id
`.trim();

const PURGE_REREGISTERED_SQL = `
DELETE FROM pending_telemetry_disconnects d
WHERE EXISTS (
  SELECT 1 FROM vehicles v
  WHERE v.vin = d.vin AND v.vin NOT LIKE '%#retired:%'
)
`.trim();

const PURGE_EXPIRED_SQL = `
DELETE FROM pending_telemetry_disconnects
WHERE expires_at <= $1
`.trim();

const FIND_DUE_SQL = `
SELECT id, vin, access_token_enc, refresh_token_enc, token_expires_at, attempts
FROM pending_telemetry_disconnects
WHERE next_attempt_at <= $1 AND expires_at > $1
ORDER BY next_attempt_at ASC
LIMIT $2
`.trim();

const REMOVE_SQL = `DELETE FROM pending_telemetry_disconnects WHERE id = $1`;

const RESCHEDULE_SQL = `
UPDATE pending_telemetry_disconnects
SET attempts = attempts + 1,
    next_attempt_at = $2,
    last_error = $3,
    access_token_enc = COALESCE($4, access_token_enc),
    refresh_token_enc = COALESCE($5, refresh_token_enc),
    token_expires_at = COALESCE($6, token_expires_at)
WHERE id = $1
`.trim();

export class MemoryTelemetryDisconnectStore implements TelemetryDisconnectStore {
  readonly items = new Map<string, DueTelemetryDisconnect & { nextAttemptAt: Date; expiresAt: Date; lastError: string }>();

  async enqueueForVehicle(): Promise<boolean> {
    return false;
  }

  seed(item: DueTelemetryDisconnect & { nextAttemptAt: Date; expiresAt: Date; lastError?: string }): void {
    this.items.set(item.id, { ...item, lastError: item.lastError ?? '' });
  }

  async purgeObsolete(now: Date): Promise<PurgeObsoleteResult> {
    let expired = 0;
    for (const [id, item] of this.items) {
      if (item.expiresAt.getTime() <= now.getTime()) {
        this.items.delete(id);
        expired += 1;
      }
    }
    return { expired, reregistered: 0 };
  }

  async findDue(now: Date, limit: number): Promise<DueTelemetryDisconnect[]> {
    return [...this.items.values()]
      .filter((item) => item.nextAttemptAt.getTime() <= now.getTime() && item.expiresAt.getTime() > now.getTime())
      .sort((a, b) => a.nextAttemptAt.getTime() - b.nextAttemptAt.getTime())
      .slice(0, limit);
  }

  async remove(id: string): Promise<void> {
    this.items.delete(id);
  }

  async reschedule(id: string, nextAttemptAt: Date, lastError: string, updatedTokens?: PendingDisconnectTokens): Promise<void> {
    const item = this.items.get(id);
    if (!item) return;
    item.attempts += 1;
    item.nextAttemptAt = nextAttemptAt;
    item.lastError = lastError;
    if (updatedTokens) {
      item.accessTokenEnc = updatedTokens.accessTokenEnc;
      item.refreshTokenEnc = updatedTokens.refreshTokenEnc;
      item.tokenExpiresAt = updatedTokens.tokenExpiresAt;
    }
  }
}

export class PostgresTelemetryDisconnectStore implements TelemetryDisconnectStore {
  constructor(private readonly pool: Pool) {}

  async enqueueForVehicle(vehicleId: string, lastError: string, nextAttemptAt: Date): Promise<boolean> {
    if (!UUID_RE.test(vehicleId)) return false;
    const result = await this.pool.query(ENQUEUE_DISCONNECT_SQL, [vehicleId, lastError.slice(0, 200), nextAttemptAt]);
    return (result.rowCount ?? 0) > 0;
  }

  async purgeObsolete(now: Date): Promise<PurgeObsoleteResult> {
    const reregistered = (await this.pool.query(PURGE_REREGISTERED_SQL)).rowCount ?? 0;
    const expired = (await this.pool.query(PURGE_EXPIRED_SQL, [now])).rowCount ?? 0;
    return { expired, reregistered };
  }

  async findDue(now: Date, limit: number): Promise<DueTelemetryDisconnect[]> {
    const result = await this.pool.query(FIND_DUE_SQL, [now, limit]);
    return result.rows.map((row) => ({
      id: String(row.id),
      vin: String(row.vin),
      accessTokenEnc: asBuffer(row.access_token_enc),
      refreshTokenEnc: asBuffer(row.refresh_token_enc),
      tokenExpiresAt: new Date(row.token_expires_at as string | Date),
      attempts: Number(row.attempts),
    }));
  }

  async remove(id: string): Promise<void> {
    await this.pool.query(REMOVE_SQL, [id]);
  }

  async reschedule(id: string, nextAttemptAt: Date, lastError: string, updatedTokens?: PendingDisconnectTokens): Promise<void> {
    await this.pool.query(RESCHEDULE_SQL, [
      id,
      nextAttemptAt,
      lastError.slice(0, 200),
      updatedTokens?.accessTokenEnc ?? null,
      updatedTokens?.refreshTokenEnc ?? null,
      updatedTokens?.tokenExpiresAt ?? null,
    ]);
  }
}

function asBuffer(value: unknown): Buffer {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  return Buffer.alloc(0);
}

@Injectable()
export class NestTelemetryDisconnectStore implements TelemetryDisconnectStore {
  private readonly inner: TelemetryDisconnectStore;

  constructor(
    @Inject(TESLA_CONFIG) config: TeslaConfig,
    @Inject(POSTGRES_POOL) pool: Pool | null,
  ) {
    this.inner = config.persistence === 'postgres' && pool
      ? new PostgresTelemetryDisconnectStore(pool)
      : new MemoryTelemetryDisconnectStore();
  }

  enqueueForVehicle(vehicleId: string, lastError: string, nextAttemptAt: Date): Promise<boolean> {
    return this.inner.enqueueForVehicle(vehicleId, lastError, nextAttemptAt);
  }

  purgeObsolete(now: Date): Promise<PurgeObsoleteResult> {
    return this.inner.purgeObsolete(now);
  }

  findDue(now: Date, limit: number): Promise<DueTelemetryDisconnect[]> {
    return this.inner.findDue(now, limit);
  }

  remove(id: string): Promise<void> {
    return this.inner.remove(id);
  }

  reschedule(id: string, nextAttemptAt: Date, lastError: string, updatedTokens?: PendingDisconnectTokens): Promise<void> {
    return this.inner.reschedule(id, nextAttemptAt, lastError, updatedTokens);
  }
}
