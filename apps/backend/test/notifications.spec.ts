import { randomUUID } from 'node:crypto';
import { entitlementsFor } from './entitlement.fixture';
import { describe, expect, it, vi } from 'vitest';
import { NotificationsController } from '../src/modules/notifications/notifications.controller';
import { InMemoryNotificationStore } from '../src/modules/notifications/notification.store';
import { PushDispatchWorker, mayPush } from '../src/modules/notifications/push-dispatch.worker';

it("refuses another account's token and keeps it with its owner", async () => {
  const api = new NotificationsController(new InMemoryNotificationStore(), entitlementsFor('FREE'));
  const user = randomUUID(), other = randomUUID();
  const input = { platform: 'ios', pushToken: 'test-token' };
  const first = await api.register(user, input);
  expect(first).not.toHaveProperty('pushToken');
  await expect(api.register(other, input)).rejects.toMatchObject({ status: 409, response: { error: 'push_token_in_use' } });
  await expect(api.remove(other, first.id)).rejects.toMatchObject({ status: 404 });
  expect(await api.register(user, input)).toEqual(first);
  await api.remove(user, first.id);
  await expect(api.register(other, input)).resolves.toHaveProperty('id');
});

it('drops the oldest registration past ten devices', async () => {
  const db = new InMemoryNotificationStore();
  const user = randomUUID();
  for (let i = 0; i < 10; i++) await db.register(user, { platform: 'ios', pushToken: `t${i}` });
  await db.register(user, { platform: 'ios', pushToken: 't0' }); // renewed, so t1 is now the oldest
  await db.register(user, { platform: 'ios', pushToken: 't10' });
  expect((await db.devices(user)).map(d => d.pushToken)).toEqual(['t2','t3','t4','t5','t6','t7','t8','t9','t0','t10']);
});

it('validates user ids, device fields, per-type switches and KST hours', () => {
  const api = new NotificationsController(new InMemoryNotificationStore(), entitlementsFor('FREE'));
  const user = randomUUID();
  expect(() => api.get('non-uuid')).toThrow();
  for (const body of [null, { platform: 'web', pushToken: 'token' }, { platform: 'ios', pushToken: '\n' }]) {
    expect(() => api.register(user, body)).toThrow();
  }
  for (const body of [{ types: { PHANTOM_DRAIN: 0 } }, { types: {}, quietHours: { start: '24:00', end: '06:00' } }]) {
    expect(() => api.put(user, body)).toThrow();
  }
});

it('suppresses ordinary pushes across midnight KST and respects an explicit opt-out even for critical alerts', () => {
  const prefs = { types: { PHANTOM_DRAIN: false }, quietHours: { start: '22:00', end: '07:00' } };
  const at = (utc: string) => new Date('2026-10-01T' + utc + ':00Z');
  expect(mayPush(prefs, 'MOVE', 'WARNING', at('13:00'))).toBe(false);
  expect(mayPush(prefs, 'MOVE', 'WARNING', at('21:59'))).toBe(false);
  expect(mayPush(prefs, 'MOVE', 'WARNING', at('22:00'))).toBe(true);
  expect(mayPush(prefs, 'MOVE', 'CRITICAL', at('13:00'))).toBe(true);
  expect(mayPush(prefs, 'PHANTOM_DRAIN', 'CRITICAL', at('13:00'))).toBe(false);
});

it('dispatches a claimed alert once, clears invalid registrations and isolates failed devices', async () => {
  const db = new InMemoryNotificationStore();
  const user = randomUUID();
  for (const token of ['stale','broken','ok']) await db.register(user, { platform: 'ios', pushToken: token });
  const event = { id: randomUUID(), userId: user, vehicleId: randomUUID(), type: 'SERVICE_MODE_MOVE', severity: 'CRITICAL', title: '제목', body: '안내', metadata: null };
  db.pending.push(event);
  const send = vi.fn(async (token: string) => {
    if (token === 'broken') throw new Error('failure');
    return token === 'stale' ? 'invalid' as const : 'sent' as const;
  });
  const worker = new PushDispatchWorker(db, { ios: { send }, android: { send } }, entitlementsFor('FREE'));
  vi.stubEnv('PUSH_ENABLED', 'true');
  try {
    await Promise.all([worker.tick(), worker.tick()]);
    await worker.tick();
  } finally { vi.unstubAllEnvs(); }
  expect(send).toHaveBeenCalledTimes(3);
  expect(db.outcomes.get(event.id)).toBe('partial');
  expect((await db.devices(user)).map(d => d.pushToken)).toEqual(['broken','ok']);
});

it('writes to each phone in its own language, and in Korean to app versions that name none', async () => {
  const db = new InMemoryNotificationStore();
  const api = new NotificationsController(db, entitlementsFor('PRO'));
  const user = randomUUID();
  expect(() => api.register(user, { platform: 'ios', pushToken: 'x', language: 'sv' })).toThrow();
  await api.register(user, { platform: 'android', pushToken: 'old' });
  await api.register(user, { platform: 'ios', pushToken: 'german', language: 'de' });
  db.pending.push({ id: randomUUID(), userId: user, vehicleId: randomUUID(), type: 'SERVICE_MODE_MOVE', severity: 'CRITICAL',
    title: '정비를 맡긴 차가 움직였습니다', body: '안내', metadata: null });
  const send = vi.fn(async (_token: string, _message: { title: string }) => 'sent' as const);
  vi.stubEnv('PUSH_ENABLED', 'true');
  try { await new PushDispatchWorker(db, { ios: { send }, android: { send } }, entitlementsFor('PRO')).tick(); } finally { vi.unstubAllEnvs(); }
  expect(send.mock.calls.map(([token, message]) => [token, message.title])).toEqual([
    ['old', '정비를 맡긴 차가 움직였습니다'], ['german', 'Dein Auto in der Werkstatt wurde bewegt']]);
});

it('leaves the queue alone while push is disabled, then honors preferences and absent devices', async () => {
  const db = new InMemoryNotificationStore();
  const userId = randomUUID(), other = randomUUID();
  const event = { id: randomUUID(), userId, vehicleId: randomUUID(), type: 'PHANTOM_DRAIN',
    severity: 'WARNING', title: '제목', body: '내용', metadata: null };
  const empty = { ...event, id: randomUUID(), userId: other };
  db.pending.push(event, empty);
  await db.register(userId, { platform: 'android', pushToken: 'registered' });
  await db.put(userId, { types: { PHANTOM_DRAIN: false }, quietHours: null });
  const send = vi.fn();
  const worker = new PushDispatchWorker(db, { android: { send }, ios: { send } }, entitlementsFor('FREE'));
  try {
    vi.stubEnv('PUSH_ENABLED', 'false');
    await worker.tick();
    expect(db.pending).toHaveLength(2);
    vi.stubEnv('PUSH_ENABLED', 'true');
    await worker.tick();
    expect([...db.outcomes.values()]).toEqual(['suppressed', 'no_devices']);
    expect(send).not.toHaveBeenCalled();
  } finally { vi.unstubAllEnvs(); }
});

describe('Free plan safety alert limit (one type)', () => {
  async function run(plan: 'FREE' | 'PRO', types: Record<string, boolean>) {
    const db = new InMemoryNotificationStore();
    const userId = randomUUID();
    await db.register(userId, { platform: 'ios', pushToken: 'device' });
    await db.put(userId, { types, quietHours: null });
    const alert = (type: string) => ({ id: type, userId, vehicleId: randomUUID(), type, severity: 'WARNING', title: 't', body: 'b' });
    db.pending.push(alert('PHANTOM_DRAIN'), alert('UNPLUGGED_REMINDER'), alert('SERVICE_MODE_MOVE'));
    const send = vi.fn(async () => 'sent' as const);
    vi.stubEnv('PUSH_ENABLED', 'true');
    try { await new PushDispatchWorker(db, { ios: { send }, android: { send } }, entitlementsFor(plan)).tick(); }
    finally { vi.unstubAllEnvs(); }
    return Object.fromEntries(db.outcomes);
  }

  it('pushes only PHANTOM_DRAIN to a Free user by default', async () => {
    expect(await run('FREE', {})).toEqual({ PHANTOM_DRAIN: 'sent', UNPLUGGED_REMINDER: 'suppressed', SERVICE_MODE_MOVE: 'sent' });
  });

  it('switches a Free user to UNPLUGGED_REMINDER when PHANTOM_DRAIN is turned off', async () => {
    expect(await run('FREE', { PHANTOM_DRAIN: false, UNPLUGGED_REMINDER: true }))
      .toEqual({ PHANTOM_DRAIN: 'suppressed', UNPLUGGED_REMINDER: 'sent', SERVICE_MODE_MOVE: 'sent' });
  });

  it('keeps a downgraded user with both switches on at one type, and leaves Pro unaffected', async () => {
    expect(await run('FREE', { PHANTOM_DRAIN: true, UNPLUGGED_REMINDER: true }))
      .toMatchObject({ PHANTOM_DRAIN: 'sent', UNPLUGGED_REMINDER: 'suppressed' });
    expect(await run('PRO', {})).toEqual({ PHANTOM_DRAIN: 'sent', UNPLUGGED_REMINDER: 'sent', SERVICE_MODE_MOVE: 'sent' });
  });

  it('answers 402 when a Free user enables both safety types and saves the same body for Pro', async () => {
    const body = { types: { PHANTOM_DRAIN: true, UNPLUGGED_REMINDER: true } };
    const user = randomUUID();
    await expect(new NotificationsController(new InMemoryNotificationStore(), entitlementsFor('FREE')).put(user, body))
      .rejects.toMatchObject({ status: 402, response: { error: 'plan_limit', feature: 'safetyAlertTypes', limit: 1 } });
    await expect(new NotificationsController(new InMemoryNotificationStore(), entitlementsFor('FREE'))
      .put(user, { types: { PHANTOM_DRAIN: false, UNPLUGGED_REMINDER: true } })).resolves.toBeTruthy();
    await expect(new NotificationsController(new InMemoryNotificationStore(), entitlementsFor('PRO')).put(user, body))
      .resolves.toEqual({ types: body.types, quietHours: null });
  });
});
