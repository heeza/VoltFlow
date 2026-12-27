import { entitlementsFor } from '../entitlement.fixture';
import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AlertInboxController } from '../../src/modules/alerts/alert-inbox.controller';
import { PostgresAlertInbox } from '../../src/modules/alerts/alert-inbox.store';
import { PostgresSafetyAlertStore } from '../../src/modules/alerts/safety-alert.repository';
import { SafetyAlertService } from '../../src/modules/alerts/safety-alert.service';
import { PostgresNotificationStore } from '../../src/modules/notifications/postgres-notification.store';
import { grantPro, probePostgres, requireOrSkip, testId } from './helpers';

const url = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(url);
requireOrSkip('Postgres', reachable);

const integration = it.skipIf(!reachable);
const pool = new Pool({ connectionString: url });
const user = randomUUID(), other = randomUUID();
const vehicle = randomUUID(), second = randomUUID(), foreign = randomUUID();
const queueVehicle = randomUUID(), serviceVehicle = randomUUID();
const inbox = new AlertInboxController(new PostgresAlertInbox(pool), entitlementsFor('PRO'));
const notifications = new PostgresNotificationStore(pool);

async function makeUser(id: string, cars: string[]) {
  await pool.query("INSERT INTO users (id,email,auth_provider,location_consent) VALUES ($1,$2,'itest','AGREED')", [id, testId('itest') + '@example.invalid']);
  const account = await pool.query(`INSERT INTO tesla_accounts
    (user_id,tesla_user_sub,access_token_enc,refresh_token_enc,token_expires_at) VALUES ($1,$2,$3,$3,now()) RETURNING id`,
    [id, testId('sub'), Buffer.from('itest')]);
  for (const car of cars) {
    await pool.query('INSERT INTO vehicles (id,tesla_account_id,vin,tesla_vehicle_id) VALUES ($1,$2,$3,$4)',
      [car, account.rows[0].id, testId('TEST'), 1]);
  }
}
async function insertAlert(car: string, name: string, ts: string, type = 'VEHICLE_ALERT_CODE') {
  const { rows } = await pool.query(`INSERT INTO alert_events (vehicle_id,alert_type,severity,title,body,metadata,created_at)
    VALUES ($1,$2,'INFO','original title','original body',$3,$4) RETURNING id`, [car, type, { alert_name: name }, ts]);
  return rows[0].id as string;
}
beforeAll(async () => {
  if (!reachable) return;
  await makeUser(user, [vehicle, second, queueVehicle, serviceVehicle]);
  await makeUser(other, [foreign]);
});
afterAll(async () => {
  if (!reachable) return;
  try { await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[user, other]]); }
  finally { await pool.end(); }
});

integration('pages timestamp ties at microsecond precision and scopes dictionary, reads and counts', async () => {
  const ts = '2026-01-01T00:00:00.123456Z';
  const known = await insertAlert(vehicle, 'BMS_a066', ts);
  const unknown = await insertAlert(vehicle, 'UNKNOWN', ts);
  const older = await insertAlert(vehicle, 'BMS_a066', '2026-01-01T00:00:00.123455Z', 'PHANTOM_DRAIN');
  await insertAlert(second, 'OTHER', ts);
  const someoneElse = await insertAlert(foreign, 'OTHER', ts);
  expect(await inbox.count(user)).toEqual({ count: 4 });
  const first = await inbox.list(user, vehicle, { limit: '1', unread: 'true' });
  const next = await inbox.list(user, vehicle, { cursor: first.nextCursor, limit: '2' });
  const items = [...first.items, ...next.items];
  expect(items.map(i => i.id)).toEqual([...([known, unknown].sort().reverse()), older]);
  expect(next.nextCursor).toBeNull();
  expect(items.find(i => i.id === known)).toMatchObject({ severity: 'WARNING', guide: expect.any(String), title: expect.stringContaining('충전') });
  expect(items.find(i => i.id === unknown)).toMatchObject({ severity: 'INFO', guide: null });
  expect(items[2]).toMatchObject({ title: 'original title', guide: null });
  expect(await inbox.read(vehicle, { ids: [known, someoneElse] })).toEqual({ updated: 1 });
  expect((await inbox.list(user, vehicle, { type: 'VEHICLE_ALERT_CODE', unread: 'false' })).items.map(i => i.id)).toEqual([known]);
  expect(await inbox.read(vehicle, { all: true })).toEqual({ updated: 2 });
  expect(await inbox.count(user)).toEqual({ count: 1 });
  expect(await inbox.count(other)).toEqual({ count: 1 });
});

integration('persists owner preferences, upserts a token and protects renewed registrations from stale cleanup', async () => {
  const device = { platform: 'android' as const, pushToken: randomUUID() };
  const { id } = await notifications.register(user, device);
  const [stale] = await notifications.devices(user);
  expect(await notifications.register(user, device)).toEqual({ id });
  expect(await notifications.remove(user, id, stale.registration)).toBe(false);
  const prefs = { types: { VEHICLE_ALERT_CODE: false }, quietHours: { start: '23:00', end: '06:00' } };
  await notifications.put(user, prefs);
  expect(await notifications.preferences(user)).toEqual(prefs);
  expect(await notifications.preferences(other)).toEqual({ types: {}, quietHours: null });
  expect(await notifications.remove(user, id)).toBe(true);
});

integration("does not let another account take over a signed-in owner's push token", async () => {
  const device = { platform: 'android' as const, pushToken: randomUUID() };
  const { id } = await notifications.register(user, device);
  const family = randomUUID();
  await pool.query('INSERT INTO user_refresh_families (id,user_id) VALUES ($1,$2)', [family, user]);
  await pool.query("INSERT INTO user_refresh_tokens (token_hash,family_id,expires_at) VALUES ($1,$2,now() + interval '1 day')",
    [testId('hash'), family]);

  await expect(notifications.register(other, device)).rejects.toMatchObject({ status: 409, response: { error: 'push_token_in_use' } });
  // The owner's alerts still reach the owner's device and nothing goes to the other account.
  expect((await notifications.devices(user)).map(d => d.id)).toEqual([id]);
  expect(await notifications.devices(other)).toEqual([]);

  // Signed out everywhere: the phone may have a new user, so the old owner's alerts must stop there.
  await pool.query('UPDATE user_refresh_families SET revoked_at = now() WHERE id = $1', [family]);
  await notifications.register(other, device);
  expect(await notifications.devices(user)).toEqual([]);
  expect((await notifications.devices(other)).map(d => d.pushToken)).toEqual([device.pushToken]);
  await pool.query('DELETE FROM user_devices WHERE user_id = $1', [other]);
});

integration('keeps the language of a phone and changes it when the app registers again', async () => {
  const device = { platform: 'ios' as const, pushToken: randomUUID() };
  await notifications.register(user, { ...device, language: 'de' });
  expect((await notifications.devices(user)).map(d => d.language)).toEqual(['de']);
  await notifications.register(user, { ...device, language: 'zh-Hant' });
  expect((await notifications.devices(user)).map(d => d.language)).toEqual(['zh-Hant']);
  await notifications.register(user, device);
  expect((await notifications.devices(user)).map(d => d.language)).toEqual([null]);
  await pool.query('DELETE FROM user_devices WHERE user_id = $1', [user]);
});

integration('keeps the ten newest devices per user, also under concurrent registration', async () => {
  const add = (pushToken: string) => notifications.register(other, { platform: 'ios', pushToken });
  const tokens = Array.from({ length: 11 }, () => randomUUID());
  for (const token of tokens) await add(token);
  expect((await notifications.devices(other)).map(d => d.pushToken).sort()).toEqual(tokens.slice(1).sort());
  await Promise.all(Array.from({ length: 8 }, () => add(randomUUID())));
  expect(await notifications.devices(other)).toHaveLength(10);
});

integration('returns 404 for devices and preferences requested with a deleted user identity', async () => {
  const deleted = randomUUID();
  await expect(notifications.register(deleted, { platform: 'ios', pushToken: randomUUID() }))
    .rejects.toMatchObject({ status: 404 });
  await expect(notifications.preferences(deleted)).rejects.toMatchObject({ status: 404 });
  await expect(notifications.put(deleted, { types: {}, quietHours: null })).rejects.toMatchObject({ status: 404 });
});

async function scopedView(client: PoolClient, car: string, relation: 'vehicles' | 'alert_events') {
  await client.query("SELECT set_config('voltflow.fixture_vehicle',$1,false)", [car]);
  // Session-local updatable views isolate the real shared tables while preserving their row locks.
  if (relation === 'vehicles') {
    await client.query("CREATE TEMP VIEW vehicles AS SELECT * FROM public.vehicles WHERE id = current_setting('voltflow.fixture_vehicle')::uuid");
  } else {
    await client.query("CREATE TEMP VIEW alert_events AS SELECT * FROM public.alert_events WHERE vehicle_id = current_setting('voltflow.fixture_vehicle')::uuid");
  }
}

integration('skips a locked claim, never reclaims a delivered or abandoned event and never pushes stale history', async () => {
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  await insertAlert(queueVehicle, 'BMS_a035', ago(7 * 60)); // older than the push window: inbox only
  const first = await insertAlert(queueVehicle, 'BMS_a035', ago(2));
  const secondId = await insertAlert(queueVehicle, 'unknown', ago(1));
  const a = await pool.connect(), b = await pool.connect();
  try {
    await scopedView(a, queueVehicle, 'alert_events');
    await scopedView(b, queueVehicle, 'alert_events');
    const storeA = new PostgresNotificationStore(a), storeB = new PostgresNotificationStore(b);
    await a.query('BEGIN');
    expect(await storeA.claim()).toMatchObject({ id: first, userId: user, severity: 'CRITICAL' });
    expect(await storeB.claim()).toMatchObject({ id: secondId });
    await a.query('COMMIT');
    await storeA.finish(first, 'sent');
    expect(await storeB.claim()).toBeUndefined();
    const rows = await a.query('SELECT push_status,pushed_at FROM alert_events ORDER BY created_at');
    expect(rows.rows).toEqual([
      { push_status: 'pending', pushed_at: null },
      { push_status: 'sent', pushed_at: expect.any(Date) },
      { push_status: 'claimed', pushed_at: null },
    ]);
  } finally { a.release(true); b.release(true); }
});

integration('measures only recent positions inside each service-mode episode, including a round trip', async () => {
  const client = await pool.connect();
  const sweep = new SafetyAlertService(new PostgresSafetyAlertStore(client));
  const ts = (min: number) => new Date(Date.UTC(2026, 11, 8, 1, min)).toISOString();
  const sample = (minute: number, mode: boolean | null, lon: number) => client.query(`
    INSERT INTO telemetry_samples (vehicle_id,ts,service_mode,location)
    VALUES ($1,$2,$3,ST_SetSRID(ST_MakePoint($4,37),4326)::geography)`, [serviceVehicle, ts(minute), mode, lon]);
  const alerts = () => client.query("SELECT severity FROM alert_events WHERE vehicle_id = $1 AND alert_type = 'SERVICE_MODE_MOVE'", [serviceVehicle]);
  try {
    await scopedView(client, serviceVehicle, 'vehicles');
    await sample(-40, true, 126);
    await sample(-10, false, 126);
    await sample(-8, true, 127);
    await sample(-3, null, 127.0001);
    await sample(0, true, 127);
    await sweep.sweep(ts(0));
    expect((await alerts()).rows).toHaveLength(0);
    await sample(2, null, 127.009);
    await sample(3, true, 127);
    await sweep.sweep(ts(3));
    await sample(-9, true, 127); // Earlier entry sample arrives after the first alert.
    await sweep.sweep(ts(4));
    expect((await alerts()).rows).toHaveLength(0); // service-mode detection is a paid feature
    await grantPro(pool, user);
    await sweep.sweep(ts(4));
    expect((await alerts()).rows).toEqual([{ severity: 'CRITICAL' }]);
    await sample(5, false, 127);
    await sample(6, true, 127);
    await sample(7, true, 127.009);
    await sweep.sweep(ts(38));
    expect((await alerts()).rows).toHaveLength(1);
    await sweep.sweep(ts(7));
    expect((await alerts()).rows).toHaveLength(2);
  } finally { client.release(true); }
});

integration('shows the codes a car sends in plain words, in the inbox and on the lock screen', async () => {
  const car = randomUUID();
  const owner = randomUUID();
  await makeUser(owner, [car]);
  try {
    const now = Date.now();
    // Names as a real Model Y sent them, then codes without an entry of their own.
    const names = ['UI_a002_DoorOpen', 'APP_w073_issueEscalatedLDW', 'DI_a189_garageShiftWithPedal', 'DI_a172_accelPressedInNP',
      'BMS_a999_neverSeen', 'XYZ_a001_neverSeen'];
    for (const [i, name] of names.entries()) await insertAlert(car, name, new Date(now - i * 1000).toISOString());
    await pool.query(`UPDATE alert_events SET metadata = metadata || '{"ended_at":"2026-12-26T00:00:00Z"}'
      WHERE vehicle_id = $1 AND metadata->>'alert_name' = 'UI_a002_DoorOpen'`, [car]);
    const { items } = await inbox.list(owner, car, {});
    expect(items.map(i => i.title)).toEqual(['문이 열린 채 기어가 들어갔습니다', '차선을 벗어나려 해서 차가 경고했습니다',
      '가속 페달을 밟은 채 기어를 바꾸려 했습니다', 'P나 N에서 가속 페달을 밟았습니다', '배터리 관련 알림', '차에서 보낸 알림']);
    expect(items[0]).toMatchObject({ severity: 'INFO', body: '지금은 해제된 알림입니다.', guide: expect.stringContaining('문이 모두 닫혔는지') });
    expect(items[1].body).toBe('차에 떠 있는 알림입니다.');
    expect(items[4]).toMatchObject({ guide: null, body: expect.stringMatching(/BMS_a999$/) });
    expect(items[5]).toMatchObject({ guide: null, body: expect.stringMatching(/XYZ_a001$/) });

    const client = await pool.connect();
    try {
      await scopedView(client, car, 'alert_events');
      const store = new PostgresNotificationStore(client);
      expect(await store.claim()).toMatchObject({ title: '차에서 보낸 알림', body: expect.stringMatching(/XYZ_a001$/) });
      expect(await store.claim()).toMatchObject({ title: '배터리 관련 알림' });
      expect(await store.claim()).toMatchObject({ title: 'P나 N에서 가속 페달을 밟았습니다', body: expect.stringContaining('브레이크를 밟고') });
    } finally { client.release(true); }
  } finally { await pool.query('DELETE FROM users WHERE id = $1', [owner]); }
});

integration('keeps codes and English words out of the words themselves', async () => {
  const { rows } = await pool.query('SELECT alert_name, title_ko, guide_ko FROM vehicle_alert_dictionary');
  expect(rows.length).toBeGreaterThan(200);
  for (const row of rows) {
    expect(row.title_ko + row.guide_ko, row.alert_name).not.toMatch(/_|[A-Za-z]{4,}/);
    // Only a whole part of the car may lack a guide.
    expect(row.guide_ko === '', row.alert_name).toBe(!row.alert_name.includes('_'));
  }
});
