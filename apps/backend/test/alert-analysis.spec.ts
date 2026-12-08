import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { entitlementsFor, TEST_USER_ID } from './entitlement.fixture';
import { analyzeAlerts, parseAnalysisDays } from '../src/modules/alerts/alert-analysis';
import { AlertInboxController } from '../src/modules/alerts/alert-inbox.controller';
import { InMemoryAlertInbox } from '../src/modules/alerts/alert-inbox.store';

const drain = (createdAt: string, rate: number, drop: number) =>
  ({ type: 'PHANTOM_DRAIN', createdAt, ratePctPerHour: rate, dropPct: drop });

it('groups counts by KST month and summarizes drain metadata', () => {
  const result = analyzeAlerts([
    { type: 'UNPLUGGED_REMINDER', createdAt: '2026-11-30T15:30:00.000Z', ratePctPerHour: null, dropPct: null },
    drain('2026-11-10T00:00:00.000Z', 1.5, 6),
    drain('2026-10-31T14:59:00.000Z', 0.5, 2.5),
  ], 90, '2026-09-09T00:00:00.000Z', '2026-12-08T00:00:00.000Z');
  expect(result.monthly).toEqual([
    { month: '2026-10', counts: { PHANTOM_DRAIN: 1 } },
    { month: '2026-11', counts: { PHANTOM_DRAIN: 1 } },
    { month: '2026-12', counts: { UNPLUGGED_REMINDER: 1 } },
  ]);
  expect(result.totals).toEqual({ PHANTOM_DRAIN: 2, UNPLUGGED_REMINDER: 1 });
  expect(result.phantomDrain).toEqual({ count: 2, avgRatePctPerHour: 1, maxRatePctPerHour: 1.5, totalDropPct: 8.5 });
  expect(result.unpluggedReminder).toEqual({ count: 1 });
  expect(result.lastByType).toEqual({ PHANTOM_DRAIN: '2026-11-10T00:00:00.000Z', UNPLUGGED_REMINDER: '2026-11-30T15:30:00.000Z' });
  expect(analyzeAlerts([], 30, 'a', 'b').phantomDrain).toEqual({ count: 0, avgRatePctPerHour: null, maxRatePctPerHour: null, totalDropPct: 0 });
});

it('accepts 1 to 365 days and defaults to 90', () => {
  expect(parseAnalysisDays(undefined)).toBe(90);
  expect(parseAnalysisDays('365')).toBe(365);
  for (const bad of ['0', '366', '1.5', 'abc', ['30']]) expect(() => parseAnalysisDays(bad)).toThrow();
});

it('answers 402 for Free and reads only the requested window for Pro', async () => {
  const store = new InMemoryAlertInbox();
  const vehicleId = randomUUID();
  const recent = new Date(Date.now() - 86_400_000).toISOString();
  for (const [createdAt, rate] of [[recent, 2], ['2020-01-01T00:00:00.000Z', 9]] as const) {
    store.items.push({ id: randomUUID(), vehicleId, type: 'PHANTOM_DRAIN', severity: 'WARNING', title: 't', body: 'b',
      guide: null, metadata: { rate_pct_per_hour: rate, drop_pct: 8 }, isRead: false, createdAt });
  }
  await expect(new AlertInboxController(store, entitlementsFor('FREE')).analysis(TEST_USER_ID, vehicleId, undefined))
    .rejects.toMatchObject({ status: 402, response: { error: 'plan_limit', feature: 'safetyAlertAnalysis' } });
  const pro = await new AlertInboxController(store, entitlementsFor('PRO')).analysis(TEST_USER_ID, vehicleId, '30');
  expect(pro).toMatchObject({ days: 30, totals: { PHANTOM_DRAIN: 1 }, phantomDrain: { maxRatePctPerHour: 2, totalDropPct: 8 } });
});
