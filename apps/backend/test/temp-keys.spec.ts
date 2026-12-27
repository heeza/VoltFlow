import { entitlementsFor } from './entitlement.fixture';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import { TempKeyPageController, PublicTempKeysController, TempKeysController } from '../src/modules/temp-keys/temp-keys.controller';
import { LANGUAGES, type Language } from '../src/modules/common/language';
import { TEMP_KEY_PAGE_CSP, TEMP_KEY_PAGES } from '../src/modules/temp-keys/temp-key-page';
import { parseTempKeyToken, TempKeysService } from '../src/modules/temp-keys/temp-keys.service';
import { TempKeyRateLimiter } from '../src/modules/temp-keys/temp-key-rate-limiter';
import { TEMP_KEY_SCOPES, type ActiveTempKey, type TempKeyScope, type TempKeyStore, type TempKeyUsage } from '../src/modules/temp-keys/temp-keys.repository';
import { TeslaCommandService } from '../src/modules/tesla/commands/tesla-command.service';
import type { HttpRequest, HttpResponse } from '../src/modules/tesla/http/http-transport';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import { unmetered } from './tesla-usage.fixture';

const user = randomUUID();
const vehicle = randomUUID();
const KEY_INPUT = { scopes: ['unlock'], expiresInMinutes: 5 };

const service = new TempKeysService(
  null,
  new TeslaCommandService(loadTeslaConfig({}), {
    request: async () => { throw new Error('Unexpected external request'); },
  }, {
    findForDispatch: async () => { throw new Error('Unexpected vehicle lookup'); },
  }, unmetered),
  new TempKeyRateLimiter(),
  'https://voltflow.co.kr',
  entitlementsFor('PRO'),
);
const owner = new TempKeysController(service);

describe('Temporary key input', () => {
  it.each([
    null,
    [],
    { ...KEY_INPUT, scopes: 'unlock' },
    { ...KEY_INPUT, scopes: ['charge_start'] },
    { ...KEY_INPUT, scopes: ['toString'] },
    { ...KEY_INPUT, expiresInMinutes: 4 },
    { ...KEY_INPUT, expiresInMinutes: 10_081 },
    { ...KEY_INPUT, expiresInMinutes: 5.5 },
    { ...KEY_INPUT, expiresInMinutes: '5' },
    { ...KEY_INPUT, label: 17 },
    { ...KEY_INPUT, label: 'bad\u0000text' },
    { ...KEY_INPUT, label: 'x'.repeat(121) },
  ].map((body) => ({ body })))('rejects invalid create input before storage', async ({ body }) => {
    await expect(owner.create(user, vehicle, body)).rejects.toMatchObject({
      status: 400,
      response: { error: 'invalid_temp_key' },
    });
  });

  it('rejects invalid vehicle and key identifiers before SQL', async () => {
    await expect(owner.create(user, 'demo-1', KEY_INPUT)).rejects.toMatchObject({ status: 404 });
    await expect(owner.revoke(user, vehicle, 'not-a-uuid')).rejects.toMatchObject({ status: 404 });
    await expect(owner.usage(user, vehicle, randomUUID() + '\n')).rejects.toMatchObject({ status: 404 });
  });

  it('requires persistent storage for real vehicles', async () => {
    await expect(owner.create(user, vehicle, KEY_INPUT)).rejects.toMatchObject({
      status: 503,
      response: { error: 'temp_key_store_unavailable' },
    });
  });
});

it.each(['FREE', 'PRO'] as const)('applies the %s temporary-key plan', async (plan) => {
  let issued = 0;
  const store: TempKeyStore = {
    create: async (_userId, _vehicleId, _hash, input, monthlyLimit) => {
      if (issued >= monthlyLimit) return 'plan_limit';
      issued += 1;
      const now = new Date();
      return { id: randomUUID(), label: input.label, scopes: input.scopes, expires_at: now, created_at: now, revoked_at: null };
    },
    list: async () => [],
    revoke: async () => false,
    usage: async () => null,
    findActive: async () => null,
    appendUsage: async () => {},
  };
  const tesla = new TeslaCommandService(loadTeslaConfig({}), {
    request: async () => { throw new Error('Unexpected external request'); },
  }, { findForDispatch: async () => null }, unmetered);
  const api = new TempKeysController(new TempKeysService(store, tesla, new TempKeyRateLimiter(), 'https://voltflow.co.kr', entitlementsFor(plan)));
  const first = api.create(user, vehicle, KEY_INPUT);
  if (plan === 'FREE') {
    await expect(first).rejects.toMatchObject({
      status: 402, response: { error: 'plan_limit', feature: 'temporaryKeysPerMonth', limit: 0 },
    });
    return;
  }
  await expect(first).resolves.toHaveProperty('token');
  await expect(api.create(user, randomUUID(), KEY_INPUT)).resolves.toHaveProperty('token');
});

const ONLINE = { status: 200, body: '{"response":{"state":"online"}}' };
const ACCEPTED = { status: 200, body: '{"response":{"result":true}}' };
const ASLEEP = { status: 408, body: '' };

function commandFixture(reply: (request: HttpRequest, index: number) => HttpResponse, scope: TempKeyScope = 'frunk') {
  const token = randomBytes(32).toString('base64url');
  const validHash = parseTempKeyToken(token);
  const key: ActiveTempKey = {
    id: randomUUID(), vehicle_id: vehicle, label: '발렛', vehicle_display_name: 'Car',
    scopes: [scope], expires_at: new Date(Date.now() + 300_000),
  };
  const usage: TempKeyUsage[] = [];
  const requests: HttpRequest[] = [];
  const findActive = vi.fn(async (hash: string) => hash === validHash ? key : null);
  const store: TempKeyStore = {
    create: async () => null,
    list: async () => [],
    revoke: async () => false,
    usage: async () => usage,
    findActive,
    appendUsage: async (_id, entry) => { usage.push(entry); },
  };
  const tesla = new TeslaCommandService(loadTeslaConfig({ TESLA_FLEET_API_ENABLED: 'true' }), {
    request: async (request) => {
      requests.push(request);
      return reply(request, requests.length - 1);
    },
  }, {
    findForDispatch: async () => ({ vehicleRef: 'hidden-vehicle-ref', accessToken: 'hidden-credential', expiresAt: key.expires_at }),
  }, unmetered);
  const controller = new PublicTempKeysController(new TempKeysService(store, tesla, new TempKeyRateLimiter(), 'https://voltflow.co.kr', entitlementsFor('PRO')));
  const command = (candidate = token, ip = '192.0.2.1') =>
    controller.command(candidate, { command: scope }, { socket: { remoteAddress: ip } });
  return { command, findActive, requests, usage };
}

describe('Temporary key public commands', () => {
  it('wakes only after Tesla reports sleep and retries the same scoped command once', async () => {
    const { command, requests, usage } = commandFixture((_request, i) => [ASLEEP, ONLINE, ACCEPTED][i]);
    expect(await command()).toEqual({ command: 'frunk', accepted: true, reason: null });
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      '/api/1/vehicles/hidden-vehicle-ref/command/actuate_trunk',
      '/api/1/vehicles/hidden-vehicle-ref/wake_up',
      '/api/1/vehicles/hidden-vehicle-ref/command/actuate_trunk',
    ]);
    expect([requests[0].body, requests[2].body]).toEqual(['{"which_trunk":"front"}', '{"which_trunk":"front"}']);
    expect(usage).toEqual([{ time: expect.any(String), command: 'frunk', accepted: true, reason: null }]);
  });

  it.each(['honk', 'flash_lights'] as const)('never wakes a sleeping car for %s', async (scope) => {
    const { command, requests, usage } = commandFixture(() => ASLEEP, scope);
    expect(await command()).toEqual({ command: scope, accepted: false, reason: 'vehicle_asleep' });
    expect(requests).toHaveLength(1);
    expect(requests[0].url).not.toContain('wake_up');
    expect(usage).toEqual([{ time: expect.any(String), command: scope, accepted: false, reason: 'vehicle_asleep' }]);
  });

  it.each(['unlock', 'lock', 'trunk'] as const)('wakes a sleeping car once for %s', async (scope) => {
    const { command, requests } = commandFixture((_request, i) => [ASLEEP, ONLINE, ACCEPTED][i], scope);
    expect(await command()).toMatchObject({ accepted: true });
    expect(requests.filter(({ url }) => url.endsWith('/wake_up'))).toHaveLength(1);
  });

  it('stops after one wake and one retry even if the vehicle still reports sleep', async () => {
    const { command, requests } = commandFixture((_request, i) => i === 1 ? ONLINE : ASLEEP);
    expect(await command()).toMatchObject({ accepted: false, reason: 'vehicle_asleep' });
    expect(requests).toHaveLength(3);
  });

  it('stops if wake fails', async () => {
    const { command, requests } = commandFixture(() => ASLEEP);
    expect(await command()).toMatchObject({ accepted: false, reason: 'vehicle_wake_failed' });
    expect(requests).toHaveLength(2);
  });

  it('stops if a key becomes inactive while the vehicle is waking', async () => {
    const fixture = commandFixture((_request, i) => {
      if (i === 0) return ASLEEP;
      fixture.findActive.mockResolvedValue(null);
      return ONLINE;
    });
    await expect(fixture.command()).rejects.toMatchObject({ status: 404, response: { error: 'temp_key_not_found' } });
    expect(fixture.requests).toHaveLength(2);
    expect(fixture.usage).toEqual([
      { time: expect.any(String), command: 'frunk', accepted: false, reason: 'temp_key_not_found' },
    ]);
  });

  it('keeps upstream details out of responses and usage logs', async () => {
    const { command, usage, requests } = commandFixture(() => ({
      status: 200, body: '{"response":{"result":false,"reason":"vehicle-ref and upstream details"}}',
    }));
    expect(await command()).toEqual({ command: 'frunk', accepted: false, reason: 'tesla_rejected' });
    expect(requests).toHaveLength(1);
    expect(usage).toEqual([{ time: expect.any(String), command: 'frunk', accepted: false, reason: 'tesla_rejected' }]);
  });

  it('shares a token quota across IP addresses and renews it after a minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { command, requests } = commandFixture(() => ACCEPTED);
      const results = await Promise.all(Array.from({ length: 10 }, (_, i) => command(undefined, `192.0.2.${i + 1}`)));
      expect(results.every(({ accepted }) => accepted)).toBe(true);
      await expect(command(undefined, '192.0.2.20')).rejects.toMatchObject({ status: 429, response: { error: 'rate_limited' } });
      expect(requests).toHaveLength(10);
      vi.setSystemTime(Date.now() + 60_000);
      expect(await command()).toMatchObject({ accepted: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it('counts malformed tokens against the IP quota without a token lookup', async () => {
    const { command, findActive, requests } = commandFixture(() => ACCEPTED);
    const results = await Promise.allSettled(Array.from({ length: 30 }, () => command('bad')));
    expect(results.every((entry) => entry.status === 'rejected' && entry.reason.status === 404)).toBe(true);
    await expect(command()).rejects.toMatchObject({ status: 429, response: { error: 'rate_limited' } });
    expect(findActive).not.toHaveBeenCalled();
    expect(requests).toHaveLength(0);
    expect(await command(undefined, '192.0.2.2')).toMatchObject({ accepted: true });
  });
});

describe('Temporary key page', () => {
  const inline = (tag: string, language: Language = 'ko') => new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(TEMP_KEY_PAGES[language])![1];

  it('allows exactly its own style and script and cannot be framed', () => {
    for (const language of LANGUAGES) {
      for (const tag of ['style', 'script']) {
        const digest = createHash('sha256').update(inline(tag, language)).digest('base64');
        expect(TEMP_KEY_PAGE_CSP).toContain(`${tag}-src 'sha256-${digest}'`);
      }
    }
    expect(TEMP_KEY_PAGE_CSP).toContain("default-src 'none'");
    expect(TEMP_KEY_PAGE_CSP).toContain("frame-ancestors 'none'");
    expect(TEMP_KEY_PAGE_CSP).not.toContain('unsafe');
  });

  it('has a button for every scope and never writes API values as HTML', () => {
    const script = inline('script');
    expect(() => new Function(script)).not.toThrow();
    for (const scope of TEMP_KEY_SCOPES) expect(script).toContain(`id: '${scope}'`);
    expect(script).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
  });

  it('speaks the language of the browser and leaves no Korean in the others', () => {
    const controller = new TempKeyPageController();
    expect(controller.page('de-AT,de;q=0.9')).toContain('<html lang="de">');
    expect(controller.page('fi')).toContain('<html lang="en">');
    for (const language of LANGUAGES.filter((l) => l !== 'ko')) expect(TEMP_KEY_PAGES[language]).not.toMatch(/[가-힣]/);
  });
});
