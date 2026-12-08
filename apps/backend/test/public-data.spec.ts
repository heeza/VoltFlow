import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPublicDataConfig, type PublicDataConfig } from '../src/modules/public-data/public-data.config';
import { fetchStationPage, parseStationPage, STATION_MAX_PAGES, STATION_PAGE_ROWS } from '../src/modules/public-data/data-go-kr.client';
import { encodeApiKey, redactSecrets } from '../src/modules/public-data/public-data-http';
import { InMemoryPublicDataStore } from '../src/modules/public-data/public-data.repository';
import { mergeChargerItems, parseChargerItem, providerCodeFor, providerRows } from '../src/modules/public-data/station-sync';
import { StationSyncService } from '../src/modules/public-data/station-sync.service';
import type { StationDraft } from '../src/modules/public-data/public-data.types';
import type { HttpRequest, HttpResponse, HttpTransport } from '../src/modules/tesla/http/http-transport';

/** A 공공데이터포털 key as the portal shows it (URL-encoded) and as it decodes. */
const KEY_ENCODED = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789ab%2Bcd%3D%3D';
const KEY_RAW = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789ab+cd==';
const BASE_URL = 'https://example.test/ev';

const charger = (overrides: Record<string, unknown> = {}) => ({
  statId: 'KP000001',
  statNm: '한국전력 강남충전소',
  chgerType: '02',
  addr: '서울특별시 강남구 테헤란로 1',
  lat: '37.5001',
  lng: '127.0011',
  busiId: 'KP',
  busiNm: '한국전력',
  bnm: 'KEPCO',
  ...overrides,
});

/** The portal's JSON envelope. `totalCount` arrives as a string. */
const page = (items: unknown[], totalCount: number | string = items.length) => ({
  response: {
    header: { resultCode: '00', resultMsg: 'NORMAL_SERVICE.' },
    body: { items: { item: items }, numOfRows: String(STATION_PAGE_ROWS), pageNo: '1', totalCount: String(totalCount) },
  },
});

const json = (body: unknown, status = 200): HttpResponse => ({ status, body: JSON.stringify(body) });

const many = (count: number, overrides: (index: number) => Record<string, unknown> = () => ({})) =>
  Array.from({ length: count }, (_, index) =>
    charger({ statId: `ST${String(index).padStart(6, '0')}`, statNm: `충전소 ${index}`, ...overrides(index) }),
  );

/** A page of `length` rows padded with unreadable ones, so a full page stays cheap to build. */
const padded = (length: number, items: unknown[]) => [...Array(length - items.length).fill(null), ...items];

function fakeTransport(respond: (index: number) => HttpResponse) {
  const calls: HttpRequest[] = [];
  const transport: HttpTransport = {
    request: async (input) => {
      calls.push(input);
      return respond(calls.length - 1);
    },
  };
  return { transport, calls };
}

function setup(respond: (index: number) => HttpResponse, config: Partial<PublicDataConfig> = {}) {
  const http = fakeTransport(respond);
  const store = new InMemoryPublicDataStore();
  const full = loadPublicDataConfig({ DATA_GO_KR_SERVICE_KEY: KEY_RAW, STATION_SYNC_API_URL: BASE_URL });
  const service = new StationSyncService({ ...full, ...config }, http.transport, store);
  return { service, store, calls: http.calls };
}

const draft = (overrides: Record<string, unknown>): StationDraft => {
  const stations = new Map<string, StationDraft>();
  mergeChargerItems(stations, [charger(overrides)]);
  return [...stations.values()][0];
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('loadPublicDataConfig', () => {
  it('keeps both workers off by default and uses the portal URL', () => {
    expect(loadPublicDataConfig({})).toEqual({
      stationSyncWorkerEnabled: false,
      stationSyncApiUrl: 'https://apis.data.go.kr/B552584/EvCharger/getChargerInfo',
      dataGoKrServiceKey: null,
      fuelPriceWorkerEnabled: false,
      opnetApiKey: null,
    });
    expect(
      loadPublicDataConfig({
        STATION_SYNC_WORKER_ENABLED: ' TRUE ',
        DATA_GO_KR_SERVICE_KEY: ' key ',
        STATION_SYNC_API_URL: 'http://localhost:9/ev/',
      }),
    ).toMatchObject({ stationSyncWorkerEnabled: true, dataGoKrServiceKey: 'key', stationSyncApiUrl: 'http://localhost:9/ev' });
  });

  it('refuses a station URL that is not http(s)', () => {
    expect(() => loadPublicDataConfig({ STATION_SYNC_API_URL: 'ftp://example.test/ev' })).toThrow('STATION_SYNC_API_URL');
    expect(() => loadPublicDataConfig({ STATION_SYNC_API_URL: 'example.test/ev' })).toThrow('STATION_SYNC_API_URL');
  });
});

describe('key handling', () => {
  it('encodes a key exactly once whether it arrives encoded or plain', () => {
    expect(encodeApiKey(KEY_ENCODED)).toBe(KEY_ENCODED);
    expect(encodeApiKey(KEY_RAW)).toBe(KEY_ENCODED);
  });

  it('strips the key, in any form, and key-like query parameters from text', () => {
    const text = `GET ${BASE_URL}?serviceKey=${KEY_ENCODED}&pageNo=1 failed for ${KEY_RAW}`;
    expect(redactSecrets(text, KEY_RAW)).toBe(`GET ${BASE_URL}?serviceKey=[REDACTED]&pageNo=1 failed for [REDACTED]`);
    expect(redactSecrets('https://www.opinet.co.kr/api/avgAllPrice.do?out=json&code=F123456789&x=1', null)).toBe(
      'https://www.opinet.co.kr/api/avgAllPrice.do?out=json&code=[REDACTED]&x=1',
    );
  });
});

describe('공공데이터포털 station page', () => {
  it('reads the chargers of a page', () => {
    const items = [charger(), charger({ statId: 'KP000002' })];
    expect(parseStationPage(page(items, 41))).toEqual({ items, totalCount: 41 });
  });

  it('accepts one charger as an object, an empty page as "" and a numeric total', () => {
    const single = { response: { header: { resultCode: '00' }, body: { items: { item: charger() }, totalCount: 1 } } };
    expect(parseStationPage(single)).toEqual({ items: [charger()], totalCount: 1 });
    expect(parseStationPage(page([]))).toEqual({ items: [], totalCount: 0 });
    expect(parseStationPage({ response: { header: { resultCode: '00' }, body: { items: '' } } })).toEqual({
      items: [],
      totalCount: null,
    });
  });

  it('raises the portal result code instead of treating an error page as an empty feed', () => {
    const refused = { response: { header: { resultCode: '30', resultMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR.' } } };
    expect(() => parseStationPage(refused)).toThrow('data_go_kr_error_30: SERVICE_KEY_IS_NOT_REGISTERED_ERROR.');
    expect(() => parseStationPage({})).toThrow('data_go_kr_error_missing');
  });

  it('sends the key and the paging parameters through the transport', async () => {
    const { transport, calls } = fakeTransport(() => json(page([charger()], 2)));
    expect(await fetchStationPage(transport, BASE_URL, KEY_ENCODED, 3)).toEqual({ items: [charger()], totalCount: 2 });
    expect(calls[0]).toEqual({
      url: `${BASE_URL}?serviceKey=${KEY_ENCODED}&pageNo=3&numOfRows=9999&dataType=JSON`,
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  });

  it('reports a non-2xx answer, a non-JSON body and a transport failure with the key removed', async () => {
    const echo = `unavailable for ${BASE_URL}?serviceKey=${KEY_ENCODED}`;
    const cases: Array<[HttpResponse, string]> = [
      [{ status: 503, body: echo }, `data_go_kr_http_503: unavailable for ${BASE_URL}?serviceKey=[REDACTED]`],
      [{ status: 200, body: `<html>${KEY_RAW}</html>` }, 'data_go_kr_invalid_json: <html>[REDACTED]</html>'],
    ];
    for (const [response, message] of cases) {
      const { transport } = fakeTransport(() => response as HttpResponse);
      await expect(fetchStationPage(transport, BASE_URL, KEY_RAW, 1)).rejects.toThrow(message);
    }
    const broken: HttpTransport = { request: async () => { throw new Error(`ECONNREFUSED ${KEY_ENCODED}`); } };
    await expect(fetchStationPage(broken, BASE_URL, KEY_RAW, 1)).rejects.toThrow(`data_go_kr_request_failed: ECONNREFUSED [REDACTED]`);
  });

  it('gives up on a request that never answers', async () => {
    vi.useFakeTimers();
    const { transport } = fakeTransport(() => json(page([])));
    transport.request = () => new Promise(() => undefined);
    const rejection = expect(fetchStationPage(transport, BASE_URL, KEY_RAW, 1)).rejects.toThrow('public_data_http_timeout');
    await vi.advanceTimersByTimeAsync(30_001);
    await rejection;
  });
});

describe('charger rows → stations', () => {
  it.each([
    ['33', '124', true],
    ['39', '132', true],
    [37.5001, 127.0011, true],
    ['32.9999', '126.9', false],
    ['39.0001', '126.9', false],
    ['37.5', '123.99', false],
    ['37.5', '132.01', false],
    ['0', '0', false],
    ['', '127', false],
    [null, '127', false],
    ['abc', '127', false],
    ['37.5', '  ', false],
  ])('keeps lat=%s lng=%s only inside South Korea (expect %s)', (lat, lng, kept) => {
    expect(parseChargerItem(charger({ lat, lng })) !== null).toBe(kept);
  });

  it('skips a charger without a station id, name or operator', () => {
    expect(parseChargerItem(charger({ statId: '' }))).toBeNull();
    expect(parseChargerItem(charger({ statNm: undefined }))).toBeNull();
    expect(parseChargerItem(charger({ busiId: ' ' }))).toBeNull();
    expect(parseChargerItem('x')).toBeNull();
    const stations = new Map<string, StationDraft>();
    expect(mergeChargerItems(stations, [charger(), null, charger({ lat: 0 })])).toBe(2);
    expect(stations.size).toBe(1);
  });

  it('folds the chargers of one station, across pages, into one row where a DC charger wins', () => {
    const stations = new Map<string, StationDraft>();
    mergeChargerItems(stations, [charger({ chgerType: '02' }), charger({ chgerType: '04', addr: '' })]);
    mergeChargerItems(stations, [charger({ chgerType: '07', busiNm: 'KEPCO' })]);
    expect([...stations.values()]).toEqual([
      {
        externalStatId: 'KP000001',
        name: '한국전력 강남충전소',
        address: '서울특별시 강남구 테헤란로 1',
        busiId: 'KP',
        operatorNames: ['한국전력', 'KEPCO'],
        chargerType: 'DC_FAST',
        lat: 37.5001,
        lng: 127.0011,
      },
    ]);
  });

  it.each([
    ['01', 'DC_FAST'],
    ['03', 'DC_FAST'],
    ['04', 'DC_FAST'],
    ['05', 'DC_FAST'],
    ['06', 'DC_FAST'],
    ['09', 'DC_FAST'],
    ['10', 'DC_FAST'],
    ['11', 'DC_FAST'],
    [1, 'DC_FAST'],
    ['02', 'AC_SLOW'],
    ['07', 'AC_SLOW'],
    ['08', 'AC_SLOW'],
    ['99', 'AC_SLOW'],
    [undefined, 'AC_SLOW'],
  ])('maps chgerType %s to %s', (chgerType, expected) => {
    expect(draft({ chgerType }).chargerType).toBe(expected);
  });
});

describe('operator → provider', () => {
  it('maps a known busiId to the seeded provider code only when the operator name agrees', () => {
    expect(providerCodeFor(draft({ busiId: 'KP', busiNm: '한국전력', bnm: '강남지점' }))).toBe('KEPCO');
    expect(providerCodeFor(draft({ busiId: 'PW', busiNm: '(주)파워큐브', bnm: '' }))).toBe('POWERCUBE');
    expect(providerCodeFor(draft({ busiId: 'ME', busiNm: '기후에너지환경부', bnm: '' }))).toBe('MOE');
    expect(providerCodeFor(draft({ busiId: 'PI', busiNm: 'GS차지비', bnm: '' }))).toBe('CHARGEEV');
    expect(providerCodeFor(draft({ busiId: 'EV', busiNm: '에버온', bnm: '' }))).toBe('EVERON');
    expect(providerCodeFor(draft({ busiId: 'TE', busiNm: '테슬라', bnm: '' }))).toBe('SUPERCHARGER');
    // KE is 한국전기차인프라기술 in the official 코드표, not 한국전력.
    expect(providerCodeFor(draft({ busiId: 'KE', busiNm: '한국전기차인프라기술', bnm: '' }))).toBe('OP_KE');
    // A wrong guess in the table must not bill another operator's tariff: it stays an unknown operator.
    expect(providerCodeFor(draft({ busiId: 'KP', busiNm: '환경부', bnm: '' }))).toBe('OP_KP');
    expect(providerCodeFor(draft({ busiId: 'XX', busiNm: '한국전력', bnm: '' }))).toBe('OP_XX');
  });

  it('names a new provider after the operator and falls back to the code', () => {
    const rows = [
      draft({ statId: 'XX000001', busiId: 'XX', busiNm: '제주도', bnm: '제주테크노파크' }),
      draft({ statId: 'XX000002', busiId: 'XX', busiNm: '제주도', bnm: '다른 지점' }),
      draft({ statId: 'YY000001', busiId: 'YY', busiNm: '', bnm: null }),
      draft({ busiId: 'KP', busiNm: '한국전력', bnm: 'KEPCO' }),
    ];
    expect(providerRows(rows)).toEqual([
      { code: 'OP_XX', nameKo: '제주도' },
      { code: 'OP_YY', nameKo: 'YY' },
      { code: 'KEPCO', nameKo: '한국전력' },
    ]);
  });
});

describe('StationSyncService', () => {
  it('upserts one row per station with its provider', async () => {
    const items = [
      ...many(3, () => ({ busiId: 'XX', busiNm: '신규사업자', chgerType: '02' })),
      charger({ statId: 'KP000009', chgerType: '04' }),
      charger({ statId: 'KP000009', chgerId: '02', chgerType: '02' }),
      charger({ statId: 'BAD00001', lat: '0' }),
    ];
    const { service, store } = setup(() => json(page(items, 5)));

    expect(await service.run()).toEqual({
      status: 'SUCCEEDED',
      counts: { pages: 1, fetched: 6, stations: 4, skipped: 1, pageCapReached: 0, upserted: 4, failedBatches: 0 },
    });
    expect([...store.providers.keys()]).toEqual(['OP_XX', 'KEPCO']);
    expect(store.stations.get('KP000009')).toMatchObject({ providerId: 'provider-KEPCO', chargerType: 'DC_FAST', name: '한국전력 강남충전소' });
    expect(store.stations.get('ST000000')).toMatchObject({ providerId: 'provider-OP_XX', chargerType: 'AC_SLOW' });
    expect(store.runs).toMatchObject([{ job: 'STATION_SYNC', status: 'SUCCEEDED', error: null }]);
  });

  it('pages until a short page, and stops early once the reported total is reached', async () => {
    const last = many(10, (index) => ({ statId: `ST1${String(index).padStart(5, '0')}` }));
    const paged = setup((index) =>
      json(index === 0 ? page(padded(STATION_PAGE_ROWS, many(1)), STATION_PAGE_ROWS + 10) : page(last)),
    );
    const first = await paged.service.run();
    expect(paged.calls.map((call) => new URL(call.url).searchParams.get('pageNo'))).toEqual(['1', '2']);
    expect(first).toMatchObject({
      status: 'SUCCEEDED',
      counts: { pages: 2, fetched: STATION_PAGE_ROWS + 10, stations: 11, skipped: STATION_PAGE_ROWS - 1 },
    });

    const exact = setup(() => json(page(padded(STATION_PAGE_ROWS, many(1)))));
    expect(await exact.service.run()).toMatchObject({ counts: { pages: 1, stations: 1 } });
    expect(exact.calls).toHaveLength(1);

    // The portal may cap numOfRows below what was asked: a short page is then not the last one.
    const capped = [1000, 1000, 500].map((size, index) => json(page(many(size, (row) => ({ statId: `ST${index}${String(row).padStart(5, '0')}` })), 2500)));
    expect(await setup(() => capped.shift()!).service.run()).toMatchObject({
      counts: { pages: 3, fetched: 2500, stations: 2500 },
    });
    // An empty page ends the loop even when the reported total claims there is more.
    const lying = [json(page(many(1000), 5000)), json(page([]))];
    expect(await setup(() => lying.shift()!).service.run()).toMatchObject({ counts: { pages: 2, fetched: 1000 } });
  });

  it('stops at the page cap and says so instead of paging forever', async () => {
    const { service, calls } = setup(() => json(page(padded(STATION_PAGE_ROWS, many(1)), 10_000_000)));
    expect(await service.run()).toMatchObject({ status: 'SUCCEEDED', counts: { pages: STATION_MAX_PAGES, pageCapReached: 1, stations: 1 } });
    expect(calls).toHaveLength(STATION_MAX_PAGES);
  });

  it('fails the run without writing stations when a page fails, and keeps the key out of the record', async () => {
    const { service, store, calls } = setup(
      (index) =>
        index === 0 ? json(page(padded(STATION_PAGE_ROWS, many(1)), STATION_PAGE_ROWS * 3)) : { status: 503, body: `down ${BASE_URL}?serviceKey=${KEY_ENCODED}` },
      { dataGoKrServiceKey: KEY_ENCODED },
    );
    const result = await service.run();
    expect(result).toMatchObject({ status: 'FAILED', error: `data_go_kr_http_503: down ${BASE_URL}?serviceKey=[REDACTED]` });
    expect(JSON.stringify(store.runs)).not.toContain(KEY_RAW.slice(0, 20));
    expect(store.stations.size).toBe(0);
    expect(calls).toHaveLength(2);
  });

  it('refuses to call the portal without a key', async () => {
    const { service, calls } = setup(() => json(page([charger()])), { dataGoKrServiceKey: null });
    expect(await service.run()).toEqual({ status: 'FAILED', error: 'data_go_kr_service_key_missing' });
    expect(calls).toHaveLength(0);
  });

  it('keeps going when one batch fails, and reports it with the station ids', async () => {
    const { service, store } = setup(() => json(page(many(1001, () => ({ busiId: 'XX', busiNm: '신규사업자' })))));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const upsert = store.upsertStations.bind(store);
    store.upsertStations = async (rows) => {
      if (rows[0].externalStatId === 'ST000500') throw new Error('bad row');
      return upsert(rows);
    };

    expect(await service.run()).toEqual({
      status: 'SUCCEEDED',
      counts: { pages: 1, fetched: 1001, stations: 1001, skipped: 0, pageCapReached: 0, upserted: 501, failedBatches: 1 },
    });
    expect(store.stations.size).toBe(501);
    expect(error).toHaveBeenCalledWith('station_sync_batch_failed', {
      statIds: ['ST000500', 'ST000501', 'ST000502', 'ST000503', 'ST000504'],
      error: 'bad row',
    });
  });

  it('runs once per KST day after 04:00 and retries the same day after a failure', async () => {
    const failing = setup((index) => (index === 0 ? { status: 500, body: 'down' } : json(page([charger()]))));
    failing.store.clock = () => Date.parse('2026-12-08T19:00:00.000Z');
    // 03:59:59 KST on Dec 9 is too early; 04:00 is the first allowed minute.
    expect(await failing.service.syncIfDue('2026-12-08T18:59:59.000Z')).toBeNull();
    expect(await failing.service.syncIfDue('2026-12-08T19:00:00.000Z')).toMatchObject({ status: 'FAILED', error: 'data_go_kr_http_500: down' });
    // 14:00 KST the same day: no success yet, so it runs again and succeeds.
    expect(await failing.service.syncIfDue('2026-12-09T05:00:00.000Z')).toMatchObject({ status: 'SUCCEEDED' });
    // 00:30 KST on Dec 10 is before 04:00; 04:30 is a new KST day and runs again.
    expect(await failing.service.syncIfDue('2026-12-09T15:30:00.000Z')).toBeNull();
    expect(await failing.service.syncIfDue('2026-12-09T19:30:00.000Z')).toMatchObject({ status: 'SUCCEEDED' });
    expect(failing.store.runs.map((run) => run.status)).toEqual(['FAILED', 'SUCCEEDED', 'SUCCEEDED']);
    expect(failing.calls).toHaveLength(3);
  });
});
