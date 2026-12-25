import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PROVIDER_HTTP, type ProviderHttpTransport } from '../../src/modules/users/provider-http';
import { UsersModule } from '../../src/modules/users/users.module';
import { EntitlementService } from '../../src/modules/subscriptions/entitlement.service';
import { PostgresSubscriptionsStore } from '../../src/modules/subscriptions/subscriptions.store';
import { SubscriptionsModule } from '../../src/modules/subscriptions/subscriptions.module';
import { probePostgres, requireOrSkip, testId } from './helpers';

const dbUrl = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(dbUrl);
requireOrSkip('Postgres', reachable);

@Module({ imports: [UsersModule] })
class TestModule {}

describe.skipIf(!reachable)('users and subscriptions with Postgres', () => {
  let app: INestApplication;
  let pool: Pool;
  let base: string;
  const subjects: string[] = [];
  const seededUsers: string[] = [];

  beforeAll(async () => {
    vi.stubEnv('TESLA_PERSISTENCE', 'postgres');
    vi.stubEnv('DATABASE_URL', dbUrl);
    vi.stubEnv('VOLTFLOW_AUTH_SECRET', 'test-only-voltflow-secret-of-at-least-32-characters');
    vi.stubEnv('VOLTFLOW_AUTH_ISSUER', 'integration-test');
    vi.stubEnv('SOCIAL_LOGIN_KAKAO_ENABLED', 'true');
    vi.stubEnv('KAKAO_APP_ID', '1234');
    vi.stubEnv('STORE_PURCHASE_GOOGLE_ENABLED', 'true');
    vi.stubEnv('GOOGLE_PLAY_PRO_PRODUCT_IDS', 'voltflow_monthly');
    vi.stubEnv('GOOGLE_PLAY_PACKAGE_NAME', 'kr.voltflow.app');
    vi.stubEnv('GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL', 'integration@example.test');
    vi.stubEnv('GOOGLE_PLAY_PRIVATE_KEY', generateKeyPairSync('rsa', { modulusLength: 2048 })
      .privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
    vi.stubEnv('GOOGLE_PLAY_NOTIFICATIONS_AUDIENCE', 'https://api.example.test/play');
    vi.stubEnv('GOOGLE_PLAY_NOTIFICATIONS_SERVICE_ACCOUNT', 'push@example.test');
    pool = new Pool({ connectionString: dbUrl });
    app = await NestFactory.create(TestModule, { logger: false, abortOnError: false });
    app.setGlobalPrefix('api/v1');
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    const http = app.select(UsersModule).get<ProviderHttpTransport>(PROVIDER_HTTP, { strict: true });
    vi.spyOn(http, 'request').mockImplementation(async ({ url, headers }) => {
      const id = headers.Authorization?.slice('Bearer '.length);
      if (!subjects.includes(id)) return { status: 401, body: '{}' };
      return { status: 200, body: JSON.stringify({
        id, app_id: 1234, kakao_account: { email: 'shared@example.test' },
      }) };
    });
  });

  afterAll(async () => {
    try {
      await pool?.query('DELETE FROM users WHERE auth_provider = $1 AND auth_subject = ANY($2)', ['kakao', subjects]);
      await pool?.query('DELETE FROM users WHERE id = ANY($1)', [seededUsers]);
    } finally {
      await app?.close();
      await pool?.end();
      vi.unstubAllEnvs();
    }
  });

  async function call(method: string, path: string, body?: object, token?: string) {
    return fetch(`${base}/api/v1/${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body && JSON.stringify(body),
    });
  }

  async function login(subject = String(BigInt(`0x${testId('').slice(0, 12)}`))) {
    subjects.push(subject);
    const response = await call('POST', 'auth/kakao', { accessToken: subject });
    expect(response.status).toBe(200);
    return await response.json() as { accessToken: string; refreshToken: string };
  }

  async function me(accessToken: string): Promise<{ id: string; email: string; provider: string; plan: string }> {
    const response = await call('GET', 'me', undefined, accessToken);
    expect(response.status).toBe(200);
    return await response.json();
  }

  async function seedUser(): Promise<string> {
    const id = randomUUID();
    await pool.query('INSERT INTO users(id, auth_provider) VALUES ($1, $2)', [id, 'integration-test']);
    seededUsers.push(id);
    return id;
  }

  it('upserts by provider subject, issues bearer tokens and cascades account deletion', async () => {
    const first = await login();
    const subject = subjects.at(-1);
    const again = await login(subject);
    const other = await login();
    const account = await me(first.accessToken);
    expect(account).toMatchObject({ email: 'shared@example.test', provider: 'kakao', plan: 'FREE' });
    expect((await me(again.accessToken)).id).toBe(account.id);
    expect((await me(other.accessToken)).id).not.toBe(account.id);
    const raw = await pool.query('SELECT token_hash FROM user_refresh_tokens WHERE family_id IN (SELECT id FROM user_refresh_families WHERE user_id = $1)', [account.id]);
    expect(raw.rows).toHaveLength(2);
    expect(raw.rows.every(({ token_hash }) => /^[0-9a-f]{64}$/.test(token_hash))).toBe(true);
    expect((await call('DELETE', 'me', undefined, first.accessToken)).status).toBe(204);
    expect((await call('GET', 'me', undefined, first.accessToken)).status).toBe(404);
    const deleted = await pool.query('SELECT token_hash FROM user_refresh_tokens WHERE token_hash = ANY($1)', [raw.rows.map(row => row.token_hash)]);
    expect(deleted.rows).toEqual([]);
    expect((await call('POST', 'auth/refresh', { refreshToken: again.refreshToken })).status).toBe(401);
  });

  it('deletes an account whose charges point at a saved place and whose car has a temporary key', async () => {
    const { accessToken } = await login();
    const { id } = await me(accessToken);
    const place = (await pool.query(`INSERT INTO user_saved_locations (user_id, name, location_type, location)
      VALUES ($1, '집', 'HOME', ST_SetSRID(ST_MakePoint(127, 37), 4326)) RETURNING id`, [id])).rows[0].id;
    const account = (await pool.query(`INSERT INTO tesla_accounts (user_id, tesla_user_sub, access_token_enc, refresh_token_enc, token_expires_at)
      VALUES ($1, $2, '\\x00', '\\x00', NOW()) RETURNING id`, [id, testId('sub')])).rows[0].id;
    const vehicle = (await pool.query(`INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id)
      VALUES ($1, $2, 1) RETURNING id`, [account, testId('vin')])).rows[0].id;
    await pool.query('INSERT INTO charges (vehicle_id, started_at, matched_location_id) VALUES ($1, NOW(), $2)', [vehicle, place]);
    await pool.query(`INSERT INTO temporary_keys (vehicle_id, created_by, access_token, allowed_scopes, expires_at)
      VALUES ($1, $2, $3, '{lock}', NOW())`, [vehicle, id, testId('key')]);
    expect((await call('DELETE', 'me', undefined, accessToken)).status).toBe(204);
    expect((await pool.query('SELECT id FROM vehicles WHERE id = $1', [vehicle])).rows).toEqual([]);
  });

  it('revokes a refresh family when two requests use the same token concurrently', async () => {
    const { refreshToken } = await login();
    const independent = await login(subjects.at(-1));
    const results = await Promise.all([
      call('POST', 'auth/refresh', { refreshToken }), call('POST', 'auth/refresh', { refreshToken }),
    ]);
    expect(results.map(result => result.status).sort()).toEqual([200, 401]);
    const { refreshToken: rotated } = await results.find(result => result.ok)!.json();
    expect(rotated).not.toBe(refreshToken);
    expect((await call('POST', 'auth/refresh', { refreshToken: rotated })).status).toBe(401);
    expect((await call('POST', 'auth/refresh', { refreshToken: independent.refreshToken })).status).toBe(200);
  });

  it('binds logout to the bearer owner and accepts retries', async () => {
    const owner = await login();
    const other = await login();
    expect((await call('POST', 'auth/logout', { refreshToken: owner.refreshToken })).status).toBe(401);
    expect((await call('POST', 'auth/logout', { refreshToken: owner.refreshToken }, other.accessToken)).status).toBe(204);
    const rotated = await call('POST', 'auth/refresh', { refreshToken: owner.refreshToken });
    expect(rotated.status).toBe(200);
    const { refreshToken } = await rotated.json();
    for (let index = 0; index < 2; index++) {
      expect((await call('POST', 'auth/logout', { refreshToken }, owner.accessToken)).status).toBe(204);
    }
    expect((await call('POST', 'auth/refresh', { refreshToken })).status).toBe(401);
  });

  it('refuses an unused refresh token after its deadline', async () => {
    const { refreshToken } = await login();
    const hash = createHash('sha256').update(refreshToken).digest('hex');
    await pool.query("UPDATE user_refresh_tokens SET expires_at = NOW() - INTERVAL '1 second' WHERE token_hash = $1", [hash]);
    const response = await call('POST', 'auth/refresh', { refreshToken });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'invalid_credentials' });
  });

  it('limits effective plans to active purchases and honors legacy Founders lifetime rows', async () => {
    const user = await seedUser();
    const service = app.get(EntitlementService);
    expect(await service.can(user, 'csvExport')).toBe(false);
    await pool.query(`INSERT INTO subscriptions(user_id, plan_code, status, expires_at) VALUES
      ($1, 'FOUNDERS', 'active', now() - interval '1 second'),
      ($1, 'pro_yearly', 'active', now() + interval '1 day'),
      ($1, 'founders_lifetime', 'canceled', null)`, [user]);
    expect(await service.planFor(user)).toBe('PRO');
    expect(await service.can(user, 'csvExport')).toBe(true);
    expect(await service.can(user, 'earlyAccess')).toBe(false);
    await pool.query(`INSERT INTO subscriptions(user_id, plan_code) VALUES ($1, 'founders_lifetime')`, [user]);
    expect(await service.planFor(user)).toBe('FOUNDERS');
  });

  it('verifies and upserts a Play purchase through the protected route', async () => {
    const owner = await login();
    const other = await login();
    const { id: userId } = await me(owner.accessToken);
    const http = app.select(SubscriptionsModule).get<ProviderHttpTransport>(PROVIDER_HTTP, { strict: true });
    const expiryTime = new Date(Date.now() + 60_000).toISOString();
    const request = vi.spyOn(http, 'request').mockImplementation(async ({ method }) => ({
      status: 200,
      body: method === 'POST' ? JSON.stringify({ access_token: 'test-access-token' }) : JSON.stringify({
        externalAccountIdentifiers: { obfuscatedExternalAccountId: createHash('sha256').update(userId).digest('hex') },
        lineItems: [{ productId: 'voltflow_monthly', expiryTime }],
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
      }),
    }));
    const body = { purchaseToken: testId('purchase-'), productId: 'voltflow_monthly' };
    try {
      expect((await call('POST', 'me/subscription/google', body)).status).toBe(401);
      for (let index = 0; index < 2; index++) {
        const verified = await call('POST', 'me/subscription/google', body, owner.accessToken);
        expect(verified.status).toBe(200);
        expect(await verified.json()).toEqual({ plan: 'PRO', expires_at: expiryTime, trial: false });
      }
      expect((await call('POST', 'me/subscription/google', body, other.accessToken)).status).toBe(400);
      const current = await call('GET', 'me/subscription', undefined, owner.accessToken);
      expect(current.status).toBe(200);
      expect(await current.json()).toEqual({ plan: 'PRO', expires_at: expiryTime, trial: false, stores: ['google'], trialAvailable: false,
        usage: { commands: { used: 0, limit: 500 }, wakes: { used: 0, limit: 40 } } });
      const saved = await pool.query('SELECT store_purchase_id FROM subscriptions WHERE user_id = $1', [userId]);
      expect(saved.rows).toHaveLength(1);
      expect(saved.rows[0].store_purchase_id).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      request.mockRestore();
    }
  });

  it('keeps a purchase with its owner and ignores stale verification results', async () => {
    const owner = await seedUser();
    const other = await seedUser();
    const store = new PostgresSubscriptionsStore(pool);
    const current = {
      provider: 'apple', plan: 'FOUNDERS', purchaseId: testId('apple-'),
      expiresAt: new Date(Date.now() + 60_000), verifiedAt: new Date(),
    } as const;
    expect(await store.save(owner, current)).toBe(true);
    expect(await store.save(owner, { ...current, plan: 'PRO', verifiedAt: new Date(0) })).toBe(true);
    expect(await store.save(other, current)).toBe(false);
    expect(await store.effective(owner)).toEqual({ plan: 'FOUNDERS', expires_at: current.expiresAt, trial: false });
    expect(await store.effective(other)).toEqual({ plan: 'FREE', expires_at: null, trial: false });
  });

  it('lets a refund end only the period it is about, and a later payment start Pro again', async () => {
    const user = await seedUser();
    const store = new PostgresSubscriptionsStore(pool);
    const [now, day] = [Date.now(), 86_400_000];
    const base = { provider: 'apple', plan: 'PRO', purchaseId: testId('apple-') } as const;
    const at = (days: number) => new Date(now + days * day);
    await store.save(user, { ...base, expiresAt: at(300), verifiedAt: at(-5) });

    // A refund for last month, reported later than the current period.
    await store.save(user, { ...base, ended: 'revoked', expiresAt: at(-20), periodEnd: at(-10), verifiedAt: at(-4) });
    expect(await store.effective(user)).toEqual({ plan: 'PRO', expires_at: at(300), trial: false });

    const refund = { ...base, ended: 'revoked', expiresAt: at(-3), periodEnd: at(300), verifiedAt: at(-3) } as const;
    await store.save(user, refund);
    expect(await store.effective(user)).toEqual({ plan: 'FREE', expires_at: null, trial: false });
    // The phone still holds the receipt from before the refund.
    await store.save(user, { ...base, expiresAt: at(300), verifiedAt: at(-5) });
    expect(await store.effective(user)).toEqual({ plan: 'FREE', expires_at: null, trial: false });

    await store.save(user, { ...base, expiresAt: at(30), verifiedAt: at(-2) });
    expect(await store.effective(user)).toEqual({ plan: 'PRO', expires_at: at(30), trial: false });
    await store.save(user, refund);
    expect(await store.effective(user)).toEqual({ plan: 'PRO', expires_at: at(30), trial: false });
  });

  it('follows Google Play notifications without the app, and takes them only from the configured sender', async () => {
    const user = await seedUser();
    const token = testId('play-');
    const store = new PostgresSubscriptionsStore(pool);
    await store.save(user, {
      provider: 'google', plan: 'PRO', expiresAt: new Date(Date.now() + 1_000), verifiedAt: new Date(Date.now() - 1_000),
      purchaseId: createHash('sha256').update(JSON.stringify([token, 'voltflow_monthly'])).digest('hex'),
    });
    const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const bearer = (claims = {}) => {
      const iat = Math.floor(Date.now() / 1_000);
      const input = `${part({ alg: 'RS256', kid: 'push', typ: 'JWT' })}.${part({
        iss: 'https://accounts.google.com', aud: 'https://api.example.test/play', azp: '1137', sub: '1137',
        email: 'push@example.test', email_verified: true, iat, exp: iat + 3600, ...claims,
      })}`;
      return `${input}.${sign('RSA-SHA256', Buffer.from(input), keys.privateKey).toString('base64url')}`;
    };
    const notify = (notice: object, auth?: string) => call('POST', 'store-notifications/google', {
      message: { data: Buffer.from(JSON.stringify({ packageName: 'kr.voltflow.app', ...notice })).toString('base64'), messageId: '1' },
      subscription: 'projects/test/subscriptions/play',
    }, auth);
    const renewal = { subscriptionNotification: { version: '1.0', notificationType: 2, purchaseToken: token } };

    const expiryTime = new Date(Date.now() + 86_400_000).toISOString();
    let state = 'ACTIVE';
    let playStatus = 200;
    const http = app.select(SubscriptionsModule).get<ProviderHttpTransport>(PROVIDER_HTTP, { strict: true });
    const request = vi.spyOn(http, 'request').mockImplementation(async ({ url }) => {
      if (url.endsWith('/certs')) {
        return { status: 200, body: JSON.stringify({ keys: [{ ...keys.publicKey.export({ format: 'jwk' }), kid: 'push', alg: 'RS256', use: 'sig' }] }) };
      }
      if (url.endsWith('/token')) return { status: 200, body: JSON.stringify({ access_token: 'test-access-token' }) };
      return { status: playStatus, body: JSON.stringify({
        lineItems: [{ productId: 'voltflow_monthly', expiryTime }], subscriptionState: `SUBSCRIPTION_STATE_${state}`,
      }) };
    });
    try {
      for (const auth of [undefined, 'junk', bearer({ email: 'other@example.test' }), bearer({ aud: 'https://other.test' }),
        bearer({ email_verified: false }), bearer({ exp: 1_000 })]) {
        expect((await notify(renewal, auth)).status).toBe(401);
      }
      expect((await notify({ testNotification: { version: '1.0' } }, bearer())).status).toBe(204);
      expect((await notify({ ...renewal, packageName: 'other.app' }, bearer())).status).toBe(204);
      expect(request.mock.calls.filter(([{ url }]) => url.includes('androidpublisher'))).toHaveLength(0);

      playStatus = 500;
      expect((await notify(renewal, bearer())).status).toBe(503);
      playStatus = 200;
      expect((await notify(renewal, bearer())).status).toBe(204);
      expect(await store.effective(user)).toEqual({ plan: 'PRO', expires_at: new Date(expiryTime), trial: false });

      state = 'EXPIRED';
      expect((await notify({ voidedPurchaseNotification: { purchaseToken: token, productType: 1, refundType: 1 } }, bearer())).status).toBe(204);
      expect(await store.effective(user)).toEqual({ plan: 'FREE', expires_at: null, trial: false });

      const unknown = { subscriptionNotification: { notificationType: 4, purchaseToken: testId('new-') } };
      expect((await notify(unknown, bearer())).status).toBe(204);
      expect((await call('POST', 'store-notifications/apple', { signedPayload: 'a.b.c' })).status).toBe(503);
    } finally {
      request.mockRestore();
    }
  });
});
