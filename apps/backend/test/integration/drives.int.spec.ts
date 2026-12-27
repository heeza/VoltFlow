import { entitlementsFor, TEST_USER_ID } from '../entitlement.fixture';
import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresDrivesStore } from '../../src/modules/drives/drives.repository';
import { DrivesService } from '../../src/modules/drives/drives.service';
import { decodeCursor, parseDateRange } from '../../src/modules/drives/drives-query';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const OTHER_DRIVE_ID = randomUUID();
const BASE = Date.parse('2026-01-10T00:00:00.000Z');
const at = (minutes: number) => new Date(BASE + minutes * 60_000).toISOString();

describe.skipIf(!reachable)('Drives against Postgres/PostGIS', () => {
  let pool: Pool;
  let service: DrivesService;
  const userId = randomUUID();
  let vehicleId: string;
  let otherVehicleId: string;
  let driveIds: string[] = [];

  async function insertDrive(
    target: string,
    startedAt: string,
    overrides: { distanceKm?: number; startSoc?: number; endSoc?: number; status?: string; endedAt?: string | null } = {},
  ): Promise<string> {
    const result = await pool.query(
      `INSERT INTO drives (id, vehicle_id, started_at, ended_at, distance_km, start_soc, end_soc,
                           avg_outside_temp_c, start_location, end_location, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 12.5,
               ST_SetSRID(ST_MakePoint(126.978, 37.5665), 4326)::geography,
               ST_SetSRID(ST_MakePoint(127.0276, 37.4979), 4326)::geography, $8)
       RETURNING id`,
      [
        randomUUID(),
        target,
        startedAt,
        overrides.endedAt === undefined ? new Date(Date.parse(startedAt) + 3_600_000).toISOString() : overrides.endedAt,
        overrides.distanceKm ?? 50,
        overrides.startSoc ?? 80,
        overrides.endSoc ?? 60,
        overrides.status ?? 'COMPLETED',
      ],
    );
    return result.rows[0].id as string;
  }

  async function insertPoint(vehicle: string, ts: string, lat: number, lng: number): Promise<void> {
    await pool.query(
      `INSERT INTO telemetry_samples (ts, vehicle_id, location)
       VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography)`,
      [ts, vehicle, lng, lat],
    );
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    service = new DrivesService(new PostgresDrivesStore(pool), entitlementsFor('PRO'));
    await pool.query("INSERT INTO users (id, email, auth_provider, location_consent) VALUES ($1, $2, $3, 'AGREED')", [
      userId,
      `${testId('itest-')}@example.invalid`,
      'itest',
    ]);
    const account = await pool.query(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, 'na', $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`,
      [userId, testId('sub-'), Buffer.from('itest-ciphertext')],
    );
    const accountId = account.rows[0].id as string;
    const insertVehicle = async (capacity: number | null): Promise<string> => {
      const result = await pool.query(
        'INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, battery_capacity_kwh) VALUES ($1, $2, $3, $4) RETURNING id',
        [accountId, testId('ITEST'), Math.floor(Math.random() * 1_000_000_000), capacity],
      );
      return result.rows[0].id as string;
    };
    vehicleId = await insertVehicle(75);
    otherVehicleId = await insertVehicle(60);

    driveIds = [await insertDrive(vehicleId, at(0)), await insertDrive(vehicleId, at(120)), await insertDrive(vehicleId, at(240))];
    // Not completed: must never show up in the list.
    await insertDrive(vehicleId, at(360), { status: 'IN_PROGRESS', endedAt: null });
    // Same day, other vehicle: must not leak into this vehicle's list or path.
    await pool.query(
      `INSERT INTO drives (id, vehicle_id, started_at, ended_at, distance_km, status)
       VALUES ($1, $2, $3, $4, 10, 'COMPLETED')`,
      [OTHER_DRIVE_ID, otherVehicleId, at(0), at(60)],
    );

    for (let i = 0; i <= 20; i += 1) {
      await insertPoint(vehicleId, at(i), 37.5 + i * 0.001, 127 + i * 0.001);
    }
  });

  afterAll(async () => {
    // ON DELETE CASCADE removes the accounts, vehicles, drives and telemetry of this user.
    if (pool) {
      await pool.query('DELETE FROM users WHERE id = $1', [userId]).catch(() => undefined);
      await pool.end();
    }
  });

  it('lists completed drives newest first with derived energy and efficiency', async () => {
    const page = await service.list(TEST_USER_ID, vehicleId, { from: null, to: null }, 20, null);
    expect(page.items.map((item) => item.startedAt)).toEqual([at(240), at(120), at(0)]);
    expect(page.items[0]).toMatchObject({
      distanceKm: 50,
      durationMin: 60,
      socUsed: 20,
      energyUsedKwh: 15,
      efficiencyWhPerKm: 300,
      avgOutsideTempC: 12.5,
      startLat: 37.5665,
      startLng: 126.978,
      endLat: 37.4979,
      endLng: 127.0276,
    });
    expect(page.nextCursor).toBeNull();
  });

  it('pages with a keyset cursor without repeating or skipping a drive', async () => {
    const first = await service.list(TEST_USER_ID, vehicleId, { from: null, to: null }, 2, null);
    const second = await service.list(TEST_USER_ID, vehicleId, { from: null, to: null }, 2, decodeCursor(first.nextCursor!));
    expect(first.items).toHaveLength(2);
    expect(second.items.map((item) => item.startedAt)).toEqual([at(0)]);
    expect(second.nextCursor).toBeNull();
  });

  it('filters by date range and summarises the same rows', async () => {
    const range = parseDateRange(at(100), at(250));
    const page = await service.list(TEST_USER_ID, vehicleId, range, 20, null);
    expect(page.items.map((item) => item.startedAt)).toEqual([at(240), at(120)]);

    const summary = await service.summarize(TEST_USER_ID, vehicleId, range);
    expect(summary).toEqual({ driveCount: 2, totalDistanceKm: 100, totalEnergyKwh: 30, avgEfficiencyWhPerKm: 300 });
  });

  it('leaves out a gear change in the parking bay', async () => {
    const id = await insertDrive(vehicleId, at(300), { distanceKm: 0.04, startSoc: 60 });
    const page = await service.list(TEST_USER_ID, vehicleId, { from: null, to: null }, 20, null);
    expect(page.items.map((item) => item.id)).not.toContain(id);
    expect((await service.summarize(TEST_USER_ID, vehicleId, { from: null, to: null })).driveCount).toBe(3);
  });

  it('takes the pack size from the model when the car has none stored', async () => {
    await pool.query("UPDATE vehicles SET battery_capacity_kwh = NULL, model_code = 'Y L' WHERE id = $1", [vehicleId]);
    try {
      const all = { from: null, to: null };
      expect((await service.list(TEST_USER_ID, vehicleId, all, 20, null)).items[0]).toMatchObject({ energyUsedKwh: 17.64, efficiencyWhPerKm: 352.8 });
      expect(await service.summarize(TEST_USER_ID, vehicleId, all)).toMatchObject({ totalEnergyKwh: 52.92, avgEfficiencyWhPerKm: 352.8 });
    } finally {
      await pool.query('UPDATE vehicles SET battery_capacity_kwh = 75, model_code = NULL WHERE id = $1', [vehicleId]);
    }
  });

  it('returns a downsampled path with timestamps and a polyline', async () => {
    const path = await service.path(TEST_USER_ID, vehicleId, driveIds[0]);
    expect(path.points.length).toBeGreaterThan(1);
    expect(path.points.length).toBeLessThanOrEqual(500);
    expect(path.points[0]).toEqual([37.5, 127, at(0)]);
    expect(path.points.every(([, , ts]) => ts >= at(0) && ts <= at(60))).toBe(true);
    expect(path.polyline.length).toBeGreaterThan(0);
  });

  it('answers 404 for a drive of another vehicle', async () => {
    await expect(service.path(TEST_USER_ID, vehicleId, OTHER_DRIVE_ID)).rejects.toMatchObject({
      response: { error: 'drive_not_found' },
      status: 404,
    });
  });
});
