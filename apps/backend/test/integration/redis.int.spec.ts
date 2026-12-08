import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InMemoryKvStore, OAuthStateDirectory, RedisKvStore } from '../../src/modules/tesla/oauth/oauth-state.store';
import { loadTeslaConfig } from '../../src/modules/tesla/tesla.config';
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
