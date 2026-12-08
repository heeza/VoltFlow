import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { createClient } from 'redis';

/**
 * Integration tests talk to the docker-compose Postgres/Redis (infra/docker-compose.yml).
 * They are skipped unless INTEGRATION_DATABASE_URL / INTEGRATION_REDIS_URL are set AND reachable,
 * so `npm test` stays green offline. `npm run test:integration` sets compose defaults and
 * INTEGRATION_REQUIRED=1, which turns "not reachable" into a failure instead of a skip.
 */
export const INTEGRATION_REQUIRED = process.env.INTEGRATION_REQUIRED === '1';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Refuse non-local targets: these tests insert and delete rows. */
export function assertLocalTarget(rawUrl: string, label: string): void {
  if (process.env.INTEGRATION_ALLOW_REMOTE === '1') return;
  const host = new URL(rawUrl).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`${label} host is not local; set INTEGRATION_ALLOW_REMOTE=1 only for a disposable database`);
  }
}

export async function probePostgres(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  assertLocalTarget(url, 'INTEGRATION_DATABASE_URL');
  const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 2_000 });
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await pool.end().catch(() => undefined);
  }
}

export async function probeRedis(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  assertLocalTarget(url, 'INTEGRATION_REDIS_URL');
  const client = createClient({ url, socket: { connectTimeout: 2_000, reconnectStrategy: false } });
  client.on('error', () => undefined);
  try {
    await client.connect();
    await client.ping();
    return true;
  } catch {
    return false;
  } finally {
    if (client.isOpen) await client.quit().catch(() => undefined);
  }
}

export function testId(prefix: string): string {
  return `${prefix}${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

/** Throws when the run is required (npm run test:integration) but the service is down. */
export function requireOrSkip(name: string, reachable: boolean): void {
  if (!reachable && INTEGRATION_REQUIRED) {
    throw new Error(`${name} is not reachable but INTEGRATION_REQUIRED=1 (start it with: cd infra && docker compose up -d)`);
  }
}

/** Plan limits are enforced per user; tests of non-quota behaviour run as an active PRO subscriber. */
export async function grantPro(pool: Pool, userId: string): Promise<void> {
  await pool.query(
    `INSERT INTO subscriptions (user_id, plan_code, expires_at) VALUES ($1, 'pro_monthly', now() + interval '1 day')`,
    [userId],
  );
}
