import { createHash, randomBytes, randomUUID } from 'crypto';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../../src/modules/auth/access-token';
import { AuthModule } from '../../src/modules/auth/auth.module';
import { TempKeysModule } from '../../src/modules/temp-keys/temp-keys.module';
import { TempKeyRateLimiter } from '../../src/modules/temp-keys/temp-key-rate-limiter';
import { grantPro, probePostgres, probeRedis, requireOrSkip, testId } from './helpers';

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;
const redisUrl = process.env.INTEGRATION_REDIS_URL;
const [postgresReady, redisReady] = await Promise.all([probePostgres(databaseUrl), probeRedis(redisUrl)]);
requireOrSkip('Postgres', postgresReady);
requireOrSkip('Redis', redisReady);

const secret = 'voltflow-temp-key-integration-secret';
const issuer = 'temp-keys-integration';
const ownerId = randomUUID();
const strangerId = randomUUID();
const freeId = randomUUID();
const ownerToken = signAccessToken({ userId: ownerId, issuer }, secret);
const strangerToken = signAccessToken({ userId: strangerId, issuer }, secret);
const createBody = { scopes: ['unlock'], expiresInMinutes: 5 };
const notFound = { error: 'temp_key_not_found' };

@Module({ imports: [AuthModule, TempKeysModule] })
class IntegrationModule {}

describe.skipIf(!postgresReady)('Temporary keys HTTP API and Postgres', () => {
  let app: INestApplication;
  let baseUrl: string;
  let pool: Pool;
  let vehicleId: string;
  let secondVehicleId: string;

  beforeAll(async () => {
    vi.stubEnv('TESLA_PERSISTENCE', 'postgres');
    vi.stubEnv('DATABASE_URL', databaseUrl);
    vi.stubEnv('TESLA_FLEET_API_ENABLED', 'false');
    vi.stubEnv('TELEMETRY_WORKER_ENABLED', 'false');
    vi.stubEnv('TESLA_OAUTH_STATE_STORE', 'memory');
    vi.stubEnv('REDIS_URL', undefined);
    vi.stubEnv('VOLTFLOW_AUTH_SECRET', secret);
    vi.stubEnv('VOLTFLOW_AUTH_ISSUER', issuer);
    vi.stubEnv('TEMP_KEY_PUBLIC_BASE_URL', 'https://keys.example.invalid/');
    pool = new Pool({ connectionString: databaseUrl });
    const account = await insertOwner(pool, ownerId);
    await insertOwner(pool, strangerId);
    await grantPro(pool, ownerId);
    vehicleId = await insertVehicle(pool, account);
    secondVehicleId = await insertVehicle(pool, account);
    app = await NestFactory.create(IntegrationModule, { logger: false });
    app.setGlobalPrefix('api/v1');
    await app.listen(0, '127.0.0.1');
    baseUrl = (await app.getUrl()) + '/api/v1';
  });

  afterAll(async () => {
    try {
      await app?.close();
      await pool?.query('DELETE FROM temporary_keys WHERE created_by = ANY($1::uuid[])', [[ownerId, freeId]]);
      await pool?.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[ownerId, strangerId, freeId]]);
    } finally {
      await pool?.end();
      vi.unstubAllEnvs();
    }
  });

  async function call(path: string, { method = 'GET', jwt, body }: {
    method?: string;
    jwt?: string;
    body?: unknown;
  } = {}) {
    const headers: Record<string, string> = {};
    if (jwt) headers.Authorization = `Bearer ${jwt}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(baseUrl + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, body: response.status === 204 ? null : await response.json() };
  }

  function ownerPath(vehicle = vehicleId) {
    return `/vehicles/${vehicle}/temp-keys`;
  }

  function createKey(body: unknown = createBody, vehicle = vehicleId) {
    return call(ownerPath(vehicle), { method: 'POST', jwt: ownerToken, body });
  }

  function publicPath(token: string) {
    return `/public/temp-keys/${token}`;
  }

  it('issues the token once, stores its hash, and publishes only shareable metadata', async () => {
    const created = await createKey({ ...createBody, label: '발렛' });
    expect(created.status).toBe(201);
    const { id, token, expires_at } = created.body;
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(created.body.shareUrl).toBe(`https://keys.example.invalid/k/${token}`);
    const stored = await pool.query('SELECT access_token, created_by FROM temporary_keys WHERE id = $1', [id]);
    expect(stored.rows).toEqual([{ access_token: createHash('sha256').update(token).digest('hex'), created_by: ownerId }]);

    const list = await call(ownerPath(), { jwt: ownerToken });
    expect(list.status).toBe(200);
    expect(list.body).toContainEqual({ id, label: '발렛', scopes: ['unlock'], expires_at,
      revoked_at: null, created_at: expect.any(String) });
    expect(JSON.stringify(list.body)).not.toContain(token);
    const metadata = await call(publicPath(token));
    expect(metadata).toEqual({ status: 200, body: {
      label: '발렛', vehicle_display_name: '테스트 차량', scopes: ['unlock'], expires_at,
    } });
  });

  it('requires JWT ownership and binds key IDs to the path vehicle', async () => {
    const { body: { id, token } } = await createKey();
    expect((await call(ownerPath())).status).toBe(401);
    expect((await call(ownerPath(), { jwt: strangerToken })).status).toBe(404);
    expect((await call(ownerPath(), { method: 'POST', jwt: strangerToken, body: createBody })).status).toBe(404);
    expect((await call(`${ownerPath()}/${id}`, { method: 'DELETE', jwt: strangerToken })).status).toBe(404);
    expect((await call(`${ownerPath()}/${id}/usage`, { jwt: strangerToken })).status).toBe(404);
    expect((await call(`${ownerPath(secondVehicleId)}/${id}`, { method: 'DELETE', jwt: ownerToken })).status).toBe(404);
    expect((await call(`${ownerPath(secondVehicleId)}/${id}/usage`, { jwt: ownerToken })).status).toBe(404);
    expect((await call(`${ownerPath()}/not-a-uuid/usage`, { jwt: ownerToken })).status).toBe(404);
    expect((await call(publicPath(token))).status).toBe(200);
  });

  it('returns the same missing-key response for revoked, expired, unknown and malformed tokens', async () => {
    const { body: revoked } = await createKey();
    const { body: expired } = await createKey();
    const revokePath = `${ownerPath()}/${revoked.id}`;
    expect((await call(revokePath, { method: 'DELETE', jwt: ownerToken })).status).toBe(204);
    expect((await call(revokePath, { method: 'DELETE', jwt: ownerToken })).status).toBe(204);
    const stored = await pool.query('SELECT revoked_at FROM temporary_keys WHERE id = $1', [revoked.id]);
    expect(stored.rows[0].revoked_at).toBeInstanceOf(Date);
    await pool.query("UPDATE temporary_keys SET expires_at = now() - interval '1 second' WHERE id = $1", [expired.id]);

    for (const token of [revoked.token, expired.token, randomBytes(32).toString('base64url'), 'invalid-token']) {
      expect(await call(publicPath(token))).toEqual({ status: 404, body: notFound });
      expect(await call(`${publicPath(token)}/command`, { method: 'POST', body: { command: 'unlock' } }))
        .toEqual({ status: 404, body: notFound });
    }
  });

  it('limits a Free account to one key per KST month across its vehicles, even under concurrent creates', async () => {
    const account = await insertOwner(pool, freeId);
    const vehicles = [await insertVehicle(pool, account), await insertVehicle(pool, account)];
    const jwt = signAccessToken({ userId: freeId, issuer }, secret);
    const create = (vehicle: string) => call(ownerPath(vehicle), { method: 'POST', jwt, body: createBody });
    const responses = await Promise.all(vehicles.map(create));
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 402]);
    expect(responses.find(({ status }) => status === 402)!.body)
      .toEqual({ error: 'plan_limit', feature: 'temporaryKeysPerMonth', limit: 1 });
    const { rows } = await pool.query('SELECT id, vehicle_id FROM temporary_keys WHERE created_by = $1', [freeId]);
    expect(rows).toHaveLength(1);
    expect((await call(`${ownerPath(rows[0].vehicle_id)}/${rows[0].id}`, { method: 'DELETE', jwt })).status).toBe(204);
    // Revoking does not refund the monthly allowance.
    expect((await create(vehicles[0])).status).toBe(402);
    // A key from a previous KST month no longer counts.
    await pool.query(`UPDATE temporary_keys SET created_at = created_at - interval '32 days' WHERE created_by = $1`, [freeId]);
    expect((await create(vehicles[0])).status).toBe(201);
  });

  it('caps concurrent issuance at ten and frees slots for expired or revoked keys', async () => {
    const responses = await Promise.all(Array.from({ length: 16 }, () => createKey(createBody, secondVehicleId)));
    const created = responses.filter((response) => response.status === 201);
    expect(created).toHaveLength(10);
    expect(responses.filter(({ status }) => status === 409)).toHaveLength(6);
    await pool.query("UPDATE temporary_keys SET expires_at = now() - interval '1 second' WHERE id = $1", [created[0].body.id]);
    const path = `${ownerPath(secondVehicleId)}/${created[1].body.id}`;
    expect((await call(path, { method: 'DELETE', jwt: ownerToken })).status).toBe(204);
    expect((await createKey(createBody, secondVehicleId)).status).toBe(201);
    expect((await createKey(createBody, secondVehicleId)).status).toBe(201);
    expect((await createKey(createBody, secondVehicleId)).status).toBe(409);
  });

  it('audits concurrent allowed, invalid, and out-of-scope commands and keeps the latest 200 entries', async () => {
    const { body: { id, token } } = await createKey();
    const seed = Array.from({ length: 200 }, (_, i) => ({
      time: new Date(i * 1000).toISOString(), command: 'unlock', accepted: true, reason: null,
    }));
    await pool.query('UPDATE temporary_keys SET usage_logs = $2 WHERE id = $1', [id, JSON.stringify(seed)]);
    const command = (value: string) => call(`${publicPath(token)}/command`, { method: 'POST', body: { command: value } });
    const [unlock, trunk, invalid] = await Promise.all([command('unlock'), command('trunk'), command('wake_up')]);
    expect(unlock).toEqual({ status: 200, body: { command: 'unlock', accepted: false, reason: 'live_tesla_api_disabled' } });
    expect(trunk).toEqual({ status: 403, body: { error: 'scope_not_allowed' } });
    expect(invalid).toEqual({ status: 400, body: { error: 'invalid_temp_key_command' } });

    const log = await call(`${ownerPath()}/${id}/usage`, { jwt: ownerToken });
    expect(log.status).toBe(200);
    expect(log.body).toHaveLength(200);
    expect(log.body.slice(0, 197)).toEqual(seed.slice(3));
    expect(log.body.slice(-3)).toEqual(expect.arrayContaining([
      { time: expect.any(String), command: 'unlock', accepted: false, reason: 'live_tesla_api_disabled' },
      { time: expect.any(String), command: 'trunk', accepted: false, reason: 'scope_not_allowed' },
      { time: expect.any(String), command: null, accepted: false, reason: 'invalid_temp_key_command' },
    ]));
  });
});

async function insertOwner(pool: Pool, id: string): Promise<string> {
  await pool.query('INSERT INTO users (id, email, auth_provider) VALUES ($1, $2, $3)', [id, `${id}@example.invalid`, 'itest']);
  const result = await pool.query(
    `INSERT INTO tesla_accounts (user_id, tesla_user_sub, access_token_enc, refresh_token_enc, token_expires_at)
     VALUES ($1, $2, $3, $3, now()) RETURNING id`,
    [id, testId('temp-key-sub-'), Buffer.from('itest-ciphertext')],
  );
  return result.rows[0].id;
}

async function insertVehicle(pool: Pool, account: string): Promise<string> {
  const result = await pool.query(
    `INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, display_name)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [account, testId('TEMP'), 1, '테스트 차량'],
  );
  return result.rows[0].id;
}

describe.skipIf(!redisReady)('Temporary key Redis throttling', () => {
  it('shares token and IP quotas across clients', async () => {
    const a = new TempKeyRateLimiter(redisUrl);
    const b = new TempKeyRateLimiter(redisUrl);
    const tokenHash = randomBytes(32).toString('hex');
    const ip = `2001:db8::${testId('').match(/.{4}/g)!.join(':')}`;
    try {
      const allowed = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? a : b).allow('token', tokenHash)));
      expect(allowed.filter(Boolean)).toHaveLength(10);
      const requests = await Promise.all(Array.from({ length: 31 }, (_, i) => (i % 2 ? a : b).allow('ip', ip)));
      expect(requests.filter(Boolean)).toHaveLength(30);
    } finally {
      a.onModuleDestroy();
      b.onModuleDestroy();
    }
  });
});
