import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresVehicleAccess } from '../../src/modules/auth/vehicle-access';
import { VehicleStateService } from '../../src/modules/vehicles/vehicle-state.service';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

describe.skipIf(!reachable)('Vehicles against Postgres', () => {
  let pool: Pool;
  const ownerId = randomUUID();
  const strangerId = randomUUID();
  let vehicleId: string;

  async function insertUser(id: string): Promise<string> {
    await pool.query("INSERT INTO users (id, email, auth_provider, location_consent) VALUES ($1, $2, $3, 'AGREED')", [id, `${testId('itest-')}@example.invalid`, 'itest']);
    const account = await pool.query(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, 'na', $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`,
      [id, testId('sub-'), Buffer.from('itest-ciphertext')],
    );
    return account.rows[0].id as string;
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 2, application_name: 'voltflow-itest' });
    const accountId = await insertUser(ownerId);
    await insertUser(strangerId);
    const vehicle = await pool.query(
      `INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, display_name, current_state, last_seen_at)
       VALUES ($1, $2, $3, '붕붕이', 'ASLEEP', $4) RETURNING id`,
      [accountId, testId('ITEST'), Math.floor(Math.random() * 1e9), minutesAgo(18)],
    );
    vehicleId = vehicle.rows[0].id as string;
    // Partial records: each signal arrives on its own row.
    await pool.query(
      `INSERT INTO telemetry_samples (ts, vehicle_id, battery_level, charge_state, locked, location) VALUES
       ($2, $1, 78, NULL, NULL, NULL),
       ($3, $1, NULL, 'Disconnected', NULL, NULL),
       ($4, $1, NULL, NULL, TRUE, ST_SetSRID(ST_MakePoint(126.978, 37.5665), 4326)::geography)`,
      [vehicleId, minutesAgo(40), minutesAgo(30), minutesAgo(20)],
    );
  });

  afterAll(async () => {
    if (pool) {
      await pool.query('DELETE FROM users WHERE id = ANY($1)', [[ownerId, strangerId]]).catch(() => undefined);
      await pool.end();
    }
  });

  it('checks ownership through tesla_accounts', async () => {
    const access = new PostgresVehicleAccess(pool);
    expect(await access.isOwner(ownerId, vehicleId)).toBe(true);
    expect(await access.isOwner(strangerId, vehicleId)).toBe(false);
  });

  it('lists only the caller’s vehicles', async () => {
    const service = new VehicleStateService(pool, { get: async () => null });
    expect((await service.listForUser(ownerId)).map((v) => v.id)).toEqual([vehicleId]);
    expect(await service.listForUser(strangerId)).toEqual([]);
  });

  it('lets the owner say a Model Y is a Y L, and no other model', async () => {
    const service = new VehicleStateService(pool, { get: async () => null });
    expect(await service.setModelYVariant(vehicleId, 'Y L')).toBe(false);
    await pool.query("UPDATE vehicles SET model_code = 'Y' WHERE id = $1", [vehicleId]);
    expect(await service.setModelYVariant(vehicleId, 'Y L')).toBe(true);
    expect((await service.listForUser(ownerId))[0].modelCode).toBe('Y L');
  });

  it('builds the Sleep Guard state from the last non-null value of each signal', async () => {
    const service = new VehicleStateService(pool, { get: async () => null });
    const view = await service.stateOf(vehicleId);
    expect(view).toMatchObject({
      vehicleId,
      displayName: '붕붕이',
      state: 'ASLEEP',
      source: 'database',
      sleepGuard: { active: true, wakeUpTriggered: false },
      batteryLevel: 78,
      chargeState: 'Disconnected',
      locked: true,
      location: { lat: 37.5665, lng: 126.978 },
    });
    expect(view?.minutesSinceSeen).toBeGreaterThanOrEqual(17);
  });

  it('prefers the telemetry cache when it has a snapshot', async () => {
    const service = new VehicleStateService(pool, {
      get: async () => ({
        vehicleId: 'vin', state: 'DRIVING', batteryLevel: 70, odometerKm: 1000, chargeState: null, gear: 'D',
        locked: true, sentryMode: false, serviceMode: false, lat: 37.5, lng: 127, seenAt: minutesAgo(0),
        estRangeKm: 301, idealRangeKm: null, insideTempC: 21.5, outsideTempC: 3,
      }),
    });
    expect(await service.stateOf(vehicleId)).toMatchObject({
      source: 'cache', state: 'DRIVING', gear: 'D', batteryLevel: 70, estRangeKm: 301, insideTempC: 21.5, outsideTempC: 3,
    });
  });
});
