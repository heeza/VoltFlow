import { entitlementsFor, TEST_USER_ID } from '../entitlement.fixture';
import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresBatteryHealthStore } from '../../src/modules/battery-health/battery-health.repository';
import { BatteryHealthService } from '../../src/modules/battery-health/battery-health.service';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const NOW = new Date().toISOString();
const RECORDED_DATE = new Date(Date.parse(NOW) + 9 * 3_600_000).toISOString().slice(0, 10);
const daysAgo = (days: number) => new Date(Date.parse(NOW) - days * 86_400_000).toISOString();

describe.skipIf(!reachable)('Battery health against Postgres', () => {
  let pool: Pool;
  let store: PostgresBatteryHealthStore;
  let service: BatteryHealthService;
  const userId = randomUUID();
  const cohortVehicles: string[] = [];
  let soloVehicleId: string;

  async function insertVehicle(modelCode: string, odometerKm: number): Promise<string> {
    const result = await pool.query(
      `INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, model_code, trim_badging, model_year, battery_capacity_kwh)
       VALUES ($1, $2, $3, $4, 'LR', 2024, 75) RETURNING id`,
      [accountId, testId('ITEST'), Math.floor(Math.random() * 1_000_000_000), modelCode],
    );
    const vehicleId = result.rows[0].id as string;
    await pool.query('INSERT INTO telemetry_samples (ts, vehicle_id, odometer_km, battery_level, ideal_range_km, outside_temp_c) VALUES ($1, $2, $3, 50, 200, 15)', [
      daysAgo(1),
      vehicleId,
      odometerKm,
    ]);
    return vehicleId;
  }

  let accountId: string;

  /** The daily run is scoped to this test's vehicles so shared tables are not written for others. */
  class ScopedStore extends PostgresBatteryHealthStore {
    constructor(pool: Pool, private readonly ids: string[]) {
      super(pool);
    }

    async loadVehicles(limit: number) {
      return (await super.loadVehicles(limit)).filter((vehicle) => this.ids.includes(vehicle.vehicleId));
    }
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    store = new PostgresBatteryHealthStore(pool);
    await pool.query('INSERT INTO users (id, email, auth_provider) VALUES ($1, $2, $3)', [
      userId,
      `${testId('itest-')}@example.invalid`,
      'itest',
    ]);
    const account = await pool.query(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, 'na', $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`,
      [userId, testId('sub-'), Buffer.from('itest-ciphertext')],
    );
    accountId = account.rows[0].id as string;

    // Five peers in one cohort (same model/trim/year and 20,000 km bucket) plus one lone model.
    // The model codes are unique per run so other agents' vehicles cannot join the cohort.
    const cohortModel = testId('3');
    for (let i = 0; i < 5; i += 1) cohortVehicles.push(await insertVehicle(cohortModel, 30_000 + i * 100));
    soloVehicleId = await insertVehicle(testId('Y'), 30_000);
    service = new BatteryHealthService(new ScopedStore(pool, [...cohortVehicles, soloVehicleId]), entitlementsFor('PRO'));

    // One usable charge each: SOC 20 -> 80, 45 kWh => 75 kWh usable.
    for (const vehicleId of [...cohortVehicles, soloVehicleId]) {
      await pool.query(
        `INSERT INTO charges (vehicle_id, started_at, ended_at, start_soc, end_soc, energy_added_kwh, status)
         VALUES ($1, $2, $3, 20, 80, 45, 'COMPLETED')`,
        [vehicleId, daysAgo(2), daysAgo(1.9)],
      );
      await pool.query(
        'INSERT INTO telemetry_samples (ts, vehicle_id, outside_temp_c) VALUES ($1, $2, 15)',
        [daysAgo(1.95), vehicleId],
      );
    }
    // A cold-weather charge and a tiny swing must not move the estimate.
    await pool.query(
      `INSERT INTO charges (vehicle_id, started_at, ended_at, start_soc, end_soc, energy_added_kwh, status)
       VALUES ($1, $2, $3, 10, 90, 20, 'COMPLETED')`,
      [cohortVehicles[0], daysAgo(3), daysAgo(2.9)],
    );
    await pool.query('INSERT INTO telemetry_samples (ts, vehicle_id, outside_temp_c) VALUES ($1, $2, 2)', [
      daysAgo(2.95),
      cohortVehicles[0],
    ]);
    await pool.query(
      `INSERT INTO charges (vehicle_id, started_at, ended_at, start_soc, end_soc, energy_added_kwh, status)
       VALUES ($1, $2, $3, 70, 80, 30, 'COMPLETED')`,
      [cohortVehicles[0], daysAgo(4), daysAgo(3.9)],
    );
  });

  afterAll(async () => {
    // ON DELETE CASCADE removes the accounts, vehicles, charges, telemetry and snapshots.
    if (pool) {
      await pool.query('DELETE FROM users WHERE id = $1', [userId]).catch(() => undefined);
      await pool.end();
    }
  });

  it('estimates capacity, writes one snapshot per vehicle per day and ranks the cohort', async () => {
    const before = await pool.query('SELECT count(*)::int AS n FROM battery_health_snapshots WHERE vehicle_id = ANY($1)', [
      [...cohortVehicles, soloVehicleId],
    ]);
    expect(before.rows[0].n).toBe(0);

    const summary = await service.runDaily(NOW);
    expect(summary.recordedDate).toBe(RECORDED_DATE);
    // Other agents share this database, so only this user's rows are asserted.
    const rows = await pool.query(
      `SELECT vehicle_id, odometer_km, estimated_capacity_kwh, soh_percent, peer_percentile, peer_cohort_size, range_based_full_range_km
       FROM battery_health_snapshots WHERE vehicle_id = ANY($1) ORDER BY vehicle_id`,
      [[...cohortVehicles, soloVehicleId]],
    );
    expect(rows.rows).toHaveLength(6);
    for (const row of rows.rows) {
      expect(Number(row.estimated_capacity_kwh)).toBe(75);
      expect(Number(row.soh_percent)).toBe(100);
      expect(Number(row.range_based_full_range_km)).toBe(400);
    }

    const peers = rows.rows.filter((row) => cohortVehicles.includes(row.vehicle_id));
    expect(peers.every((row) => Number(row.peer_cohort_size) === 5)).toBe(true);
    expect(peers.every((row) => row.peer_percentile !== null)).toBe(true);
    // A cohort of one vehicle is too small to publish a percentile.
    const solo = rows.rows.find((row) => row.vehicle_id === soloVehicleId);
    expect(solo.peer_percentile).toBeNull();
    expect(Number(solo.peer_cohort_size)).toBe(1);
  });

  it('is idempotent for the same day', async () => {
    await service.runDaily(NOW);
    const rows = await pool.query('SELECT count(*)::int AS n FROM battery_health_snapshots WHERE vehicle_id = ANY($1)', [
      [...cohortVehicles, soloVehicleId],
    ]);
    expect(rows.rows[0].n).toBe(6);
  });

  it('serves the latest snapshot and the daily series', async () => {
    const health = await service.getHealth(TEST_USER_ID, cohortVehicles[0], 180, NOW);
    expect(health.latest).toMatchObject({
      date: RECORDED_DATE,
      estimatedCapacityKwh: 75,
      sohPercent: 100,
      cohortSizeBucket: '5-9',
      rangeBasedFullRangeKm: 400,
    });
    expect(health.series).toHaveLength(1);

    // A vehicle that was never snapshotted has no latest and no series.
    const none = await service.getHealth(TEST_USER_ID, randomUUID(), 180, NOW);
    expect(none.latest).toBeNull();
    expect(none.series).toEqual([]);
  });
});
