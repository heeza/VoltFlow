import { afterEach, describe, expect, it, vi } from 'vitest';
import { FetchRedirectTransport } from '../src/modules/nav-bridge/manual-redirect.transport';
import { NAV_LINK_HOSTS, isPlausibleCoordinates } from '../src/modules/nav-bridge/share-text.parser';
import {
  RESOLVER_LIMITS,
  ShortUrlResolver,
  type NavLinkFailure,
} from '../src/modules/nav-bridge/short-url.resolver';
import { fakeHops, type HopTable } from './nav-bridge.fixtures';

const SHORT = 'https://kko.to/abcDEF123';

async function run(start: string, table: HopTable = {}) {
  const hops = fakeHops(table);
  const result = await new ShortUrlResolver(hops.transport).resolve(start);
  return { result, calls: hops.calls };
}

async function refused(start: string, reason: NavLinkFailure, table: HopTable = {}, requested: string[] = []) {
  const { result, calls } = await run(start, table);
  expect(result, start).toEqual({ ok: false, reason });
  expect(calls, start).toEqual(requested);
}

describe('ShortUrlResolver follows redirects by hand', () => {
  it('stops at the first non-redirect answer inside the allowlist', async () => {
    const { result, calls } = await run(SHORT, {
      [SHORT]: { status: 302, location: 'https://place.map.kakao.com/17817082' },
      'https://place.map.kakao.com/17817082': { status: 301, location: 'https://map.kakao.com/link/map/37.4979,127.0276' },
    });
    expect(result).toMatchObject({ ok: true, hops: 3 });
    expect(result.ok && result.url.href).toBe('https://map.kakao.com/link/map/37.4979,127.0276');
    expect(calls).toEqual([
      SHORT,
      'https://place.map.kakao.com/17817082',
      'https://map.kakao.com/link/map/37.4979,127.0276',
    ]);
  });

  it('resolves a relative Location against the URL it came from', async () => {
    const { result, calls } = await run('https://tmap.life/AbCdEf1', {
      'https://tmap.life/AbCdEf1': { status: 302, location: '/route?goalX=127.0276&goalY=37.4979' },
    });
    expect(result.ok && result.url.href).toBe('https://tmap.life/route?goalX=127.0276&goalY=37.4979');
    expect(calls).toHaveLength(2);
  });

  it('treats 301, 302, 303, 307 and 308 as redirects and nothing else', async () => {
    const chain = [
      'https://kko.to/1',
      'https://place.map.kakao.com/2',
      'https://map.kakao.com/3',
      'https://map.naver.com/4',
      'https://tmap.life/5',
    ];
    const table: HopTable = {
      [chain[0]]: { status: 308, location: chain[1] },
      [chain[1]]: { status: 307, location: chain[2] },
      [chain[2]]: { status: 303, location: chain[3] },
      [chain[3]]: { status: 301, location: chain[4] },
    };
    const { result, calls } = await run(chain[0], table);
    expect(result).toMatchObject({ ok: true, hops: 5 });
    expect(result.ok && result.url.href).toBe(chain[4]);
    expect(calls).toEqual(chain);
    for (const status of [200, 204, 300, 304, 400, 503]) {
      const terminal = await run(SHORT, { [SHORT]: { status, location: chain[1] } });
      expect(terminal.result, String(status)).toMatchObject({ ok: true, hops: 1 });
      expect(terminal.calls).toEqual([SHORT]);
    }
  });

  it('gives every hop its own time budget', async () => {
    const transport = { hop: vi.fn(async () => ({ status: 200 })) };
    await new ShortUrlResolver(transport).resolve(SHORT);
    expect(RESOLVER_LIMITS).toEqual({ maxHops: 5, timeoutMs: 3_000 });
    expect(transport.hop).toHaveBeenCalledWith({ url: SHORT, timeoutMs: 3_000 });
  });
});

describe('ShortUrlResolver SSRF rules', () => {
  it('sends nothing when the first URL breaks a rule', async () => {
    await refused('http://kko.to/abcDEF123', 'not_https');
    await refused('https://evil.example.com/abc', 'host_not_allowed');
    await refused('https://kko.to.evil.example.com/abc', 'host_not_allowed');
    await refused('https://kko.to./abc', 'host_not_allowed');
    await refused('https://kko.to:8443/abc', 'non_default_port');
    await refused('not a url', 'invalid_url');
    for (const literal of [
      'https://127.0.0.1/abc',
      'https://2130706433/abc',
      'https://0x7f.1/abc',
      'https://[::1]/abc',
      'https://[::ffff:127.0.0.1]/abc',
      'https://169.254.169.254/latest/meta-data',
      'https://10.0.0.1/',
      'https://192.168.1.1/',
      'https://localhost/abc',
      'https://localhost:443/abc',
    ]) {
      await refused(literal, 'ip_literal_or_localhost');
    }
  });

  it('re-checks every redirect target before asking for it', async () => {
    for (const [location, reason] of [
      ['https://169.254.169.254/latest/meta-data', 'ip_literal_or_localhost'],
      ['https://kko.to@127.0.0.1/secret', 'ip_literal_or_localhost'],
      ['http://127.0.0.1:8080/admin', 'not_https'],
      ['https://kko.to:8443/abc', 'non_default_port'],
      ['https://evil.example.com/x', 'host_not_allowed'],
      ['https://kko.to.evil.example.com/x', 'host_not_allowed'],
      ['//evil.example.com/x', 'host_not_allowed'],
    ] as const) {
      await refused(SHORT, reason, { [SHORT]: { status: 302, location } }, [SHORT]);
    }
  });

  it('refuses a link that keeps redirecting past the hop limit', async () => {
    const table: HopTable = {};
    for (let hop = 0; hop < 8; hop++) table[`https://kko.to/${hop}`] = { status: 302, location: `https://kko.to/${hop + 1}` };
    const requested = Array.from({ length: RESOLVER_LIMITS.maxHops }, (_, hop) => `https://kko.to/${hop}`);
    await refused('https://kko.to/0', 'too_many_redirects', table, requested);
  });

  it('reports a redirect without a Location and an unreachable host', async () => {
    await refused(SHORT, 'missing_location', { [SHORT]: { status: 302 } }, [SHORT]);
    await refused(SHORT, 'missing_location', { [SHORT]: { status: 302, location: 'https://[' } }, [SHORT]);
    await refused(SHORT, 'unreachable', { [SHORT]: 'throws' }, [SHORT]);
  });

  it('allowlists exact host names only', () => {
    for (const host of [
      'kko.to',
      'kko.kakao.com',
      'map.kakao.com',
      'place.map.kakao.com',
      'naver.me',
      'map.naver.com',
      'm.map.naver.com',
      'tmap.life',
      's.tmap.co.kr',
      'apis.tmap.co.kr',
    ]) {
      expect(NAV_LINK_HOSTS.has(host), host).toBe(true);
    }
    for (const host of ['kko.to.evil.example.com', 'evil-kko.to', 'xkko.to', 'kko.to.', 'kakao.com', 'com', '']) {
      expect(NAV_LINK_HOSTS.has(host), host).toBe(false);
    }
  });
});

describe('FetchRedirectTransport', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks fetch not to follow redirects and reads only the Location header', async () => {
    const cancel = vi.fn();
    const fetchMock = vi.fn(async () => ({
      status: 302,
      headers: new Headers({ location: 'https://map.kakao.com/link/map/37.4979,127.0276', 'set-cookie': 'secret=1' }),
      body: { cancel },
    }));
    vi.stubGlobal('fetch', fetchMock);

    const hop = await new FetchRedirectTransport().hop({ url: SHORT, timeoutMs: 3_000 });

    expect(hop).toEqual({ status: 302, location: 'https://map.kakao.com/link/map/37.4979,127.0276' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(SHORT);
    expect(init.redirect).toBe('manual');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('returns no location when the header is absent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ status: 200, headers: new Headers(), body: { cancel: vi.fn() } })),
    );
    expect(await new FetchRedirectTransport().hop({ url: SHORT, timeoutMs: 3_000 })).toEqual({ status: 200, location: undefined });
  });
});
