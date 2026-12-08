import { describe, expect, it } from 'vitest';
import { entitlementsFor, TEST_USER_ID } from './entitlement.fixture';
import { parseExportRange, toCsv } from '../src/modules/common/csv';
import { InMemoryChargeHistoryStore } from '../src/modules/charging/charge-history.repository';
import { ChargeHistoryService } from '../src/modules/charging/charge-history.service';
import type { ChargeHistoryItem } from '../src/modules/charging/charge-history.types';
import { InMemoryDrivesStore } from '../src/modules/drives/drives.repository';
import { DrivesService } from '../src/modules/drives/drives.service';

const VEHICLE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RANGE = { from: '2026-03-01T00:00:00.000Z', to: '2026-04-01T00:00:00.000Z' };
const PLAN_LIMIT = { status: 402, response: { error: 'plan_limit', feature: 'csvExport', limit: 0 } };

describe('toCsv', () => {
  it('writes a BOM, CRLF rows and RFC 4180 quoting', () => {
    const csv = toCsv(['이름', '값'], [['집, "본가"', 1], ['줄\n바꿈', null]]);
    expect(csv.startsWith('﻿이름,값\r\n')).toBe(true);
    expect(csv).toBe('﻿이름,값\r\n"집, ""본가""",1\r\n"줄\n바꿈",\r\n');
  });

  it('neutralizes formula cells in text and leaves negative numbers numeric', () => {
    const csv = toCsv(['a', 'b', 'c', 'd', 'e'], [['=HYPERLINK("http://x","y")', '+1', '-2', '@SUM(A1)', -3.5]]);
    expect(csv.split('\r\n')[1]).toBe(`"'=HYPERLINK(""http://x"",""y"")",'+1,'-2,'@SUM(A1),-3.5`);
  });
});

describe('parseExportRange', () => {
  const now = new Date('2026-12-08T00:00:00.000Z');
  it('defaults missing bounds to the last 366 days and caps the span', () => {
    expect(parseExportRange(undefined, undefined, now)).toEqual({ from: '2025-12-07T00:00:00.000Z', to: now.toISOString() });
    expect(parseExportRange(undefined, '2026-01-01', now).from).toBe('2024-12-31T00:00:00.000Z');
    expect(() => parseExportRange('2024-01-01', '2026-01-01', now)).toThrow();
    expect(() => parseExportRange('2026-02-01', '2026-01-01', now)).toThrow();
    expect(() => parseExportRange('yesterday', undefined, now)).toThrow();
  });
});

describe('CSV export endpoints', () => {
  it('drives: Free answers 402, Pro gets one row per drive in the range', async () => {
    const store = new InMemoryDrivesStore();
    store.rows.push({
      id: '11111111-1111-4111-8111-111111111111', startedAt: '2026-03-02T00:00:00.000Z', endedAt: '2026-03-02T01:00:00.000Z',
      distanceKm: 40, startSoc: 80, endSoc: 70, avgOutsideTempC: -4.5, startLat: 37.5, startLng: 127, endLat: 37.6,
      endLng: 127.1, batteryCapacityKwh: 75,
    });
    await expect(new DrivesService(store, entitlementsFor('FREE')).exportCsv(TEST_USER_ID, VEHICLE_ID, RANGE)).rejects.toMatchObject(PLAN_LIMIT);
    const csv = await new DrivesService(store, entitlementsFor('PRO')).exportCsv(TEST_USER_ID, VEHICLE_ID, RANGE);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('2026-03-02T00:00:00.000Z,2026-03-02T01:00:00.000Z,60,40,80,70,10,7.5,187.5,-4.5,37.5,127,37.6,127.1');
  });

  it('charges: Free answers 402, Pro gets guarded location names', async () => {
    const store = new InMemoryChargeHistoryStore();
    const charge: ChargeHistoryItem = {
      chargeId: '11111111-1111-4111-8111-111111111111', vehicleId: VEHICLE_ID, startedAt: '2026-03-10T13:00:00.000Z',
      endedAt: '2026-03-10T15:00:00.000Z', chargeType: 'AC_SLOW', energyAddedKwh: 10, energyBilledKwh: 11.111,
      unitPriceKrw: 200, totalCostKrw: 2222, gasSavingsKrw: 5000, lat: 37.5, lng: 127, providerId: null,
      providerCode: 'KEPCO', providerNameKo: '한국전력(KEPCO)', locationId: null, locationName: '=cmd|calc', locationType: 'HOME',
      needsReview: false, isManualOverride: false,
    };
    store.charges.push(charge);
    await expect(new ChargeHistoryService(store, entitlementsFor('FREE')).exportCsv(TEST_USER_ID, VEHICLE_ID, RANGE)).rejects.toMatchObject(PLAN_LIMIT);
    const csv = await new ChargeHistoryService(store, entitlementsFor('PRO')).exportCsv(TEST_USER_ID, VEHICLE_ID, RANGE);
    expect(csv.trimEnd().split('\r\n')[1]).toBe(
      "2026-03-10T13:00:00.000Z,2026-03-10T15:00:00.000Z,AC_SLOW,10,11.111,200,2222,5000,한국전력(KEPCO),'=cmd|calc,37.5,127,false,false");
  });
});
