import { entitlementsFor, TEST_USER_ID } from '../entitlement.fixture';
import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PostgresChargeHistoryStore } from '../../src/modules/charging/charge-history.repository';
import { ChargeHistoryService } from '../../src/modules/charging/charge-history.service';
import { PostgresSavedLocationStore } from '../../src/modules/locations/locations.repository';
import { LocationsService } from '../../src/modules/locations/locations.service';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const HOME = { name: '집', locationType: 'HOME', lat: 37.5665, lng: 126.978 };
const MONTH_START = '2026-02-28T15:00:00.000Z';
const NEXT_MONTH = '2026-03-31T15:00:00.000Z';
const SHARED_END = '2026-03-15T12:00:00.123456Z';

describe.skipIf(!reachable)('Charging history, tariffs and saved locations against Postgres', () => {
  const ownerId = randomUUID();
  const strangerId = randomUUID();
  const [acId, dcId] = [randomUUID(), randomUUID()].sort();
  let pool: Pool;
  let historyStore: PostgresChargeHistoryStore;
  let history: ChargeHistoryService;
  let locations: LocationsService;
  let vehicleId: string;
  let previousMonthId: string;
  let nextMonthId: string;
  let unsettledId: string;
  let providerId: string;

  async function createVehicle(userId: string): Promise<string> {
    await pool.query("INSERT INTO users (id, email, auth_provider, location_consent) VALUES ($1, $2, $3, 'AGREED')", [
      userId, `${testId('itest-')}@example.invalid`, 'itest',
    ]);
    const account = await pool.query<{ id: string }>(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`,
      [userId, testId('sub-'), Buffer.from('itest-ciphertext')],
    );
    const vehicle = await pool.query<{ id: string }>(
      'INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id) VALUES ($1, $2, $3) RETURNING id',
      [account.rows[0].id, testId('ITEST'), Math.floor(Math.random() * 1_000_000_000)],
    );
    return vehicle.rows[0].id;
  }

  async function insertCharge(target: string, endedAt: string, id = randomUUID(), status = 'COMPLETED'): Promise<string> {
    await pool.query(
      `INSERT INTO charges (id, vehicle_id, started_at, ended_at, charge_type, status, energy_added_kwh, location)
       VALUES ($1, $2, $3::timestamptz - INTERVAL '1 hour', $3, 'AC_SLOW', $4, 9,
               ST_SetSRID(ST_MakePoint(126.978, 37.5665), 4326)::geography)`,
      [id, target, endedAt, status],
    );
    return id;
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    historyStore = new PostgresChargeHistoryStore(pool);
    history = new ChargeHistoryService(historyStore, entitlementsFor('PRO'));
    locations = new LocationsService(new PostgresSavedLocationStore(pool));
    vehicleId = await createVehicle(ownerId);
    const strangerVehicleId = await createVehicle(strangerId);
    const provider = (await historyStore.listProviders()).find((item) => item.code === 'KEPCO');
    expect(provider?.tariffs).toContainEqual(expect.objectContaining({ chargerType: 'AC_SLOW' }));
    providerId = provider!.id;

    previousMonthId = await insertCharge(vehicleId, '2026-02-28T14:59:59.999999Z');
    unsettledId = await insertCharge(vehicleId, MONTH_START);
    await insertCharge(vehicleId, SHARED_END, acId);
    await insertCharge(vehicleId, SHARED_END, dcId);
    await insertCharge(vehicleId, SHARED_END, randomUUID(), 'IN_PROGRESS');
    await insertCharge(strangerVehicleId, SHARED_END);
    nextMonthId = await insertCharge(vehicleId, NEXT_MONTH);
    await pool.query(
      `UPDATE charges SET energy_billed_kwh = 10, unit_price_krw = 200, total_cost_krw = 2000,
                          gas_savings_krw = 5000, matched_provider_id = $2 WHERE id = $1`,
      [acId, providerId],
    );
    await pool.query(
      `UPDATE charges SET charge_type = 'DC_FAST', energy_added_kwh = 19, energy_billed_kwh = 20,
                          unit_price_krw = 300, total_cost_krw = 6000, gas_savings_krw = 8000 WHERE id = $1`,
      [dcId],
    );
  });

  afterAll(async () => {
    if (pool) {
      try {
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[ownerId, strangerId]]);
      } finally {
        await pool.end();
      }
    }
  });

  it('lists only completed sessions for the vehicle and applies the KST day filter', async () => {
    const page = await history.listCharges(TEST_USER_ID, vehicleId, {});
    expect(page.items.map((charge) => charge.chargeId)).toEqual([nextMonthId, dcId, acId, unsettledId, previousMonthId]);
    expect(page.items[2]).toMatchObject({ lat: 37.5665, lng: 126.978, providerCode: 'KEPCO', totalCostKrw: 2000 });

    const filtered = await history.listCharges(TEST_USER_ID, vehicleId, { from: '2026-03-15', to: '2026-03-15' });
    expect(filtered.items.map((charge) => charge.chargeId)).toEqual([dcId, acId]);
  });

  it('continues across sessions sharing a microsecond-precision end time', async () => {
    const first = await history.listCharges(TEST_USER_ID, vehicleId, { limit: '2' });
    expect(first.items.map((charge) => charge.chargeId)).toEqual([nextMonthId, dcId]);
    expect(first.nextCursor).toEqual(expect.any(String));

    const second = await history.listCharges(TEST_USER_ID, vehicleId, { limit: '3', cursor: first.nextCursor });
    expect(second.items.map((charge) => charge.chargeId)).toEqual([acId, unsettledId, previousMonthId]);
    expect(second.nextCursor).toEqual(expect.any(String));
    await expect(history.listCharges(TEST_USER_ID, vehicleId, { cursor: second.nextCursor })).resolves.toEqual({ items: [], nextCursor: null });
  });

  it('summarizes completed sessions in the half-open KST month', async () => {
    const summary = await history.monthlySummary(TEST_USER_ID, vehicleId, '2026-03');
    expect(summary).toMatchObject({
      from: MONTH_START,
      to: NEXT_MONTH,
      sessions: 3,
      unsettledSessions: 1,
      totalEnergyKwh: 37,
      totalBilledKwh: 30,
      totalCostKrw: 8000,
      gasSavingsKrw: 13000,
      averageUnitPriceKrw: 266.67,
      acDc: { ac: { sessions: 2, energyKwh: 18, costKrw: 2000 }, dc: { sessions: 1, energyKwh: 19, costKrw: 6000 } },
    });
    expect(summary.providers).toContainEqual(expect.objectContaining({ providerCode: 'KEPCO', sessions: 1, costKrw: 2000 }));
  });

  it('requires the owner in SQL for both the tariff lookup and update', async () => {
    const correction = {
      energyBilledKwh: 10,
      unitPriceKrw: 250,
      totalCostKrw: 2500,
      gasSavingsKrw: 5100,
      matchedProviderId: providerId,
      costBreakdown: { source: 'MANUAL', needsReview: false },
    };
    await expect(historyStore.findOwnedCharge(strangerId, previousMonthId)).resolves.toBeNull();
    await expect(historyStore.saveManualTariff(strangerId, previousMonthId, correction)).resolves.toBeNull();
    await expect(historyStore.findOwnedCharge(ownerId, previousMonthId)).resolves.toMatchObject({
      chargeId: previousMonthId, costBreakdown: null, energyAddedKwh: 9,
    });
    await expect(historyStore.saveManualTariff(ownerId, previousMonthId, correction)).resolves.toMatchObject({
      chargeId: previousMonthId, totalCostKrw: 2500, providerCode: 'KEPCO', isManualOverride: true,
    });
    await expect(historyStore.findOwnedCharge(ownerId, previousMonthId)).resolves.toMatchObject({
      costBreakdown: correction.costBreakdown,
    });
  });

  it('returns active provider tariffs with their calendar dates', async () => {
    const expectedDate = await pool.query<{ effective_from: string }>(
      `SELECT to_char(MAX(effective_from), 'YYYY-MM-DD') AS effective_from
       FROM kr_charging_tariffs
       WHERE provider_id = $1 AND charger_type = 'AC_SLOW' AND membership_type = 'MEMBER'
         AND season = 'ALL' AND tou_band = 'FLAT' AND start_hour = 0 AND end_hour = 24
         AND effective_from <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Seoul')::date`,
      [providerId],
    );
    const provider = (await historyStore.listProviders()).find((item) => item.id === providerId);
    expect(provider?.tariffs).toContainEqual(expect.objectContaining({
      chargerType: 'AC_SLOW', membershipType: 'MEMBER', season: 'ALL', touBand: 'FLAT', startHour: 0, endHour: 24,
      effectiveFrom: expectedDate.rows[0].effective_from,
    }));
  });

  it('creates, lists, updates and deletes saved locations for their owner', async () => {
    const created = await locations.create(ownerId, { ...HOME, locationType: 'WORK', providerId, customPriceKrw: 230 });
    expect(created).toMatchObject({ lat: HOME.lat, lng: HOME.lng, radiusMeters: 150, providerId, customPriceKrw: 230 });
    expect(await locations.list(ownerId)).toContainEqual(created);
    expect(await locations.list(strangerId)).not.toContainEqual(created);
    await expect(locations.update(strangerId, created.id, { name: '다른 사용자' })).rejects.toMatchObject({ status: 404 });
    await expect(locations.remove(strangerId, created.id)).rejects.toMatchObject({ status: 404 });

    const patch = { name: '회사', lat: 37.5, lng: 127, radiusMeters: 200, providerId: null };
    expect(await locations.update(ownerId, created.id, patch)).toMatchObject({ ...created, ...patch });
    expect(await locations.remove(ownerId, created.id)).toEqual({ deleted: true });
    expect(await locations.list(ownerId)).not.toContainEqual(expect.objectContaining({ id: created.id }));
  });

  it('enforces one HOME per user and returns 409 if a concurrent write wins', async () => {
    const home = await locations.create(ownerId, HOME);
    const strangerHome = await locations.create(strangerId, HOME);
    const work = await locations.create(ownerId, { ...HOME, locationType: 'WORK' });
    const conflict = { status: 409, response: { error: 'home_location_exists' } };

    await expect(locations.create(ownerId, HOME)).rejects.toMatchObject(conflict);
    await expect(locations.update(ownerId, work.id, { locationType: 'HOME' })).rejects.toMatchObject(conflict);
    await expect(locations.update(ownerId, home.id, { locationType: 'HOME' })).resolves.toEqual(home);

    const staleReadStore = new PostgresSavedLocationStore(pool);
    // Simulate a precheck that ran just before another request committed the HOME row.
    vi.spyOn(staleReadStore, 'countHome').mockResolvedValue(0);
    const afterRace = new LocationsService(staleReadStore);
    await expect(afterRace.create(ownerId, HOME)).rejects.toMatchObject(conflict);
    await expect(afterRace.update(ownerId, work.id, { locationType: 'HOME' })).rejects.toMatchObject(conflict);
    expect((await locations.list(ownerId)).filter((item) => item.locationType === 'HOME')).toEqual([home]);
    expect(await locations.list(strangerId)).toEqual([strangerHome]);
  });
});
