import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresSafetyAlertStore } from '../../src/modules/alerts/safety-alert.repository';
import {
  evaluatePhantomDrain,
  shouldRemindUnplugged,
  toPhantomDrainAlert,
  toUnpluggedReminderAlert,
} from '../../src/modules/alerts/safety-alerts';
import { buildAlertUpsert } from '../../src/modules/tesla/telemetry/telemetry-sql';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const HOME = { lat: 37.5665, lng: 126.978 };
const NOW_MS = Date.now();
const hoursAgo = (hours: number) => new Date(NOW_MS - hours * 3_600_000).toISOString();

describe.skipIf(!reachable)('Safety alerts against Postgres/PostGIS', () => {
  let pool: Pool;
  let store: PostgresSafetyAlertStore;
  const userId = randomUUID();
  let drainVehicleId: string;
  let homeVehicleId: string;
  let freshVehicleId: string;
  let fullVehicleId: string;
  let sleptVehicleId: string;

  async function insertVehicle(accountId: string, state: string): Promise<string> {
    const result = await pool.query(
      'INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, current_state) VALUES ($1, $2, $3, $4) RETURNING id',
      [accountId, testId('ITEST'), Math.floor(Math.random() * 1_000_000_000), state],
    );
    return result.rows[0].id as string;
  }

  async function insertSample(vehicleId: string, ts: string, values: Record<string, unknown>): Promise<void> {
    const point = values.lat != null ? `ST_SetSRID(ST_MakePoint(${Number(values.lng)}, ${Number(values.lat)}), 4326)::geography` : 'NULL';
    await pool.query(
      `INSERT INTO telemetry_samples (ts, vehicle_id, battery_level, charge_state, sentry_mode, location)
       VALUES ($1, $2, $3, $4, $5, ${point})`,
      [ts, vehicleId, values.soc ?? null, values.chargeState ?? null, values.sentry ?? null],
    );
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 4, application_name: 'voltflow-itest' });
    store = new PostgresSafetyAlertStore(pool);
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

    // Parked 6h ago after a finished drive. 80% before parking, 77% now. Sentry was on
    // while parking but is off now, so the strict sentry-off limit applies.
    drainVehicleId = await insertVehicle(accountId, 'ASLEEP');
    await pool.query(
      `INSERT INTO drives (vehicle_id, started_at, ended_at, status) VALUES ($1, $2, $3, 'COMPLETED')`,
      [drainVehicleId, hoursAgo(7), hoursAgo(6)],
    );
    await insertSample(drainVehicleId, hoursAgo(6.5), { soc: 80, sentry: true });
    await insertSample(drainVehicleId, hoursAgo(5), { sentry: false });
    await insertSample(drainVehicleId, hoursAgo(2), { soc: 79 });
    await insertSample(drainVehicleId, hoursAgo(0.1), { soc: 77 });

    // Parked only 2h: too early to judge.
    freshVehicleId = await insertVehicle(accountId, 'ASLEEP');
    await pool.query(
      `INSERT INTO drives (vehicle_id, started_at, ended_at, status) VALUES ($1, $2, $3, 'COMPLETED')`,
      [freshVehicleId, hoursAgo(3), hoursAgo(2)],
    );
    await insertSample(freshVehicleId, hoursAgo(2.5), { soc: 80 });
    await insertSample(freshVehicleId, hoursAgo(0.1), { soc: 70 });

    // Parked 48h ago and asleep since: 80% before parking, 78% on wake. Normal, not drain.
    sleptVehicleId = await insertVehicle(accountId, 'ASLEEP');
    await pool.query(
      `INSERT INTO drives (vehicle_id, started_at, ended_at, status) VALUES ($1, $2, $3, 'COMPLETED')`,
      [sleptVehicleId, hoursAgo(49), hoursAgo(48)],
    );
    await insertSample(sleptVehicleId, hoursAgo(48.5), { soc: 80, sentry: false });
    await insertSample(sleptVehicleId, hoursAgo(0.1), { soc: 78 });

    // Parked at HOME; each signal arrived on a different partial record.
    homeVehicleId = await insertVehicle(accountId, 'ONLINE_IDLE');
    await pool.query(
      `INSERT INTO user_saved_locations (user_id, name, location_type, location, radius_meters)
       VALUES ($1, '우리집', 'HOME', ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, 150)`,
      [userId, HOME.lng, HOME.lat],
    );
    await insertSample(homeVehicleId, hoursAgo(3), { lat: HOME.lat + 0.0005, lng: HOME.lng });
    await insertSample(homeVehicleId, hoursAgo(2), { soc: 42 });
    await insertSample(homeVehicleId, hoursAgo(1), { chargeState: 'Disconnected' });

    // Also at HOME and unplugged, but 80% charged: no reminder.
    fullVehicleId = await insertVehicle(accountId, 'ASLEEP');
    await insertSample(fullVehicleId, hoursAgo(1), {
      lat: HOME.lat,
      lng: HOME.lng,
      soc: 80,
      chargeState: 'Disconnected',
    });
  });

  afterAll(async () => {
    // ON DELETE CASCADE removes this user's accounts, vehicles, samples, drives, locations and alerts.
    if (pool) {
      await pool.query('DELETE FROM users WHERE id = $1', [userId]).catch(() => undefined);
      await pool.end();
    }
  });

  it('builds the trailing 4h window with the latest sentry state and flags the drain', async () => {
    const windows = await store.loadParkedWindows(10_000);
    const window = windows.find((candidate) => candidate.vehicleId === drainVehicleId);

    expect(window).toMatchObject({ base: { soc: 80 }, latest: { soc: 77 }, sentryMode: false });
    expect(evaluatePhantomDrain(window!)).toMatchObject({ dropPct: 3 });
    const slept = windows.find((candidate) => candidate.vehicleId === sleptVehicleId);
    expect(slept).toMatchObject({ base: { soc: 80 }, latest: { soc: 78 } });
    expect(evaluatePhantomDrain(slept!)).toBeNull();
    const ids = windows.map((candidate) => candidate.vehicleId);
    expect(ids).not.toContain(freshVehicleId);
    expect(ids).not.toContain(homeVehicleId);
  });

  it('matches the HOME radius with last non-null values from partial samples', async () => {
    const snapshots = await store.loadHomeUnpluggedSnapshots(new Date(NOW_MS).toISOString(), 10_000);
    const snapshot = snapshots.find((candidate) => candidate.vehicleId === homeVehicleId);

    expect(snapshot).toEqual({ vehicleId: homeVehicleId, homeName: '우리집', soc: 42, chargeState: 'Disconnected' });
    expect(shouldRemindUnplugged(snapshot!)).toBe(true);
    const ids = snapshots.map((candidate) => candidate.vehicleId);
    expect(ids).not.toContain(fullVehicleId);
    expect(ids).not.toContain(drainVehicleId);
  });

  it('keeps one alert row per dedupe key across repeated sweeps', async () => {
    const window = (await store.loadParkedWindows(10_000)).find((candidate) => candidate.vehicleId === drainVehicleId)!;
    const finding = evaluatePhantomDrain(window)!;
    const nowIso = new Date(NOW_MS).toISOString();
    const snapshot = { vehicleId: homeVehicleId, homeName: '우리집', soc: 42, chargeState: 'Disconnected' };

    for (let i = 0; i < 2; i += 1) {
      await store.saveAlert(drainVehicleId, toPhantomDrainAlert(window, finding, nowIso));
      await store.saveAlert(homeVehicleId, toUnpluggedReminderAlert(snapshot, nowIso));
    }
    // An identical repeat is a no-op write.
    const repeat = buildAlertUpsert(homeVehicleId, toUnpluggedReminderAlert(snapshot, nowIso));
    expect((await pool.query(repeat.text, repeat.values)).rowCount).toBe(0);

    const rows = await pool.query(
      `SELECT vehicle_id, alert_type FROM alert_events WHERE vehicle_id = ANY($1) ORDER BY alert_type`,
      [[drainVehicleId, homeVehicleId]],
    );
    expect(rows.rows).toEqual([
      { vehicle_id: drainVehicleId, alert_type: 'PHANTOM_DRAIN' },
      { vehicle_id: homeVehicleId, alert_type: 'UNPLUGGED_REMINDER' },
    ]);
  });
});
