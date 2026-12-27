import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresAccountExportStore } from '../../src/modules/users/account-export.store';
import { WarrantyService } from '../../src/modules/warranty/warranty.service';
import { PostgresWarrantyStore } from '../../src/modules/warranty/warranty.store';
import { koreanDay } from '../../src/modules/warranty/warranty';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const day = (days: number) => koreanDay(ago(days));

describe.skipIf(!reachable)('보증 지킴이 against Postgres', () => {
  let pool: Pool;
  let service: WarrantyService;
  let store: PostgresWarrantyStore;
  let vehicle: string;
  const userId = randomUUID(), vin = testId('ITEST');

  const alert = (name: string, days: number) => pool.query(
    `INSERT INTO alert_events (vehicle_id, alert_type, severity, title, body, metadata, created_at)
     VALUES ($1, 'VEHICLE_ALERT_CODE', 'WARNING', $2::text, '', jsonb_build_object('alert_name', $2::text, 'dedupe_key', $2::text || $3::text), $3::timestamptz)`,
    [vehicle, name, ago(days)]);

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    store = new PostgresWarrantyStore(pool);
    service = new WarrantyService(store);
    await pool.query("INSERT INTO users (id, email, auth_provider) VALUES ($1, $2, 'itest')", [userId, `${testId('itest-')}@example.invalid`]);
    const account = (await pool.query(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, 'na', $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`, [userId, testId('sub-'), Buffer.from('x')])).rows[0].id;
    vehicle = (await pool.query(
      "INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, model_code) VALUES ($1, $2, $3, 'Y L') RETURNING id",
      [account, vin, Math.floor(Math.random() * 1e9)])).rows[0].id;
  });
  afterAll(async () => {
    if (!pool) return;
    await pool.query('DELETE FROM users WHERE id = $1', [userId]).catch(() => undefined);
    await pool.end();
  });

  it('reads the odometer from telemetry until there is a drive', async () => {
    expect((await service.view(vehicle, 'ko'))).toMatchObject({ deliveredOn: null, odometerKm: null, coverages: [], signs: [], faults: [] });
    await pool.query('INSERT INTO telemetry_samples (ts, vehicle_id, odometer_km) VALUES ($1, $2, 18000)', [ago(50), vehicle]);
    expect((await store.car(vehicle))!.odometerKm).toBeNull();
    await pool.query('INSERT INTO telemetry_samples (ts, vehicle_id, odometer_km) VALUES ($1, $2, 18010)', [ago(2), vehicle]);
    expect((await store.car(vehicle))!.odometerKm).toBe(18_010);
  });

  it('finds the pace and the day 20,000 km were passed', async () => {
    for (const [days, from, to] of [[40, 19_000, 19_100], [10, 19_990, 20_010], [1, 20_100, 20_200]]) {
      await pool.query(
        "INSERT INTO drives (vehicle_id, started_at, ended_at, start_odometer_km, end_odometer_km, status) VALUES ($1, $2, $2, $3, $4, 'COMPLETED')",
        [vehicle, ago(days), from, to]);
    }
    await service.setDelivered(vehicle, { deliveredOn: day(200) });
    expect(await store.car(vehicle)).toEqual({
      vin, modelCode: 'Y L', deliveredOn: day(200), odometerKm: 20_200, recent: { on: day(40), km: 19_000 }, passedExchangeKmOn: day(10) });
    const view = await service.view(vehicle, 'ko');
    expect(view.kmPerDay).toBe(30);
    expect(view.coverages[0]).toMatchObject({ kind: 'EXCHANGE', ended: true, endsOn: day(10) });
  });

  it('collects the car\'s own faults and leaves out the rest', async () => {
    for (const days of [1, 2, 5]) await alert('BMS_a066_canChargeLess', days);
    await alert('UI_a014_tirePressureLow', 1);
    await alert('ZZZ_a999_unknown', 1);
    const { signs } = await service.view(vehicle, 'en');
    expect(signs).toEqual([expect.objectContaining({ code: 'BMS_a066', times: 3, days: 3, titleKo: '예전만큼 충전되지 않을 수 있습니다', lastOdometerKm: 20_200 })]);
    expect(signs[0].title).not.toMatch(/[가-힣]/);
    // The drive five days ago had not been driven yet beyond 20,010 km.
    expect((await store.signs(vehicle)).at(-1)!.odometerKm).toBe(20_010);
  });

  it('keeps faults, writes the document, backs them up and removes them', async () => {
    const input = { title: '충전이 느립니다', alertCode: 'BMS_a066', serious: true, startedOn: day(60), repairs: [{ requestedOn: day(55), finishedOn: day(50), recurredOn: day(45) }] };
    const { id } = await service.create(vehicle, input);
    expect((await service.view(vehicle, 'ko')).faults).toEqual([expect.objectContaining({ id, startedOn: day(60), step: 'WARRANTY_ONLY', repairDays: 5 })]);
    await service.update(vehicle, id, { ...input, notifiedOn: day(44), closed: true });
    expect((await store.faults(vehicle))[0]).toMatchObject({ notifiedOn: day(44), closed: true });
    expect((await service.document(vehicle, id, 'service')).text).toContain('모두 3번, 3일');
    const backup = await new PostgresAccountExportStore(pool).exportAccount(userId);
    expect(backup!.faults).toEqual([expect.objectContaining({ id, title: '충전이 느립니다' })]);
    expect(backup!.vehicles[0]).toMatchObject({ deliveredOn: day(200) });
    await expect(service.update(randomUUID(), id, input)).rejects.toThrow();
    await service.remove(vehicle, id);
    await expect(service.remove(vehicle, id)).rejects.toThrow();
  });

  it('sends each alert once', async () => {
    expect(await store.carsToWatch()).toContain(vehicle);
    store.carsToWatch = async () => [vehicle];
    expect(await service.sweep(new Date().toISOString())).toBe(1);
    expect(await service.sweep(new Date().toISOString())).toBe(0);
  });
});
