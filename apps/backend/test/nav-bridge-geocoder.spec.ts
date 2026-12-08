import { describe, expect, it } from 'vitest';
import { KakaoGeocoder } from '../src/modules/nav-bridge/kakao-geocoder';
import { loadNavBridgeConfig, NavBridgeConfigError } from '../src/modules/nav-bridge/nav-bridge.config';
import { NavBridgeError } from '../src/modules/nav-bridge/nav-bridge.errors';
import { NavBridgeService } from '../src/modules/nav-bridge/nav-bridge.service';
import { parseSharedInput } from '../src/modules/nav-bridge/share-text.parser';
import {
  KAKAO_ABROAD,
  KAKAO_ADDRESS_HIT,
  KAKAO_EMPTY,
  KAKAO_KEYWORD_HIT,
  SHARE_TEXTS,
  fakeCommands,
  fakeHops,
  fakeHttp,
} from './nav-bridge.fixtures';

const KEYWORD = 'https://dapi.kakao.com/v2/local/search/keyword.json?query=';

function withKakao(responses: Parameters<typeof fakeHttp>[0], key = 'test-kakao-key') {
  const http = fakeHttp(responses);
  const config = loadNavBridgeConfig({ NAV_GEOCODING_ENABLED: 'true', KAKAO_REST_API_KEY: key });
  return { http, geocoder: new KakaoGeocoder(config, http.transport) };
}

async function failure(promise: Promise<unknown>): Promise<{ status: number; code: string }> {
  try {
    await promise;
    throw new Error('expected the call to fail');
  } catch (error) {
    if (!(error instanceof NavBridgeError)) throw error;
    return { status: error.httpStatus, code: error.code };
  }
}

describe('nav bridge env gates', () => {
  it('keeps live calls off until each flag is the lowercase string true', () => {
    expect(loadNavBridgeConfig({})).toEqual({ shortUrlEnabled: false, geocodingEnabled: false, kakaoRestApiKey: null });
    expect(loadNavBridgeConfig({ NAV_SHORT_URL_ENABLED: 'TRUE', NAV_GEOCODING_ENABLED: '1' })).toMatchObject({
      shortUrlEnabled: false,
      geocodingEnabled: false,
    });
    expect(
      loadNavBridgeConfig({ NAV_SHORT_URL_ENABLED: 'true', NAV_GEOCODING_ENABLED: 'true', KAKAO_REST_API_KEY: ' key ' }),
    ).toEqual({ shortUrlEnabled: true, geocodingEnabled: true, kakaoRestApiKey: 'key' });
  });

  it('refuses to enable geocoding without a Kakao key', () => {
    expect(() => loadNavBridgeConfig({ NAV_GEOCODING_ENABLED: 'true', KAKAO_REST_API_KEY: '  ' })).toThrow(NavBridgeConfigError);
  });
});

describe('KakaoGeocoder', () => {
  it('searches by keyword first and returns the top candidate plus at most five alternatives', async () => {
    const { http, geocoder } = withKakao([KAKAO_KEYWORD_HIT]);
    const result = await geocoder.locate({ queryText: '강남역', address: '서울 강남구 강남대로 지하 396' });
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0].method).toBe('GET');
    expect(http.calls[0].url).toBe(`${KEYWORD}${encodeURIComponent('강남역')}`);
    expect(http.calls[0].headers).toEqual({ Authorization: 'KakaoAK test-kakao-key' });
    expect(result.destination).toEqual({
      lat: 37.497906,
      lng: 127.027607,
      name: '강남역',
      address: '서울 강남구 강남대로 지하 396',
    });
    expect(result.candidates).toHaveLength(5);
    expect(result.candidates[0].name).toBe('강남역 1번 출구');
    expect(http.calls[0].url).not.toContain('test-kakao-key'); // the key travels in the header only
  });

  it('falls back to the address search only when the keyword search is empty', async () => {
    const { http, geocoder } = withKakao([KAKAO_EMPTY, KAKAO_ADDRESS_HIT]);
    const result = await geocoder.locate({ queryText: '서울 강남구 역삼동 648-24' });
    expect(http.calls.map((call) => call.url)).toEqual([
      `${KEYWORD}${encodeURIComponent('서울 강남구 역삼동 648-24')}`,
      `https://dapi.kakao.com/v2/local/search/address.json?query=${encodeURIComponent('서울 강남구 역삼동 648-24')}`,
    ]);
    expect(result).toEqual({
      destination: { lat: 37.498152, lng: 127.028089, name: '서울 강남구 강남대로 지하 396', address: '서울 강남구 강남대로 지하 396' },
      candidates: [],
    });
  });

  it('tries the street address after the place name fails both searches', async () => {
    const { http, geocoder } = withKakao([KAKAO_EMPTY, KAKAO_EMPTY, KAKAO_EMPTY, KAKAO_ADDRESS_HIT]);
    const result = await geocoder.locate({ queryText: '판교역 판교스페이스본', address: '경기 성남시 분당구 판교역로 160' });
    const queries = http.calls.map((call) => [call.url.includes('/keyword.') ? 'keyword' : 'address', decodeURIComponent(call.url.split('query=')[1])]);
    expect(queries).toEqual([
      ['keyword', '판교역 판교스페이스본'],
      ['address', '판교역 판교스페이스본'],
      ['keyword', '경기 성남시 분당구 판교역로 160'],
      ['address', '경기 성남시 분당구 판교역로 160'],
    ]);
    expect(result.destination.address).toBe('서울 강남구 강남대로 지하 396');
  });

  it('does not repeat a query that is the same as the place name', async () => {
    const { http, geocoder } = withKakao([KAKAO_EMPTY, KAKAO_EMPTY]);
    expect(await failure(geocoder.locate({ queryText: '강남역', address: '강남역' }))).toEqual({
      status: 404,
      code: 'nav_destination_not_found',
    });
    expect(http.calls).toHaveLength(2);
  });

  it('drops candidates outside Korea and every document without usable coordinates', async () => {
    const { geocoder } = withKakao([
      {
        status: 200,
        body: JSON.stringify({
          documents: [
            { place_name: '도쿄타워', x: '139.8142', y: '35.6586' },
            { place_name: '좌표 없음', x: '', y: '' },
            { place_name: '이상한 좌표', x: 'abc', y: '37.5' },
            { place_name: '범위 밖', x: '999', y: '91' },
            { place_name: '제주공항', x: '126.4930', y: '33.5067' },
          ],
        }),
      },
    ]);
    const result = await geocoder.locate({ queryText: '공항' });
    expect(result.destination).toEqual({ lat: 33.5067, lng: 126.493, name: '제주공항' });
    expect(result.candidates).toEqual([]);
    const abroad = withKakao([KAKAO_ABROAD]).geocoder;
    expect(await failure(abroad.locate({ queryText: 'Gangnam' }))).toMatchObject({ code: 'nav_destination_not_found' });
  });

  it('turns a Kakao outage or a malformed answer into a 502 without leaking the body', async () => {
    for (const response of [
      { status: 401, body: '{"message":"invalid app key"}' },
      { status: 429, body: 'Too many requests' },
      { status: 200, body: '<html>' },
      { status: 200, body: '{"documents":"nope"}' },
    ]) {
      const { geocoder } = withKakao([response]);
      const failed = await failure(geocoder.locate({ queryText: '강남역' }));
      expect(failed, response.body).toEqual({ status: 502, code: 'nav_geocoding_failed' });
    }
  });

  it('reports a failed request as a geocoding failure', async () => {
    const config = loadNavBridgeConfig({ NAV_GEOCODING_ENABLED: 'true', KAKAO_REST_API_KEY: 'k' });
    const geocoder = new KakaoGeocoder(config, { request: async () => { throw new Error('ECONNRESET'); } });
    expect(await failure(geocoder.locate({ queryText: '강남역' }))).toEqual({ status: 502, code: 'nav_geocoding_failed' });
  });
});

describe('NavBridgeService geocoding flow', () => {
  function setup(options: { shortUrl?: boolean; hops?: Parameters<typeof fakeHops>[0]; kakao?: Parameters<typeof fakeHttp>[0] } = {}) {
    const hops = fakeHops(options.hops);
    const http = fakeHttp(options.kakao);
    const tesla = fakeCommands();
    const service = new NavBridgeService(
      tesla.commands,
      loadNavBridgeConfig({
        NAV_SHORT_URL_ENABLED: options.shortUrl ? 'true' : undefined,
        NAV_GEOCODING_ENABLED: 'true',
        KAKAO_REST_API_KEY: 'test-kakao-key',
      }),
      hops.transport,
      http.transport,
    );
    return { ...tesla, hops, http, service };
  }

  it('geocodes a KakaoTalk place share: name first, address second', async () => {
    const { service, hops, http, sent } = setup({ shortUrl: true, kakao: [KAKAO_EMPTY, KAKAO_EMPTY, KAKAO_EMPTY, KAKAO_ADDRESS_HIT] });
    const result = await service.share('demo-1', SHARE_TEXTS.kakaoTalkShort, false);
    expect(hops.calls).toEqual(['https://kko.to/abcDEF123']);
    expect(http.calls).toHaveLength(4);
    expect(result.parsed).toMatchObject({ source: 'KAKAO', queryText: '판교역', address: '경기 성남시 분당구 판교역로 160' });
    expect(result.resolvedUrl).toBe('kko.to/abcDEF123');
    expect(result.destination.lat).toBeCloseTo(37.498152);
    expect(sent[0].params).toEqual({ lat: result.destination.lat, lon: result.destination.lng });
  });

  it('keeps using the share text when the short link cannot be reached', async () => {
    const { service, http, hops } = setup({
      shortUrl: true,
      hops: { 'https://place.map.kakao.com/17817082': 'throws' },
      kakao: [KAKAO_KEYWORD_HIT],
    });
    const result = await service.share('demo-1', SHARE_TEXTS.kakaoTalkPlace, true);
    expect(hops.calls).toEqual(['https://place.map.kakao.com/17817082']);
    expect(http.calls[0].url).toContain(encodeURIComponent('강남역'));
    expect(result.destination.name).toBe('강남역');
  });

  it('skips a short link it is not allowed to follow when the share text names the place', async () => {
    const { service, http, hops } = setup({ kakao: [KAKAO_KEYWORD_HIT] });
    const result = await service.share('demo-1', SHARE_TEXTS.kakaoTalkPlace, true);
    expect(hops.calls).toEqual([]);
    expect(http.calls[0].url).toContain(encodeURIComponent('강남역'));
    expect(result).toMatchObject({ resolvedUrl: null, destination: { name: '강남역' }, dispatch: null });
  });

  it('answers 503 when geocoding is needed but switched off, before calling Kakao', async () => {
    const http = fakeHttp();
    const config = loadNavBridgeConfig({ NAV_SHORT_URL_ENABLED: 'true' });
    const tesla = fakeCommands();
    const service = new NavBridgeService(tesla.commands, config, fakeHops().transport, http.transport);
    expect(await failure(service.share('demo-1', SHARE_TEXTS.kakaoTalkShort, false))).toEqual({
      status: 503,
      code: 'nav_geocoding_disabled',
    });
    expect(http.calls).toHaveLength(0);
    expect(tesla.calls).toEqual([]);
    expect(parseSharedInput(SHARE_TEXTS.plainAddress)).toMatchObject({ source: 'UNKNOWN', queryText: '서울특별시 중구 세종대로 110' });
  });

  it('answers 404 when neither search can place the text', async () => {
    const { service } = setup({ shortUrl: true, kakao: [KAKAO_EMPTY, KAKAO_EMPTY, KAKAO_EMPTY, KAKAO_EMPTY] });
    expect(await failure(service.share('demo-1', SHARE_TEXTS.kakaoTalkShort, false))).toEqual({
      status: 404,
      code: 'nav_destination_not_found',
    });
  });
});
