import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresChargeSettlementStore } from '../../src/modules/charging/charge-settlement.repository';
import { FuelPriceService } from '../../src/modules/public-data/fuel-price.service';
import { loadPublicDataConfig } from '../../src/modules/public-data/public-data.config';
import { PostgresPublicDataStore, type PublicDataStore } from '../../src/modules/public-data/public-data.repository';
import { StationSyncService } from '../../src/modules/public-data/station-sync.service';
import { runRecorded } from '../../src/modules/public-data/sync-run';
import type { HttpRequest, HttpTransport } from '../../src/modules/tesla/http/http-transport';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

// Off the east coast, far from the Seoul coordinates other specs use.
const BASE_LAT = 36.2;
const BASE_LNG = 129.0;
const STATIONS = 602;
// A trading day no real Opinet sync can write, so the "latest" assertions cannot race real data.
const FUTURE_TRADE_DATE = '2999-12-31';

describe.skipIf(!reachable)('Public data sync against Postgres/PostGIS', () => {
  let pool: Pool;
  let store: PublicDataStore;
  // Every row this file inserts carries this prefix, so cleanup touches only those rows.
  const prefix = testId('ITESTPD');
  const operatorCode = `OP_${prefix}OP`;
  const startedAt = new Date().toISOString();

  /** Two chargers per station; every other station also has a DC charger. 1,204 rows cross two 500-row batches. */
  const chargerRow = (index: number): Record<string, unknown> => {
    const station = Math.floor(index / 2);
    return {
      statId: `${prefix}${String(station).padStart(5, '0')}`,
      statNm: `통합충전소 ${station}`,
      chgerId: String((index % 2) + 1).padStart(2, '0'),
      chgerType: index % 2 === 1 && station % 2 === 0 ? '04' : '02',
      addr: `서울특별시 강남구 테스트로 ${station}`,
      lat: (BASE_LAT + station * 0.0001).toFixed(6),
      lng: (BASE_LNG + station * 0.0001).toFixed(6),
      busiId: `${prefix}OP`,
      busiNm: '통합 테스트 사업자',
      bnm: '테스트 지점',
    };
  };

  const transport: HttpTransport = {
    request: async (input: HttpRequest) => {
      const body = input.url.includes('opinet')
        ? {
            RESULT: {
              RESULT_CODE: '000',
              OIL_PRICE: [
                { TRADE_DATE: FUTURE_TRADE_DATE.replaceAll('-', ''), PRODUCT_CODE: 'B027', PRODUCT_NAME: '휘발유', PRICE: '1712.50' },
                { TRADE_DATE: FUTURE_TRADE_DATE.replaceAll('-', ''), PRODUCT_CODE: 'D047', PRODUCT_NAME: '자동차용경유', PRICE: '1600.00' },
              ],
            },
          }
        : {
            response: {
              header: { resultCode: '00', resultMsg: 'NORMAL_SERVICE.' },
              body: { items: { item: Array.from({ length: STATIONS * 2 }, (_, index) => chargerRow(index)) }, totalCount: String(STATIONS * 2) },
            },
          };
      return { status: 200, body: JSON.stringify(body) };
    },
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    store = new PostgresPublicDataStore(pool);
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query('DELETE FROM kr_charging_stations WHERE external_stat_id LIKE $1', [`${prefix}%`]).catch(() => undefined);
    await pool.query('DELETE FROM kr_charging_providers WHERE code = $1', [operatorCode]).catch(() => undefined);
    await pool.query('DELETE FROM fuel_prices WHERE trade_date = $1::date', [FUTURE_TRADE_DATE]).catch(() => undefined);
    await pool.query(
      "DELETE FROM public_data_sync_runs WHERE job IN ('STATION_SYNC', 'FUEL_PRICE_SYNC') AND started_at >= $1",
      [startedAt],
    ).catch(() => undefined);
    await pool.end();
  });

  it('has 07-public-data.sql applied', async () => {
    const tables = await pool.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)`,
      [['fuel_prices', 'public_data_sync_runs']],
    );
    // Missing on a volume created before this file: psql "$DATABASE_URL" -f infra/db/init/07-public-data.sql
    expect(tables.rows.map((row) => row.table_name).sort()).toEqual(['fuel_prices', 'public_data_sync_runs']);
    const index = await pool.query(`SELECT indexname FROM pg_indexes WHERE indexname = 'idx_public_data_sync_runs_job_started'`);
    expect(index.rows).toHaveLength(1);
  });

  it('syncs chargers into one row per station, repeats in place, and the settlement store finds them', async () => {
    const service = new StationSyncService(
      loadPublicDataConfig({ DATA_GO_KR_SERVICE_KEY: 'itest-key', STATION_SYNC_API_URL: 'https://itest.invalid/ev' }),
      transport,
      store,
    );
    const counts = { pages: 1, fetched: STATIONS * 2, stations: STATIONS, skipped: 0, pageCapReached: 0, upserted: STATIONS, failedBatches: 0 };
    expect(await service.run()).toEqual({ status: 'SUCCEEDED', counts });
    expect(await service.run()).toEqual({ status: 'SUCCEEDED', counts });

    const rows = await pool.query(
      `SELECT s.id, s.external_stat_id, s.name, s.address, s.charger_type, p.code,
              ST_Y(s.location::geometry) AS lat, ST_X(s.location::geometry) AS lng
       FROM kr_charging_stations s JOIN kr_charging_providers p ON p.id = s.provider_id
       WHERE s.external_stat_id LIKE $1 ORDER BY s.external_stat_id`,
      [`${prefix}%`],
    );
    expect(rows.rows).toHaveLength(STATIONS);
    expect(rows.rows[0]).toMatchObject({
      external_stat_id: `${prefix}00000`,
      name: '통합충전소 0',
      address: '서울특별시 강남구 테스트로 0',
      charger_type: 'DC_FAST',
      code: operatorCode,
    });
    expect(Number(rows.rows[0].lat)).toBeCloseTo(BASE_LAT, 6);
    expect(Number(rows.rows[0].lng)).toBeCloseTo(BASE_LNG, 6);
    expect(rows.rows[1].charger_type).toBe('AC_SLOW');

    // What the settlement engine (docs/04 §2.1 step 1, 2순위) sees within 50 m of a synced station.
    const target = rows.rows.find((row) => row.external_stat_id === `${prefix}00007`)!;
    const found = await new PostgresChargeSettlementStore(pool).findNearestStation(
      BASE_LAT + 7 * 0.0001,
      BASE_LNG + 7 * 0.0001,
      50,
    );
    expect(found).toMatchObject({ id: target.id, name: '통합충전소 7', chargerType: 'AC_SLOW' });
  });

  it('records every run and gates the day on the last success', async () => {
    expect(await store.hasSucceededSince('STATION_SYNC', startedAt)).toBe(true);
    expect(await store.hasSucceededSince('FUEL_PRICE_SYNC', startedAt)).toBe(false);
    expect(await runRecorded(store, 'FUEL_PRICE_SYNC', async () => { throw new Error('itest failure'); })).toEqual({
      status: 'FAILED',
      error: 'itest failure',
    });
    expect(await store.hasSucceededSince('FUEL_PRICE_SYNC', startedAt)).toBe(false);

    const status = await store.status();
    expect(status.lastRuns.STATION_SYNC).toMatchObject({ status: 'SUCCEEDED', error: null, counts: { stations: STATIONS, upserted: STATIONS } });
    expect(status.lastRuns.FUEL_PRICE_SYNC).toMatchObject({ status: 'FAILED', error: 'itest failure' });
    expect(status.stationCount).toBeGreaterThanOrEqual(STATIONS);
  });

  it('stores a price per product and trading day and serves the latest gasoline price', async () => {
    const service = new FuelPriceService(loadPublicDataConfig({ OPINET_API_KEY: 'itest-key' }), transport, store);
    expect(await service.run()).toEqual({ status: 'SUCCEEDED', counts: { fetched: 2, upserted: 2 } });
    expect(await service.run()).toEqual({ status: 'SUCCEEDED', counts: { fetched: 2, upserted: 2 } });

    const rows = await pool.query(
      'SELECT product_code, price_krw_per_liter FROM fuel_prices WHERE trade_date = $1::date ORDER BY product_code',
      [FUTURE_TRADE_DATE],
    );
    expect(rows.rows.map((row) => ({ code: row.product_code, price: Number(row.price_krw_per_liter) }))).toEqual([
      { code: 'B027', price: 1712.5 },
      { code: 'D047', price: 1600 },
    ]);
    expect(await service.currentGasolinePriceKrw()).toBe(1712.5);
    expect((await store.status()).latestFuelPriceDate).toBe(FUTURE_TRADE_DATE);
    expect(await store.hasSucceededSince('FUEL_PRICE_SYNC', startedAt)).toBe(true);
  });
});
