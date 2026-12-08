import { entitlementsFor, TEST_USER_ID } from './entitlement.fixture';
import { describe, expect, it, vi } from 'vitest';
import {
  decodeCursor,
  encodeCursor,
  parseChargeListQuery,
  parseMonthParam,
} from '../src/modules/charging/charge-api.validation';
import { InMemoryChargeHistoryStore } from '../src/modules/charging/charge-history.repository';
import { ChargeHistoryService } from '../src/modules/charging/charge-history.service';
import { summarizeMonth } from '../src/modules/charging/charge-history-summary';
import type { ChargeHistoryItem } from '../src/modules/charging/charge-history.types';
import { KrChargingProviderService } from '../src/modules/charging/kr-charging-provider.service';

const VEHICLE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function item(overrides: Partial<ChargeHistoryItem> = {}): ChargeHistoryItem {
  return {
    chargeId: '11111111-1111-4111-8111-111111111111',
    vehicleId: VEHICLE_ID,
    startedAt: '2026-03-10T13:00:00.000Z',
    endedAt: '2026-03-10T15:00:00.000Z',
    chargeType: 'AC_SLOW',
    energyAddedKwh: 10,
    energyBilledKwh: 11.111,
    unitPriceKrw: 200,
    totalCostKrw: 2222,
    gasSavingsKrw: 5000,
    lat: 37.5,
    lng: 127,
    providerId: null,
    providerCode: null,
    providerNameKo: null,
    locationId: null,
    locationName: null,
    locationType: null,
    needsReview: false,
    isManualOverride: false,
    ...overrides,
  };
}

function errorOf(run: () => unknown): { status: number; error: string } {
  try {
    run();
  } catch (error) {
    const response = (error as { getResponse?: () => unknown; getStatus?: () => number }).getResponse?.() as {
      error: string;
    };
    return { status: (error as { getStatus: () => number }).getStatus(), error: response.error };
  }
  throw new Error('expected a failure');
}

describe('Charge history query validation', () => {
  it('defaults the page size and rejects limits outside 1..100', () => {
    expect(parseChargeListQuery(VEHICLE_ID, {})).toMatchObject({ limit: 20, fromIso: null, toIso: null, cursor: null });
    expect(parseChargeListQuery(VEHICLE_ID, { limit: '100' }).limit).toBe(100);
    for (const limit of ['0', '101', 'abc', '1.5']) {
      expect(errorOf(() => parseChargeListQuery(VEHICLE_ID, { limit }))).toEqual({ status: 400, error: 'invalid_limit' });
    }
  });

  it('reads a bare date as a KST day and keeps the upper bound inclusive', () => {
    const query = parseChargeListQuery(VEHICLE_ID, { from: '2026-03-01', to: '2026-03-01' });
    expect(query.fromIso).toBe('2026-02-28T15:00:00.000Z');
    expect(query.toIso).toBe('2026-03-01T14:59:59.999Z');
    expect(parseChargeListQuery(VEHICLE_ID, { from: '2026-03-01T00:00:00Z' }).fromIso).toBe('2026-03-01T00:00:00.000Z');
  });

  it('rejects unparsable bounds and an inverted range', () => {
    expect(errorOf(() => parseChargeListQuery(VEHICLE_ID, { from: 'yesterday' }))).toEqual({ status: 400, error: 'invalid_from' });
    expect(errorOf(() => parseChargeListQuery(VEHICLE_ID, { to: 42 }))).toEqual({ status: 400, error: 'invalid_to' });
    expect(errorOf(() => parseChargeListQuery(VEHICLE_ID, { from: '2026-03-02', to: '2026-03-01' }))).toEqual({
      status: 400,
      error: 'invalid_range',
    });
  });

  it('round-trips a cursor and refuses anything else', () => {
    const cursor = { endedAt: '2026-03-10T15:00:00.000Z', chargeId: item().chargeId };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    expect(decodeCursor(undefined)).toBeNull();
    for (const value of ['not-base64!!', Buffer.from('2026-03-10T15:00:00.000Z|nope').toString('base64url')]) {
      expect(errorOf(() => decodeCursor(value))).toEqual({ status: 400, error: 'invalid_cursor' });
    }
  });

  it('turns a KST month into [start, next month start) and rejects other formats', () => {
    expect(parseMonthParam('2026-03')).toEqual({
      month: '2026-03',
      fromIso: '2026-02-28T15:00:00.000Z',
      toIso: '2026-03-31T15:00:00.000Z',
    });
    expect(parseMonthParam('2026-12').toIso).toBe('2026-12-31T15:00:00.000Z');
    for (const month of ['2026-13', '2026-3', '202603', undefined, 202603]) {
      expect(errorOf(() => parseMonthParam(month))).toEqual({ status: 400, error: 'invalid_month' });
    }
  });
});

describe('Monthly charge summary', () => {
  const rows = [
    item({ chargeId: '22222222-2222-4222-8222-222222222222', chargeType: 'AC_SLOW', energyAddedKwh: 10, totalCostKrw: 3000, gasSavingsKrw: 5000, energyBilledKwh: 11.111, providerId: 'p1', providerCode: 'KEPCO', providerNameKo: '한국전력(KEPCO)' }),
    item({ chargeId: '33333333-3333-4333-8333-333333333333', chargeType: 'DC_FAST', energyAddedKwh: 20, totalCostKrw: 7000, gasSavingsKrw: 9000, energyBilledKwh: 21.053, providerId: 'p2', providerCode: 'MOE', providerNameKo: '환경부' }),
    item({ chargeId: '44444444-4444-4444-8444-444444444444', chargeType: 'SUPERCHARGER', energyAddedKwh: 30, totalCostKrw: 11000, gasSavingsKrw: 12000, energyBilledKwh: 31.579, providerId: 'p2', providerCode: 'MOE', providerNameKo: '환경부' }),
    item({ chargeId: '55555555-5555-4555-8555-555555555555', chargeType: 'AC_SLOW', energyAddedKwh: 5, energyBilledKwh: null, totalCostKrw: null, gasSavingsKrw: null, needsReview: true }),
  ];

  it('totals kWh, KRW, sessions and splits AC from DC (Supercharger counts as DC)', () => {
    const summary = summarizeMonth('2026-03', '2026-02-28T15:00:00.000Z', '2026-03-31T15:00:00.000Z', rows);

    expect(summary).toMatchObject({
      month: '2026-03',
      sessions: 4,
      unsettledSessions: 1,
      totalEnergyKwh: 65,
      totalCostKrw: 21000,
      gasSavingsKrw: 26000,
    });
    expect(summary.acDc.ac).toEqual({ sessions: 2, energyKwh: 15, costKrw: 3000 });
    expect(summary.acDc.dc).toEqual({ sessions: 2, energyKwh: 50, costKrw: 18000 });
    // 21000 KRW over 63.743 billed kWh.
    expect(summary.averageUnitPriceKrw).toBe(329.45);
  });

  it('breaks the month down per provider, costliest first, with unmatched sessions last', () => {
    const summary = summarizeMonth('2026-03', 'from', 'to', rows);

    expect(summary.providers).toEqual([
      { providerId: 'p2', providerCode: 'MOE', providerNameKo: '환경부', sessions: 2, energyKwh: 50, costKrw: 18000 },
      { providerId: 'p1', providerCode: 'KEPCO', providerNameKo: '한국전력(KEPCO)', sessions: 1, energyKwh: 10, costKrw: 3000 },
      { providerId: null, providerCode: null, providerNameKo: null, sessions: 1, energyKwh: 5, costKrw: 0 },
    ]);
  });

  it('carries headline numbers for the share card', () => {
    const summary = summarizeMonth('2026-03', 'from', 'to', rows);

    expect(summary.shareCard).toEqual({
      month: '2026-03',
      sessions: 4,
      totalEnergyKwh: 65,
      totalCostKrw: 21000,
      gasSavingsKrw: 26000,
      averageUnitPriceKrw: 329.45,
      topProviderNameKo: '환경부',
      headline: '2026-03 충전 65kWh · 21,000원',
    });
  });

  it('returns an empty month without dividing by zero', () => {
    const summary = summarizeMonth('2026-04', 'from', 'to', []);

    expect(summary).toMatchObject({ sessions: 0, totalCostKrw: 0, averageUnitPriceKrw: null, providers: [] });
    expect(summary.shareCard.headline).toBe('2026-04 충전 0kWh · 0원');
  });
});

describe('Charge history service', () => {
  function seeded(): InMemoryChargeHistoryStore {
    const store = new InMemoryChargeHistoryStore();
    store.charges.push(
      item({ chargeId: '11111111-1111-4111-8111-111111111111', endedAt: '2026-03-01T10:00:00.000Z' }),
      item({ chargeId: '22222222-2222-4222-8222-222222222222', endedAt: '2026-03-20T10:00:00.000Z' }),
      item({ chargeId: '33333333-3333-4333-8333-333333333333', endedAt: '2026-03-10T10:00:00.000Z' }),
    );
    return store;
  }

  it('pages newest first with a cursor that continues where the page ended', async () => {
    const service = new ChargeHistoryService(seeded(), entitlementsFor('PRO'));

    const first = await service.listCharges(TEST_USER_ID, VEHICLE_ID, { limit: '2' });
    expect(first.items.map((entry) => entry.endedAt)).toEqual(['2026-03-20T10:00:00.000Z', '2026-03-10T10:00:00.000Z']);
    expect(first.nextCursor).not.toBeNull();

    const second = await service.listCharges(TEST_USER_ID, VEHICLE_ID, { limit: '2', cursor: first.nextCursor });
    expect(second.items.map((entry) => entry.chargeId)).toEqual(['11111111-1111-4111-8111-111111111111']);
    expect(second.nextCursor).toBeNull();
  });

  it('applies the range and answers nothing for a vehicle id that is not a UUID', async () => {
    const service = new ChargeHistoryService(seeded(), entitlementsFor('PRO'));

    const ranged = await service.listCharges(TEST_USER_ID, VEHICLE_ID, { from: '2026-03-05', to: '2026-03-31' });
    expect(ranged.items).toHaveLength(2);
    expect(await service.listCharges(TEST_USER_ID, 'demo-1', {})).toEqual({ items: [], nextCursor: null });
  });

  it('clamps Free history lists to seven days and keeps the monthly report Pro only', async () => {
    const service = new ChargeHistoryService(seeded(), entitlementsFor('FREE'));
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-03-27T10:00:00.000Z'));
      const page = await service.listCharges(TEST_USER_ID, VEHICLE_ID, {});
      expect(page).toMatchObject({ nextCursor: null, historyLimitedToDays: 7 });
      expect(page.items.map((entry) => entry.endedAt)).toEqual(['2026-03-20T10:00:00.000Z']);
      await expect(service.listCharges(TEST_USER_ID, VEHICLE_ID, { from: '2026-03-21' }))
        .resolves.toEqual({ items: [], nextCursor: null, historyLimitedToDays: 7 });
      await expect(service.monthlySummary(TEST_USER_ID, VEHICLE_ID, '2026-03')).rejects.toMatchObject({
        status: 402, response: { error: 'plan_limit', feature: 'monthlyChargeReport', limit: 0 },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('summarizes only the KST month that was asked for', async () => {
    const service = new ChargeHistoryService(seeded(), entitlementsFor('PRO'));

    const summary = await service.monthlySummary(TEST_USER_ID, VEHICLE_ID, '2026-03');
    expect(summary.sessions).toBe(3);
    expect(summary).not.toHaveProperty('historyLimitedToDays');
    expect(summary.from).toBe('2026-02-28T15:00:00.000Z');
    const other = await service.monthlySummary(TEST_USER_ID, VEHICLE_ID, '2026-04');
    expect(other.sessions).toBe(0);
    await expect(service.monthlySummary(TEST_USER_ID, VEHICLE_ID, '2026-04-01')).rejects.toMatchObject({ status: 400 });
  });

  it('splits settled cost by TOU band and keeps the share card and gasoline savings', async () => {
    const store = new InMemoryChargeHistoryStore();
    const band = (b: number, cost: number) => ({ billedKwh: b, costKrw: cost });
    store.charges.push(
      item({ touBands: { light: band(8, 1600), mid: band(2, 500), peak: band(0, 0), flat: band(0, 0) } }),
      item({ chargeId: '22222222-2222-4222-8222-222222222222', touBands: { light: band(0, 0), mid: band(0, 0), peak: band(1.5, 600), flat: band(3, 900) } }),
      item({ chargeId: '33333333-3333-4333-8333-333333333333', totalCostKrw: null,
        touBands: { light: band(9, 9), mid: band(0, 0), peak: band(0, 0), flat: band(0, 0) } }),
    );
    const summary = await new ChargeHistoryService(store, entitlementsFor('FOUNDERS')).monthlySummary(TEST_USER_ID, VEHICLE_ID, '2026-03');
    expect(summary.touBands).toEqual({ light: band(8, 1600), mid: band(2, 500), peak: band(1.5, 600), flat: band(3, 900) });
    expect(summary.gasSavingsKrw).toBe(15000);
    expect(summary.shareCard).toMatchObject({ month: '2026-03', sessions: 3, gasSavingsKrw: 15000 });
  });
});

describe('KR charging providers', () => {
  it('returns what the store holds, tariffs included', async () => {
    const store = new InMemoryChargeHistoryStore();
    store.providers.push({
      id: 'p1',
      code: 'KEPCO',
      nameKo: '한국전력(KEPCO)',
      logoUrl: null,
      tariffs: [
        { chargerType: 'AC_SLOW', membershipType: 'MEMBER', season: 'ALL', touBand: 'FLAT', startHour: 0, endHour: 24, pricePerKwh: 215, effectiveFrom: '2025-01-01' },
      ],
    });

    const providers = await new KrChargingProviderService(store).list();

    expect(providers).toHaveLength(1);
    expect(providers[0].tariffs[0].pricePerKwh).toBe(215);
  });
});
