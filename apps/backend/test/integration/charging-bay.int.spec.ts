import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresSafetyAlertStore } from '../../src/modules/alerts/safety-alert.repository';
import { buildSessionStatement } from '../../src/modules/tesla/telemetry/telemetry-sql';
import type { ChargeSession } from '../../src/modules/tesla/telemetry/telemetry.types';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const HOME = { lat: 37.5665, lng: 126.978 };
const NOW_MS = Date.now();
const now = new Date(NOW_MS).toISOString();
const ago = (hours: number) => new Date(NOW_MS - hours * 3_600_000).toISOString();

describe.skipIf(!reachable)('Charging bay stays against Postgres/PostGIS', () => {
  let pool: Pool;
  let store: PostgresSafetyAlertStore;
  let accountId: string;
  const userId = randomUUID();

  async function car(): Promise<string> {
    return (await pool.query(
      "INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, current_state) VALUES ($1, $2, $3, 'ASLEEP') RETURNING id",
      [accountId, testId('ITEST'), Math.floor(Math.random() * 1_000_000_000)],
    )).rows[0].id;
  }
  const drive = (vehicle: string, from: number, to: number | null) => pool.query(
    'INSERT INTO drives (vehicle_id, started_at, ended_at, status) VALUES ($1, $2, $3, $4)',
    [vehicle, ago(from), to == null ? null : ago(to), to == null ? 'IN_PROGRESS' : 'COMPLETED']);
  const charge = (vehicle: string, from: number, to: number | null, type = 'AC_SLOW', at: typeof HOME | null = null) => pool.query(
    `INSERT INTO charges (vehicle_id, started_at, ended_at, status, charge_type, location)
     VALUES ($1, $2, $3, $4, $5, CASE WHEN $6::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($7::float8, $6::float8), 4326)::geography END)`,
    [vehicle, ago(from), to == null ? null : ago(to), to == null ? 'IN_PROGRESS' : 'COMPLETED', type, at?.lat ?? null, at?.lng ?? null]);
  const consent = (value: string) => pool.query('UPDATE users SET location_consent = $2 WHERE id = $1', [userId, value]);

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    store = new PostgresSafetyAlertStore(pool);
    await pool.query("INSERT INTO users (id, email, auth_provider, location_consent) VALUES ($1, $2, 'itest', 'AGREED')", [
      userId, `${testId('itest-')}@example.invalid`]);
    accountId = (await pool.query(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, 'na', $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`,
      [userId, testId('sub-'), Buffer.from('itest-ciphertext')],
    )).rows[0].id;
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query('DELETE FROM users WHERE id = $1', [userId]).catch(() => undefined);
    await pool.end();
  });

  it('lasts from parking until the next drive, also after the charge has finished or resumed', async () => {
    const id = await car();
    expect(await store.loadBayStay(id, now)).toBeNull();
    await drive(id, 6, 5);
    await charge(id, 4, 2);
    await charge(id, 1, null);
    expect(await store.loadBayStay(id, now)).toMatchObject({ kind: 'SLOW', since: ago(5), chargeStartedAt: ago(4), limitAt: ago(-9), limitApplies: true });
    expect((await store.loadBayStays(now, 10_000)).map((stay) => stay.vehicleId)).toContain(id);
    await drive(id, 0.5, null);
    expect(await store.loadBayStay(id, now)).toBeNull();
    expect((await store.loadBayStays(now, 10_000)).map((stay) => stay.vehicleId)).not.toContain(id);
  });

  it('is forgotten after 40 hours', async () => {
    const id = await car();
    await charge(id, 41, 30);
    await charge(id, 1, null);
    expect(await store.loadBayStay(id, now)).toBeNull();
  });

  it('follows the owner\'s word for a saved place, and only with consent', async () => {
    const id = await car();
    await charge(id, 2, null, 'AC_SLOW', HOME);
    await pool.query(
      `INSERT INTO user_saved_locations (user_id, name, location_type, location, charging_limit_applies)
       VALUES ($1, '우리집', 'HOME', ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, FALSE)`, [userId, HOME.lng, HOME.lat]);
    const logged = async () => (await pool.query(
      "SELECT 1 FROM location_use_log WHERE vehicle_id = $1 AND kind = 'ALERT'", [id])).rowCount;

    await consent('PAUSED');
    expect(await store.loadBayStay(id, now)).toMatchObject({ placeName: null, limitApplies: true });
    await store.loadBayStays(now, 10_000);
    expect(await logged()).toBe(0);
    await consent('AGREED');
    expect(await store.loadBayStay(id, now)).toMatchObject({ placeName: '우리집', limitApplies: false });
    await store.loadBayStays(now, 10_000);
    expect(await logged()).toBe(1);
  });

  it('learns during the charge that the charger is a fast one', async () => {
    const id = await car();
    const session: ChargeSession = { id: randomUUID(), startedAt: ago(0.2), startSoc: 40, maxPowerKw: null, energyAddedKwh: null,
      lat: null, lng: null, chargeType: 'AC_SLOW', lastSoc: 40 };
    for (const effect of [
      { type: 'start_charge' as const, charge: session },
      { type: 'update_charge' as const, charge: { ...session, chargeType: 'DC_FAST' as const, ...HOME } },
    ]) {
      const statement = buildSessionStatement(id, effect)!;
      await pool.query(statement.text, statement.values);
    }
    expect(await store.loadBayStay(id, now)).toMatchObject({ kind: 'FAST', placeName: '우리집', limitAt: ago(-0.8) });
  });
});
