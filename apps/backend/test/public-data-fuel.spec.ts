import 'reflect-metadata';
import { randomBytes } from 'crypto';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/modules/auth/access-token';
import { AuthModule } from '../src/modules/auth/auth.module';
import { FuelPriceWorker } from '../src/modules/public-data/fuel-price.worker';
import { fetchFuelPrices, GASOLINE_PRODUCT_CODE, OPINET_API_URL, parseOpinetPrices } from '../src/modules/public-data/opinet.client';
import { FALLBACK_GASOLINE_PRICE_KRW_PER_LITER, FuelPriceService } from '../src/modules/public-data/fuel-price.service';
import { loadPublicDataConfig, type PublicDataConfig } from '../src/modules/public-data/public-data.config';
import { PublicDataModule } from '../src/modules/public-data/public-data.module';
import { InMemoryPublicDataStore } from '../src/modules/public-data/public-data.repository';
import { SYNC_TICK_MS } from '../src/modules/public-data/sync-run';
import type { HttpRequest, HttpTransport } from '../src/modules/tesla/http/http-transport';

const OPINET_KEY = 'F1234504TestKey9876';

/** One row per product, as `avgAllPrice.do` returns the national averages. B027 is 휘발유. */
const oil = (productCode: string, productName: string, price: string | number, tradeDate = '20261207') => ({
  TRADE_DATE: tradeDate,
  PRODUCT_CODE: productCode,
  PRODUCT_NAME: productName,
  PRICE: price,
  DIFF: '-2.63',
});

const OPINET_ROWS = [
  oil('B034', '고급휘발유', '1965.38'),
  oil('B027', '휘발유', '1712.00'),
  oil('D047', '자동차용경유', '1600.00'),
  oil('C004', '실내등유', '1500.00'),
  oil('K015', 'LPG', '1050.00'),
];

const opinetOk = (rows: unknown[]) => ({ RESULT: { RESULT_CODE: '000', RESULT_MSG: '정상 처리 되었습니다.', OIL_PRICE: rows } });
const json = (body: unknown, status = 200) => ({ status, body: JSON.stringify(body) });

function setup(respond: (index: number) => { status: number; body: string }, config: Partial<PublicDataConfig> = {}) {
  const calls: HttpRequest[] = [];
  const transport: HttpTransport = {
    request: async (input) => {
      calls.push(input);
      return respond(calls.length - 1);
    },
  };
  const store = new InMemoryPublicDataStore();
  const service = new FuelPriceService({ ...loadPublicDataConfig({ OPINET_API_KEY: OPINET_KEY }), ...config }, transport, store);
  return { service, store, calls, transport };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Opinet national average', () => {
  it('reads every product of the trading day', () => {
    expect(parseOpinetPrices(opinetOk(OPINET_ROWS))).toEqual([
      { productCode: 'B034', productName: '고급휘발유', tradeDate: '2026-12-07', priceKrwPerLiter: 1965.38 },
      { productCode: 'B027', productName: '휘발유', tradeDate: '2026-12-07', priceKrwPerLiter: 1712 },
      { productCode: 'D047', productName: '자동차용경유', tradeDate: '2026-12-07', priceKrwPerLiter: 1600 },
      { productCode: 'C004', productName: '실내등유', tradeDate: '2026-12-07', priceKrwPerLiter: 1500 },
      { productCode: 'K015', productName: 'LPG', tradeDate: '2026-12-07', priceKrwPerLiter: 1050 },
    ]);
  });

  it('drops rows with an unusable date or price and raises the Opinet result code', () => {
    const rows = [oil('B027', '휘발유', ''), oil('B027', '휘발유', '0'), oil('B027', '휘발유', '1712', '20261340'), oil('B027', '휘발유', '1712.5'), 'junk'];
    expect(parseOpinetPrices(opinetOk(rows))).toEqual([
      { productCode: 'B027', productName: '휘발유', tradeDate: '2026-12-07', priceKrwPerLiter: 1712.5 },
    ]);
    expect(() => parseOpinetPrices({ RESULT: { RESULT_CODE: '100', RESULT_MSG: '오류' } })).toThrow('opinet_error_100: 오류');
    expect(() => parseOpinetPrices({})).toThrow('opinet_error_missing');
  });

  it('requests the JSON document and reports failures with the key removed', async () => {
    const ok = setup(() => json(opinetOk(OPINET_ROWS)));
    expect(await fetchFuelPrices(ok.transport, OPINET_KEY)).toHaveLength(5);
    expect(ok.calls[0]).toEqual({ url: `${OPINET_API_URL}?out=json&code=${OPINET_KEY}`, method: 'GET', headers: { Accept: 'application/json' } });

    const cases: Array<[{ status: number; body: string }, string]> = [
      [{ status: 500, body: `denied: code=${OPINET_KEY}` }, 'opinet_http_500: denied: code=[REDACTED]'],
      [{ status: 200, body: `<html>${OPINET_KEY}</html>` }, 'opinet_invalid_json: <html>[REDACTED]</html>'],
    ];
    for (const [response, message] of cases) {
      await expect(setup(() => response).service.run()).resolves.toEqual({ status: 'FAILED', error: message });
    }
    const broken: HttpTransport = { request: async () => { throw new Error(`ECONNRESET ${OPINET_KEY}`); } };
    await expect(fetchFuelPrices(broken, OPINET_KEY)).rejects.toThrow('opinet_request_failed: ECONNRESET [REDACTED]');
  });
});

describe('FuelPriceService', () => {
  it('stores one price per product and day', async () => {
    const { service, store } = setup(() => json(opinetOk(OPINET_ROWS)));
    expect(await service.run()).toEqual({ status: 'SUCCEEDED', counts: { fetched: 5, upserted: 5 } });
    expect([...store.fuelPrices.keys()].sort()).toEqual([
      'B027|2026-12-07',
      'B034|2026-12-07',
      'C004|2026-12-07',
      'D047|2026-12-07',
      'K015|2026-12-07',
    ]);
    // The same trading day is written, not duplicated.
    expect(await service.run()).toMatchObject({ counts: { upserted: 5 } });
    expect(store.fuelPrices.size).toBe(5);
  });

  it('returns the latest stored gasoline price, or the documented fallback before the first sync', async () => {
    const { service } = setup(() => json(opinetOk(OPINET_ROWS)));
    expect(FALLBACK_GASOLINE_PRICE_KRW_PER_LITER).toBe(1680);
    expect(await service.currentGasolinePriceKrw()).toBe(1680);
    await service.run();
    expect(await service.currentGasolinePriceKrw()).toBe(1712);
    expect((await new InMemoryPublicDataStore().latestFuelPrice(GASOLINE_PRODUCT_CODE))).toBeNull();
  });

  it('treats a day without prices or a missing key as a failure to retry', async () => {
    expect(await setup(() => json(opinetOk([]))).service.run()).toEqual({ status: 'FAILED', error: 'opinet_no_prices' });
    const noKey = setup(() => json(opinetOk(OPINET_ROWS)), { opnetApiKey: null });
    expect(await noKey.service.run()).toEqual({ status: 'FAILED', error: 'opinet_api_key_missing' });
    expect(noKey.calls).toHaveLength(0);
  });

  it('is gated to one success per KST day after 04:00', async () => {
    const { service, store, calls } = setup(() => json(opinetOk(OPINET_ROWS)));
    store.clock = () => Date.parse('2026-12-08T19:05:00.000Z');
    expect(await service.syncIfDue('2026-12-08T18:59:59.000Z')).toBeNull();
    expect(await service.syncIfDue('2026-12-08T19:05:00.000Z')).toMatchObject({ status: 'SUCCEEDED' });
    expect(await service.syncIfDue('2026-12-09T10:00:00.000Z')).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

describe('FuelPriceWorker', () => {
  const ON = { fuelPriceWorkerEnabled: true };

  function build(config: Partial<PublicDataConfig> = {}, pool: Pool | null = {} as Pool, syncIfDue = vi.fn(async () => null)) {
    const worker = new FuelPriceWorker(
      { ...loadPublicDataConfig({ OPINET_API_KEY: OPINET_KEY }), ...config },
      pool,
      { syncIfDue } as unknown as FuelPriceService,
    );
    return { worker, syncIfDue };
  }

  it('starts only when the flag is on and both the key and the database are configured', async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const { worker, syncIfDue } of [build(), build({ ...ON, opnetApiKey: null }), build(ON, null)]) {
      worker.onModuleInit();
      expect(syncIfDue).not.toHaveBeenCalled();
      worker.onModuleDestroy();
    }
    expect(error.mock.calls.map(([event]) => event)).toEqual(['fuel_price_worker_not_started', 'fuel_price_worker_not_started']);
    const on = build(ON);
    on.worker.onModuleInit();
    expect(on.syncIfDue).toHaveBeenCalledTimes(1);
    // Async advance lets the tick's promise settle, as it would between ticks 30 minutes apart.
    await vi.advanceTimersByTimeAsync(SYNC_TICK_MS);
    expect(on.syncIfDue).toHaveBeenCalledTimes(2);
    on.worker.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(SYNC_TICK_MS);
    expect(on.syncIfDue).toHaveBeenCalledTimes(2);
  });
});

@Module({ imports: [AuthModule, PublicDataModule] })
class StatusModule {}

describe('GET /api/v1/public-data/status', () => {
  let app: INestApplication;
  let base: string;
  const secret = randomBytes(32).toString('hex');

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.VOLTFLOW_AUTH_SECRET = secret;
    delete process.env.VOLTFLOW_AUTH_ISSUER;
    // No DATABASE_URL / TESLA_PERSISTENCE: the module falls back to its in-memory store.
    delete process.env.DATABASE_URL;
    delete process.env.TESLA_PERSISTENCE;
    app = await NestFactory.create(StatusModule, { logger: ['error'], abortOnError: false });
    app.setGlobalPrefix('api/v1');
    await app.listen(0);
    const address = app.getHttpServer().address();
    base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('needs a bearer token and then shows the last run per job, stations and the fuel date', async () => {
    const anonymous = await fetch(`${base}/api/v1/public-data/status`);
    expect(anonymous.status).toBe(401);
    expect(await anonymous.json()).toEqual({ error: 'unauthorized' });

    const token = signAccessToken({ userId: 'user-test-1' }, secret);
    const response = await fetch(`${base}/api/v1/public-data/status`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      lastRuns: { STATION_SYNC: null, FUEL_PRICE_SYNC: null },
      stationCount: 0,
      latestFuelPriceDate: null,
    });
  });
});
