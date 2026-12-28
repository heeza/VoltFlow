import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { InsurancePlan } from '../../src/modules/insurance/insurance';
import { PostgresInsuranceStore } from '../../src/modules/insurance/insurance.store';
import { TeslaUsageService } from '../../src/modules/tesla/usage/tesla-usage.service';
import { VEHICLE_DISPATCH_SQL } from '../../src/modules/tesla/virtual-key/vehicle-credential.lookup';
import { PostgresAccountExportStore } from '../../src/modules/users/account-export.store';
import { koreanDay } from '../../src/modules/warranty/warranty';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

describe.skipIf(!reachable)('보험료 지킴이 against Postgres', () => {
  let pool: Pool, store: PostgresInsuranceStore, vehicle: string;
  const userId = randomUUID(), today = koreanDay(new Date().toISOString());
  const plan: InsurancePlan = {
    renewsOn: koreanDay(ago(-200 * 24)), navApp: 'TMAP', insurer: 'DB', premiumKrw: 780_000, guide: true, appliedOn: null, checked: null,
  };
  const outdated = () => new TeslaUsageService(pool, { monthlyBudgetUsd: 10 }).outdatedConfigs(userId);
  const wanted = async () => (await pool.query(VEHICLE_DISPATCH_SQL, [vehicle])).rows[0].destination_wanted;

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    store = new PostgresInsuranceStore(pool);
    await pool.query("INSERT INTO users (id, email, auth_provider, location_consent) VALUES ($1, $2, 'itest', 'AGREED')", [userId, `${testId('itest-')}@example.invalid`]);
    await pool.query("INSERT INTO subscriptions (user_id, plan_code, expires_at) VALUES ($1, 'pro_monthly', now() + interval '1 day')", [userId]);
    const account = (await pool.query(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, 'na', $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`, [userId, testId('sub-'), Buffer.from('x')])).rows[0].id;
    vehicle = (await pool.query(
      `INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, telemetry_enabled, telemetry_mode, telemetry_has_location)
       VALUES ($1, $2, $3, TRUE, 'FULL', TRUE) RETURNING id`, [account, testId('ITEST'), Math.floor(Math.random() * 1e9)])).rows[0].id;
  });
  afterAll(async () => {
    if (!pool) return;
    await pool.query('DELETE FROM users WHERE id = $1', [userId]).catch(() => undefined);
    await pool.end();
  });

  it('asks the car for its destination only while a policy uses it', async () => {
    expect(await outdated()).toEqual([]);
    await store.save(vehicle, plan);
    expect([await wanted(), await outdated()]).toEqual([true, [vehicle]]);
    await pool.query('UPDATE vehicles SET telemetry_has_destination = TRUE WHERE id = $1', [vehicle]);
    expect(await outdated()).toEqual([]);
    await store.save(vehicle, { ...plan, guide: false });
    expect([await wanted(), await outdated()]).toEqual([false, [vehicle]]);
    await store.save(vehicle, plan);
    await pool.query("UPDATE users SET location_consent = 'PAUSED' WHERE id = $1", [userId]);
    expect(await wanted()).toBe(false);
    await pool.query("UPDATE users SET location_consent = 'AGREED' WHERE id = $1", [userId]);
  });

  it('keeps the policy as typed', async () => {
    expect(await store.plan(vehicle)).toEqual(plan);
    const checked = { ...plan, appliedOn: today, checked: { at: ago(3), km: 212, score: 93 } };
    await store.save(vehicle, checked);
    expect(await store.plan(vehicle)).toEqual(checked);
    await store.save(vehicle, plan);
    expect(await store.carsWithPlan()).toContain(vehicle);
    expect(await store.owner(vehicle)).toBe(userId);
  });

  it('adds up only the drives on which the phone was asked', async () => {
    for (const [from, to, km] of [[50, 49, 40], [30, 29, 25], [10, 9, 12.5], [2, null, null]]) {
      await pool.query(
        `INSERT INTO drives (vehicle_id, started_at, ended_at, distance_km, status) VALUES ($1, $2, $3, $4, $5)`,
        [vehicle, ago(from!), to && ago(to), km, to ? 'COMPLETED' : 'IN_PROGRESS']);
    }
    // Set ten minutes before the first drive, during the third, and long after the second.
    for (const at of [50.16, 25, 9.5, 2]) await pool.query('INSERT INTO insurance_guides (vehicle_id, sent_at) VALUES ($1, $2)', [vehicle, ago(at)]);
    expect(await store.guidedKm(vehicle, plan, today)).toBe(52.5);
    expect(await store.guidedKm(vehicle, { ...plan, checked: { at: ago(20), km: 100, score: 90 } }, today)).toBe(12.5);
  });

  it('records the use of the location and exports the policy', async () => {
    await store.logGuide(vehicle);
    expect((await pool.query("SELECT 1 FROM location_use_log WHERE vehicle_id = $1 AND kind = 'ALERT'", [vehicle])).rowCount).toBe(1);
    const copy = await new PostgresAccountExportStore(pool).exportAccount(userId);
    expect(copy!.insurance).toMatchObject([{ vehicleId: vehicle, renewsOn: plan.renewsOn, premiumKrw: 780_000, checkedAt: null }]);
    await store.remove(vehicle);
    expect(await store.plan(vehicle)).toBeNull();
    expect(await store.guidedKm(vehicle, plan, today)).toBe(0);
  });
});
