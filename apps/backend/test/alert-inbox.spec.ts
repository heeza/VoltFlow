import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { AlertInboxController } from '../src/modules/alerts/alert-inbox.controller';
import { InMemoryAlertInbox } from '../src/modules/alerts/alert-inbox.store';

it('validates cursors, filters, ids and exclusive read selectors before querying', () => {
  const inbox = new AlertInboxController(new InMemoryAlertInbox());
  const vehicle = randomUUID();
  for (const query of [{ cursor: 'garbage' }, { unread: 'maybe' }, { limit: '101' }, { limit: '0' }, { type: [] }]) {
    expect(() => inbox.list(vehicle, query)).toThrow();
  }
  for (const body of [{}, { all: false }, { ids: ['invalid'] }, { all: true, ids: [] }, null]) {
    expect(() => inbox.read(vehicle, body)).toThrow();
  }
  expect(() => inbox.count('not-a-uuid')).toThrow();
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
