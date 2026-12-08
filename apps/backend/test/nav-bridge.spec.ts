import { describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import type { TeslaCommandResult, TeslaWakeResult } from '../src/modules/tesla/commands/tesla-command.service';
import { NavBridgeController } from '../src/modules/nav-bridge/nav-bridge.controller';
import { loadNavBridgeConfig } from '../src/modules/nav-bridge/nav-bridge.config';
import { NavBridgeError } from '../src/modules/nav-bridge/nav-bridge.errors';
import { NavBridgeService } from '../src/modules/nav-bridge/nav-bridge.service';
import { isPlausibleCoordinates, parseSharedInput } from '../src/modules/nav-bridge/share-text.parser';
import {
  SHARE_TEXTS,
  TESLA_RESULTS,
  VEHICLE_ID,
  fakeCommands,
  fakeHops,
  fakeHttp,
  type HopTable,
} from './nav-bridge.fixtures';

describe('share text parser', () => {
  it('reads a TMAP route link', () => {
    expect(parseSharedInput(SHARE_TEXTS.tmapRouteWeb)).toEqual({
      source: 'TMAP',
      lat: 37.4979,
      lng: 127.0276,
      queryText: '강남역',
      rawUrl: SHARE_TEXTS.tmapRouteWeb,
    });
  });

  it('reads the Kakao web link and the Kakao link schemes', () => {
    expect(parseSharedInput(SHARE_TEXTS.kakaoWebSearch)).toMatchObject({
      source: 'KAKAO',
      lat: 37.3947,
      lng: 127.1112,
      queryText: '판교역',
    });
    expect(parseSharedInput(SHARE_TEXTS.kakaoLinkMap)).toMatchObject({ source: 'KAKAO', lat: 37.4979, lng: 127.0276 });
    expect(parseSharedInput(SHARE_TEXTS.kakaoLinkTo)).toMatchObject({
      source: 'KAKAO',
      lat: 37.4979,
      lng: 127.0276,
      queryText: '강남역',
    });
    expect(parseSharedInput(SHARE_TEXTS.kakaoLinkFromTo)).toMatchObject({
      source: 'KAKAO',
      lat: 37.4979,
      lng: 127.0276,
      queryText: '강남역',
    });
  });

  it('keeps the place name and address from a KakaoTalk share text', () => {
    expect(parseSharedInput(SHARE_TEXTS.kakaoTalkPlace)).toEqual({
      source: 'KAKAO',
      queryText: '강남역',
      address: '서울 강남구 강남대로 지하 396 (역삼동 648-24)',
      rawUrl: 'https://place.map.kakao.com/17817082',
    });
    expect(parseSharedInput(SHARE_TEXTS.kakaoTalkShort)).toEqual({
      source: 'KAKAO',
      queryText: '판교역',
      address: '경기 성남시 분당구 판교역로 160',
      rawUrl: 'https://kko.to/abcDEF123',
    });
  });

  it('reads Naver links and share texts', () => {
    expect(parseSharedInput(SHARE_TEXTS.naverWebLocation)).toMatchObject({ source: 'NAVER', lat: 37.4979, lng: 127.0276 });
    expect(parseSharedInput(SHARE_TEXTS.naverWebPlace)).toMatchObject({
      source: 'NAVER',
      lat: 37.497906,
      lng: 127.027607,
      queryText: '강남역',
    });
    // `c=16.00,0,0,0,dh` is a zoom level, not a position.
    const zoomOnly = parseSharedInput(SHARE_TEXTS.naverWebPlaceNoCenter);
    expect(zoomOnly.source).toBe('NAVER');
    expect(zoomOnly.lat).toBeUndefined();
    expect(zoomOnly.lng).toBeUndefined();
    expect(zoomOnly.queryText).toBeUndefined();
    // Projected metres are no lng/lat pair either: ignored, so the name can still be geocoded.
    const metres = parseSharedInput('https://map.naver.com/p/search/강남역/place/12209314?c=14139362.7998838,4511897.5618829,17,0,0,0,dh');
    expect(metres.lat).toBeUndefined();
    expect(metres.queryText).toBe('강남역');
    expect(parseSharedInput(SHARE_TEXTS.naverShortShare)).toEqual({
      source: 'NAVER',
      queryText: '강남역',
      rawUrl: 'https://naver.me/xAbCdEf',
    });
  });

  it('reads a TMAP share text and drops its label line', () => {
    expect(parseSharedInput(SHARE_TEXTS.tmapPlaceShare)).toEqual({
      source: 'TMAP',
      queryText: '강남역',
      rawUrl: 'https://tmap.life/AbCdEf1',
    });
  });

  it('parses raw coordinates', () => {
    expect(parseSharedInput(SHARE_TEXTS.rawCoordinates)).toEqual({ source: 'COORDINATES', lat: 37.5665, lng: 126.978 });
    expect(parseSharedInput(SHARE_TEXTS.rawCoordinatesWithName)).toEqual({
      source: 'COORDINATES',
      lat: 37.5665,
      lng: 126.978,
      queryText: '서울시청',
    });
    expect(parseSharedInput('-33.8568,151.2153')).toEqual({ source: 'COORDINATES', lat: -33.8568, lng: 151.2153 });
    expect(parseSharedInput('강남역 (37.4979, 127.0276)')).toEqual({
      source: 'COORDINATES',
      lat: 37.4979,
      lng: 127.0276,
      queryText: '강남역',
    });
    // Coordinates typed next to a link are used as they are, so the link is never fetched.
    expect(parseSharedInput('강남역 (37.4979, 127.0276)\nhttps://place.map.kakao.com/17817082')).toEqual({
      source: 'COORDINATES',
      lat: 37.4979,
      lng: 127.0276,
      queryText: '강남역',
      rawUrl: 'https://place.map.kakao.com/17817082',
    });
  });

  it('falls back to the text itself for anything it cannot read', () => {
    expect(parseSharedInput('https://maps.google.com/?q=강남역')).toMatchObject({ source: 'UNKNOWN', queryText: '강남역' });
    expect(parseSharedInput('강남역 만나자')).toEqual({ source: 'UNKNOWN', queryText: '강남역 만나자' });
    expect(parseSharedInput('   ')).toEqual({ source: 'UNKNOWN' });
    expect(parseSharedInput('주차요금 1.5, 3.2만원')).toEqual({ source: 'UNKNOWN', queryText: '주차요금 1.5, 3.2만원' });
  });

  it('trims punctuation around a pasted link and ignores malformed numbers', () => {
    expect(parseSharedInput('(https://naver.me/xAbCdEf).')).toMatchObject({ source: 'NAVER', rawUrl: 'https://naver.me/xAbCdEf' });
    const malformed = parseSharedInput('https://map.kakao.com/?q=판교역&lat=abc&lng=127.1112');
    expect(malformed).toMatchObject({ source: 'KAKAO', queryText: '판교역' });
    expect(malformed.lat).toBeUndefined();
    expect(malformed.lng).toBeUndefined();
    expect(parseSharedInput('https://map.kakao.com/?lat=37.1112').lng).toBeUndefined();
  });

  it('checks coordinates against a plausible range', () => {
    expect(isPlausibleCoordinates(37.5665, 126.978)).toBe(true);
    expect(isPlausibleCoordinates(-33.8568, 151.2153)).toBe(true);
    for (const [lat, lng] of [[91, 0], [37, 181], [NaN, 127], [37, Infinity], [0, 0]]) {
      expect(isPlausibleCoordinates(lat, lng), `${lat},${lng}`).toBe(false);
    }
  });
});

describe('NavBridgeService.share', () => {
  function setup(
    options: { shortUrl?: boolean; hops?: HopTable; sends?: TeslaCommandResult[]; wakes?: TeslaWakeResult[] } = {},
  ) {
    const hops = fakeHops(options.hops);
    const tesla = fakeCommands(options.sends, options.wakes);
    const service = new NavBridgeService(
      tesla.commands,
      loadNavBridgeConfig({ NAV_SHORT_URL_ENABLED: options.shortUrl ? 'true' : undefined }),
      hops.transport,
      fakeHttp().transport,
    );
    return { ...tesla, hops, service };
  }

  async function failure(promise: Promise<unknown>): Promise<{ status: number; code: string }> {
    try {
      await promise;
    } catch (error) {
      if (!(error instanceof NavBridgeError)) throw error;
      return { status: error.httpStatus, code: error.code };
    }
    throw new Error('expected the call to fail');
  }

  it('sends parsed coordinates as navigate_gps and hides the prepared Tesla request', async () => {
    const request = { path: '/api/1/vehicles/5YJ3E1EA7KF000001/command/navigation_gps_request', body: { lat: 37.5665 } };
    const { service, calls, sent, hops } = setup({ sends: [{ ...TESLA_RESULTS.ACCEPTED, request }] });
    const result = await service.share(VEHICLE_ID, SHARE_TEXTS.rawCoordinatesWithName, false);
    expect(result).toEqual({
      dryRun: false,
      resolvedUrl: null,
      candidates: [],
      parsed: { source: 'COORDINATES', lat: 37.5665, lng: 126.978, queryText: '서울시청' },
      destination: { lat: 37.5665, lng: 126.978, name: '서울시청' },
      dispatch: { command: 'navigate_gps', dispatched: true, accepted: true, status: 200 },
    });
    expect(sent).toEqual([{ vehicleId: VEHICLE_ID, command: 'navigate_gps', params: { lat: 37.5665, lon: 126.978 } }]);
    expect(calls).toEqual(['send']);
    expect(hops.calls).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('5YJ3E1EA7KF000001');
  });

  it('does not touch the network when the link already carries coordinates', async () => {
    const { service, hops, sent } = setup();
    const result = await service.share(VEHICLE_ID, SHARE_TEXTS.kakaoWebSearch, false);
    expect(result.destination).toEqual({ lat: 37.3947, lng: 127.1112, name: '판교역' });
    expect(result.resolvedUrl).toBeNull();
    expect(hops.calls).toEqual([]);
    expect(sent).toHaveLength(1);
  });

  it('refuses to resolve an allowlisted short link while the resolver is off', async () => {
    const { service, hops, calls } = setup();
    expect(await failure(service.share(VEHICLE_ID, 'https://naver.me/xAbCdEf', false))).toEqual({
      status: 503,
      code: 'nav_short_url_disabled',
    });
    expect(hops.calls).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('resolves an allowlisted short link and reports only host and path', async () => {
    const final = 'https://map.naver.com/p/entry/place/12209314?app=SECRET-TOKEN&c=127.027607,37.497906,15,0,0,0,dh';
    const { service, hops, sent } = setup({ shortUrl: true, hops: { 'https://naver.me/xAbCdEf': { status: 302, location: final } } });
    const result = await service.share(VEHICLE_ID, SHARE_TEXTS.naverShortShare, false);
    expect(hops.calls).toEqual(['https://naver.me/xAbCdEf', final]);
    expect(result.resolvedUrl).toBe('map.naver.com/p/entry/place/12209314');
    expect(result.parsed).toMatchObject({
      source: 'NAVER',
      queryText: '강남역',
      lat: 37.497906,
      lng: 127.027607,
      rawUrl: 'https://naver.me/xAbCdEf',
    });
    expect(JSON.stringify(result)).not.toContain('SECRET-TOKEN');
    expect(sent).toHaveLength(1);
  });

  it('maps resolver refusals and failures to HTTP errors', async () => {
    const short = SHARE_TEXTS.kakaoTalkShort;
    const cases: [string, HopTable, number, string][] = [
      ['http://kko.to/abcDEF123', {}, 400, 'nav_link_not_allowed'],
      [short, { 'https://kko.to/abcDEF123': { status: 302, location: 'https://evil.example.com/x' } }, 400, 'nav_link_not_allowed'],
      ['https://kko.to/abcDEF123', { 'https://kko.to/abcDEF123': 'throws' }, 502, 'nav_link_unresolvable'],
      ['https://kko.to/abcDEF123', { 'https://kko.to/abcDEF123': { status: 302, location: 'https://kko.to/abcDEF123' } }, 502, 'nav_link_unresolvable'],
    ];
    for (const [text, hops, status, code] of cases) {
      expect(await failure(setup({ shortUrl: true, hops }).service.share(VEHICLE_ID, text, true)), code).toEqual({ status, code });
    }
  });

  it('never resolves links that are not on the allowlist', async () => {
    const { service, hops } = setup({ shortUrl: true });
    expect(await failure(service.share(VEHICLE_ID, 'https://maps.google.com/?q=강남역', true))).toEqual({
      status: 503,
      code: 'nav_geocoding_disabled',
    });
    expect(await failure(service.share(VEHICLE_ID, 'https://127.0.0.1/latest/meta-data', true))).toEqual({
      status: 404,
      code: 'nav_destination_not_found',
    });
    expect(hops.calls).toEqual([]);
  });

  it('rejects coordinates outside the valid range before anything is sent', async () => {
    const { service, calls } = setup();
    for (const text of ['91.0000, 10.0000', '37.0000, 181.0000', '0.0000, 0.0000', 'https://map.kakao.com/?lat=999&lng=1']) {
      expect(await failure(service.share(VEHICLE_ID, text, false)), text).toEqual({ status: 400, code: 'nav_coordinates_out_of_range' });
    }
    expect(await failure(service.share(VEHICLE_ID, '   ', false))).toEqual({ status: 404, code: 'nav_destination_not_found' });
    expect(calls).toEqual([]);
  });

  it('wakes an asleep vehicle once and retries the navigation command once', async () => {
    const { service, calls, sent } = setup({ sends: [TESLA_RESULTS.ASLEEP, TESLA_RESULTS.ACCEPTED] });
    const result = await service.share(VEHICLE_ID, SHARE_TEXTS.rawCoordinates, false);
    expect(calls).toEqual(['send', 'wakeUp', 'send']);
    expect(sent).toHaveLength(2);
    expect(result.dispatch).toEqual({
      command: 'navigate_gps',
      dispatched: true,
      accepted: true,
      status: 200,
      woke: { accepted: true },
    });
  });

  it('gives up after one wake attempt', async () => {
    const { service, calls } = setup({ sends: [TESLA_RESULTS.ASLEEP, TESLA_RESULTS.ASLEEP] });
    const result = await service.share(VEHICLE_ID, SHARE_TEXTS.rawCoordinates, false);
    expect(calls).toEqual(['send', 'wakeUp', 'send']);
    expect(result.dispatch).toMatchObject({ accepted: false, reason: 'vehicle_asleep', woke: { accepted: true } });
  });

  it('does not wake the vehicle for any other outcome', async () => {
    const offline = { command: 'navigate_gps', dispatched: false, accepted: false, reason: 'live_tesla_api_disabled' };
    const { service, calls } = setup({ sends: [offline] });
    const result = await service.share(VEHICLE_ID, SHARE_TEXTS.rawCoordinates, false);
    expect(calls).toEqual(['send']);
    expect(result.dispatch).toEqual(offline);
  });

  it('dry run parses without sending or waking', async () => {
    const { service, calls } = setup();
    const result = await service.share(VEHICLE_ID, SHARE_TEXTS.kakaoLinkTo, true);
    expect(result).toMatchObject({
      dryRun: true,
      dispatch: null,
      destination: { lat: 37.4979, lng: 127.0276, name: '강남역' },
    });
    expect(calls).toEqual([]);
  });
});

describe('NavBridgeController', () => {
  const RESULT = { dryRun: true, dispatch: null };
  const INVALID_SHARED_TEXT = { status: 400, body: { error: 'invalid_shared_text' } };

  async function call(
    vehicleId: string,
    body: unknown,
    share = vi.fn(async () => RESULT),
  ): Promise<{ status: number; body: unknown }> {
    try {
      return { status: 200, body: await new NavBridgeController({ share } as unknown as NavBridgeService).share(vehicleId, body) };
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      return { status: error.getStatus(), body: error.getResponse() };
    }
  }

  it('validates the vehicle id, shared text and dryRun flag by hand', async () => {
    expect(await call('../etc', { sharedText: '37.5665, 126.9780' })).toEqual({
      status: 400,
      body: { error: 'invalid_vehicle_id' },
    });
    for (const body of [null, undefined, 'x', [], {}, { sharedText: 37.5665 }, { sharedText: '   ' }, { sharedText: 'x'.repeat(2001) }]) {
      expect(await call('demo-1', body), JSON.stringify(body)).toEqual(INVALID_SHARED_TEXT);
    }
    expect(await call('demo-1', { sharedText: '37.5665, 126.9780', dryRun: 'yes' })).toEqual({
      status: 400,
      body: { error: 'invalid_dry_run' },
    });
    const share = vi.fn(async () => RESULT);
    expect(await call('demo-1', { sharedText: 'x'.repeat(2000) }, share)).toEqual({ status: 200, body: RESULT });
    expect(share).toHaveBeenCalledWith('demo-1', 'x'.repeat(2000), false);
  });

  it('turns NavBridgeError into the error body and lets other errors through', async () => {
    const notFound = vi.fn(async () => { throw new NavBridgeError('nav_destination_not_found', 404); });
    expect(await call('demo-1', { sharedText: 'x', dryRun: true }, notFound)).toEqual({
      status: 404,
      body: { error: 'nav_destination_not_found' },
    });
    expect(notFound).toHaveBeenCalledWith('demo-1', 'x', true);
    const broken = vi.fn(async () => { throw new TypeError('boom'); });
    await expect(call('demo-1', { sharedText: 'x' }, broken)).rejects.toThrow('boom');
  });
});
