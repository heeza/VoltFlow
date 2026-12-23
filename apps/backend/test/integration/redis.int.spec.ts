import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InMemoryKvStore, OAuthStateDirectory, RedisKvStore } from '../../src/modules/tesla/oauth/oauth-state.store';
import { loadTeslaConfig } from '../../src/modules/tesla/tesla.config';
import { SocialRateLimiter } from '../../src/modules/users/social-rate-limiter';
import { probeRedis, requireOrSkip, testId } from './helpers';

const REDIS_URL = process.env.INTEGRATION_REDIS_URL;
const reachable = await probeRedis(REDIS_URL);
requireOrSkip('Redis', reachable);

describe.skipIf(!reachable)('Redis integration (docker-compose Redis)', () => {
  // The describe body runs even when the suite is skipped, so build config in beforeAll.
  let config: ReturnType<typeof loadTeslaConfig>;
  let store: RedisKvStore;
  const keys: string[] = [];

  beforeAll(() => {
    config = loadTeslaConfig({ NODE_ENV: 'test', REDIS_URL, TESLA_OAUTH_STATE_STORE: 'redis' });
    store = new RedisKvStore(config);
  });

  const key = () => {
    const value = `itest:${testId('k')}`;
    keys.push(value);
    return value;
  };

  afterAll(async () => {
    // Keys are single-use and short-lived; make sure none survive a failed run.
    if (!store) return;
    for (const k of keys) await store.getDel(k).catch(() => undefined);
    await (store as unknown as { client: { quit(): Promise<unknown> } | null }).client?.quit().catch(() => undefined);
  });

  it('returns a stored value exactly once (GETDEL)', async () => {
    const k = key();
    await store.set(k, 'payload', 30);
    expect(await store.getDel(k)).toBe('payload');
    expect(await store.getDel(k)).toBeNull();
  });

  it('expires values after the TTL', async () => {
    const k = key();
    await store.set(k, 'short-lived', 1);
    await new Promise((resolve) => setTimeout(resolve, 1_300));
    expect(await store.getDel(k)).toBeNull();
  });

  it('behaves like the in-memory store used by default', async () => {
    const memory = new InMemoryKvStore();
    const k = key();
    await memory.set(k, 'v', 30);
    await store.set(k, 'v', 30);
    expect(await store.getDel(k)).toBe(await memory.getDel(k));
    expect(await store.getDel(k)).toBe(await memory.getDel(k));
  });

  it('keeps OAuth state single-use across store instances (multi-instance safety)', async () => {
    const other = new RedisKvStore(config);
    const first = new OAuthStateDirectory(store);
    const second = new OAuthStateDirectory(other);
    const state = testId('state');
    keys.push(`oauth:tesla:state:${state}`);
    await first.save({ state, codeVerifier: 'verifier', userId: 'user-itest', createdAtMs: Date.now() });
    const taken = await second.consume(state, Date.now());
    expect(taken?.userId).toBe('user-itest');
    expect(await first.consume(state, Date.now())).toBeNull();
    await (other as unknown as { client: { quit(): Promise<unknown> } | null }).client?.quit().catch(() => undefined);
  });
});

describe.skipIf(!reachable)('Social sign-in limits shared by two API instances', () => {
  let a: SocialRateLimiter;
  let b: SocialRateLimiter;
  beforeAll(() => {
    a = new SocialRateLimiter(REDIS_URL);
    b = new SocialRateLimiter(REDIS_URL);
  });
  afterAll(() => {
    a?.onModuleDestroy();
    b?.onModuleDestroy();
  });

  it('accepts an ID token on one instance only, until a failed sign-in gives it back', async () => {
    const token = `itest.${testId('jwt')}.sig`;
    const claims = await Promise.allSettled([a.claimIdToken(token), b.claimIdToken(token)]);
    expect(claims.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    await expect(b.claimIdToken(token)).rejects.toMatchObject({ status: 401 });
    await a.releaseIdToken(token);
    await b.claimIdToken(token);
    await expect(a.claimIdToken(token)).rejects.toMatchObject({ status: 401 });
    await b.releaseIdToken(token);
  });

  it('counts one IP across instances', async () => {
    const ip = `itest-${testId('ip')}`;
    const results = await Promise.allSettled(Array.from({ length: 31 }, (_, i) => (i % 2 ? a : b).check(ip)));
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(30);
    await expect(a.check(ip)).rejects.toMatchObject({ status: 429 });
  });
});
