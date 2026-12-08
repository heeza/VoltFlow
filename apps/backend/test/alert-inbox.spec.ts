import { entitlementsFor, TEST_USER_ID } from './entitlement.fixture';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { AlertInboxController } from '../src/modules/alerts/alert-inbox.controller';
import { InMemoryAlertInbox } from '../src/modules/alerts/alert-inbox.store';

it('validates cursors, filters, ids and exclusive read selectors before querying', async () => {
  const inbox = new AlertInboxController(new InMemoryAlertInbox(), entitlementsFor('PRO'));
  const vehicle = randomUUID();
  for (const query of [{ cursor: 'garbage' }, { unread: 'maybe' }, { limit: '101' }, { limit: '0' }, { type: [] }]) {
    await expect(inbox.list(TEST_USER_ID, vehicle, query)).rejects.toMatchObject({ status: 400 });
  }
  for (const body of [{}, { all: false }, { ids: ['invalid'] }, { all: true, ids: [] }, null]) {
    expect(() => inbox.read(vehicle, body)).toThrow();
  }
  expect(() => inbox.count('not-a-uuid')).toThrow();
});

it('omits the fault-code guide for Free and keeps it for Pro', async () => {
  const store = new InMemoryAlertInbox();
  const vehicleId = randomUUID();
  store.items.push({
    id: randomUUID(), vehicleId, type: 'VEHICLE_ALERT_CODE', severity: 'WARNING',
    title: '경고', body: '운행 중 경고', guide: '서비스 센터 문의', metadata: null, isRead: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  const free = await new AlertInboxController(store, entitlementsFor('FREE')).list(TEST_USER_ID, vehicleId, {});
  expect(free.items[0]).toMatchObject({ id: store.items[0].id, title: '경고' });
  expect(free.items[0]).not.toHaveProperty('guide');
  const pro = await new AlertInboxController(store, entitlementsFor('PRO')).list(TEST_USER_ID, vehicleId, {});
  expect(pro.items[0]).toHaveProperty('guide', '서비스 센터 문의');
});

it('saves one critical movement alert for each service-mode episode across sweeps', async () => {
  const { InMemorySafetyAlertStore } = await import('../src/modules/alerts/safety-alert.repository');
  const { SafetyAlertService } = await import('../src/modules/alerts/safety-alert.service');
  const store = new InMemorySafetyAlertStore();
  const vehicleId = randomUUID();
  store.moves.push({ vehicleId, episode: 'first' });
  const service = new SafetyAlertService(store);
  await service.sweep('2026-10-15T00:00:00Z');
  await service.sweep('2026-10-15T00:01:00Z');
  store.moves[0].episode = 'second';
  await service.sweep('2026-10-15T01:00:00Z');
  expect([...store.alerts.values()].map(x => [x.alert.alertType, x.alert.severity]))
    .toEqual(Array(2).fill(['SERVICE_MODE_MOVE', 'CRITICAL']));
});
