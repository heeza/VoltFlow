import { describe, expect, it } from 'vitest';
import { inLanguage } from '../src/modules/alerts/alert-language';
import { LANGUAGES } from '../src/modules/common/language';
import { addYears, coverages, faultProgress, kmPerDay, type CarFacts, type FaultInput } from '../src/modules/warranty/warranty';
import { warrantyAlerts } from '../src/modules/warranty/warranty-alerts';
import { faultDocument } from '../src/modules/warranty/warranty-document';
import { parseFault, WarrantyService } from '../src/modules/warranty/warranty.service';
import { InMemoryWarrantyStore, type Sign } from '../src/modules/warranty/warranty.store';
import { WarrantyWorker } from '../src/modules/warranty/warranty.worker';

const TODAY = '2026-12-28';
const NOW = '2026-12-28T03:00:00.000Z';
const car = (extra: Partial<CarFacts> = {}): CarFacts => ({
  vin: 'LRWYTEST000000001', modelCode: 'Y L', deliveredOn: '2026-09-01', odometerKm: 5_900, recent: null, passedExchangeKmOn: null, ...extra,
});
const fault = (extra: Partial<FaultInput> = {}): FaultInput => ({
  title: '핸들에서 소리가 납니다', alertCode: null, serious: true, startedOn: '2026-10-01', notifiedOn: null, closed: false, repairs: [], ...extra,
});
const repair = (requestedOn: string, finishedOn: string | null = null, recurredOn: string | null = null) => ({ requestedOn, finishedOn, recurredOn });
const step = (f: FaultInput, c = car(), today = TODAY) => faultProgress(f, c, today).step;
const cover = (c: CarFacts, kind: string, today = TODAY) => coverages(c, today).find((x) => x.kind === kind)!;

describe('Until when a car is covered', () => {
  it('ends on the anniversary or when the kilometres run out, whichever is first', () => {
    // 118 days, 50 km a day: 20,000 km in 282 more days, 80,000 km in 1,482 (after the four years).
    expect(kmPerDay(car(), TODAY)).toBe(50);
    expect(cover(car(), 'EXCHANGE')).toMatchObject({ endsOn: '2027-09-01', endsBy: 'DATE', ended: false });
    expect(cover(car({ odometerKm: 11_800 }), 'EXCHANGE')).toMatchObject({ endsOn: '2027-03-20', endsBy: 'KM' });
    expect(cover(car(), 'BASIC')).toMatchObject({ endsOn: '2030-09-01', limitKm: 80_000 });
    expect(coverages(car({ deliveredOn: null }), TODAY)).toEqual([]);
  });

  it('knows which battery limit is certain', () => {
    expect(cover(car(), 'BATTERY')).toMatchObject({ limitKm: 192_000, limitKmAtLeast: false });
    expect(cover(car({ modelCode: 'Y' }), 'BATTERY')).toMatchObject({ limitKm: 160_000, limitKmAtLeast: true });
    expect(cover(car({ modelCode: 'S' }), 'BATTERY')).toMatchObject({ limitKm: 240_000 });
  });

  it('has ended after the last day or beyond the kilometres', () => {
    expect(cover(car(), 'EXCHANGE', '2027-09-01').ended).toBe(false);
    expect(cover(car(), 'EXCHANGE', '2027-09-02').ended).toBe(true);
    expect(cover(car({ odometerKm: 20_000, passedExchangeKmOn: '2026-12-20' }), 'EXCHANGE')).toMatchObject({ ended: true, endsOn: '2026-12-20', endsBy: 'KM' });
    expect(cover(car({ odometerKm: 30_000 }), 'EXCHANGE')).toMatchObject({ ended: true, endsOn: null });
  });

  it('goes by the recent pace once there are 30 days of it', () => {
    expect(kmPerDay(car({ recent: { on: '2026-11-18', km: 4_900 } }), TODAY)).toBe(25);
    expect(kmPerDay(car({ recent: { on: '2026-12-18', km: 100 } }), TODAY)).toBe(50);
    expect(kmPerDay(car({ deliveredOn: '2026-12-20' }), TODAY)).toBeNull();
    expect(addYears('2028-02-29', 1)).toBe('2029-02-28');
  });
});

describe('The way to an exchange', () => {
  const first = repair('2026-10-05', '2026-10-08', '2026-10-20');
  const second = repair('2026-10-25', '2026-10-28', '2026-11-10');

  it('takes two repairs of a serious fault, and telling the maker in between', () => {
    expect(step(fault())).toBe('NEED_REPAIR');
    expect(step(fault({ repairs: [repair('2026-12-20')] }))).toBe('IN_REPAIR');
    expect(step(fault({ repairs: [repair('2026-10-05', '2026-10-08')] }))).toBe('WATCH');
    expect(step(fault({ repairs: [first] }))).toBe('NOTIFY');
    expect(step(fault({ repairs: [first], notifiedOn: '2026-10-21' }))).toBe('REPAIR_AGAIN');
    expect(step(fault({ repairs: [first, second] }))).toBe('NOTIFY');
    expect(step(fault({ repairs: [first, second], notifiedOn: '2026-10-21' }))).toBe('CAN_APPLY');
  });

  it('takes three of any other fault', () => {
    expect(step(fault({ serious: false, repairs: [first] }))).toBe('REPAIR_AGAIN');
    expect(step(fault({ serious: false, repairs: [first, second] }))).toBe('NOTIFY');
    const third = repair('2026-11-11', '2026-11-12', '2026-12-01');
    expect(step(fault({ serious: false, repairs: [first, second, third], notifiedOn: '2026-11-10' }))).toBe('CAN_APPLY');
  });

  it('is open after more than 30 days in repair, without a notice', () => {
    expect(faultProgress(fault({ repairs: [repair('2026-11-28')] }), car(), TODAY)).toMatchObject({ step: 'IN_REPAIR', repairDays: 30 });
    expect(faultProgress(fault({ repairs: [repair('2026-11-27')] }), car(), TODAY)).toMatchObject({ step: 'CAN_APPLY', repairDays: 31, applyBy: '2028-09-01' });
  });

  it('counts only what happened inside the period, and closes two years after delivery', () => {
    const done = fault({ repairs: [first, second], notifiedOn: '2026-10-21' });
    expect(step(done, car(), '2028-09-01')).toBe('CAN_APPLY');
    expect(step(done, car(), '2028-09-02')).toBe('WARRANTY_ONLY');
    // 20,000 km were reached between the two repairs.
    expect(step(done, car({ odometerKm: 21_000, passedExchangeKmOn: '2026-10-22' }))).toBe('WARRANTY_ONLY');
    expect(step(done, car({ odometerKm: 21_000 }))).toBe('WARRANTY_ONLY');
    expect(step(done, car({ deliveredOn: null }))).toBe('WARRANTY_ONLY');
    // A repair going on when the period ends stops counting there.
    expect(faultProgress(fault({ repairs: [repair('2027-08-20')] }), car(), '2027-12-01').repairDays).toBe(12);
  });
});

describe('Warranty alerts', () => {
  const sign = (at: string, code = 'BMS_a066', title = '예전만큼 충전되지 않을 수 있습니다'): Sign => ({ code, title, at, odometerKm: 5_000 });
  const thrice = [sign('2026-12-27T01:00:00.000Z'), sign('2026-12-26T01:00:00.000Z'), sign('2026-12-01T01:00:00.000Z')];

  it('tells once in 90 days that a fault keeps coming back', () => {
    const [alert, ...more] = warrantyAlerts(car(), thrice, [], [], NOW);
    expect(more).toEqual([]);
    expect(alert.title).toBe('같은 이상이 3일 나타났습니다');
    const sent = [{ key: alert.dedupeKey, at: NOW }];
    expect(warrantyAlerts(car(), thrice, [], sent, NOW)).toEqual([]);
    // Often on one day, long ago, or already followed by the owner.
    expect(warrantyAlerts(car(), [thrice[0], thrice[0], thrice[0]], [], [], NOW)).toEqual([]);
    expect(warrantyAlerts(car(), [thrice[0], thrice[1], sign('2026-09-10T01:00:00.000Z')], [], [], NOW)).toEqual([]);
    expect(warrantyAlerts(car(), thrice, [{ ...fault({ alertCode: 'BMS_a066' }), id: 'f' }], [], NOW)).toEqual([]);
  });

  it('warns once before a warranty ends, and of the exchange period only with an open fault', () => {
    const old = car({ deliveredOn: '2023-02-20', odometerKm: 50_000 });
    const [ending] = warrantyAlerts(old, [], [], [], NOW);
    expect(ending).toMatchObject({ title: '기본 보증이 곧 끝납니다', body: expect.stringContaining('2027년 2월 20일') });
    expect(warrantyAlerts(old, [], [], [{ key: ending.dedupeKey, at: NOW }], NOW)).toEqual([]);
    const young = car({ deliveredOn: '2026-01-10' });
    expect(warrantyAlerts(young, [], [], [], NOW)).toEqual([]);
    expect(warrantyAlerts(young, [], [{ ...fault(), id: 'f' }], [], NOW)[0].title).toBe('새 차 교환·환불 기간이 곧 끝납니다');
  });

  it('says it in every language', () => {
    const long = { ...fault({ title: 'X', repairs: [repair('2026-11-20')] }), id: 'f' };
    const all = [
      ...warrantyAlerts(car(), thrice, [long], [], NOW),
      ...warrantyAlerts(car({ deliveredOn: '2023-02-20', odometerKm: 50_000 }), [], [], [], NOW),
    ];
    expect(all).toHaveLength(3);
    for (const language of LANGUAGES.filter((l) => l !== 'ko')) {
      for (const { alertType, title, body, metadata } of all) {
        const said = inLanguage({ type: alertType, title, body, metadata }, language);
        expect(said.title + said.body).not.toMatch(/[가-힣{}]/);
      }
    }
  });
});

describe('The document', () => {
  it('states what the car sent and what was repaired', () => {
    const signs = Array.from({ length: 12 }, (_, i): Sign => ({ code: 'BMS_a066', title: 't', at: `2026-12-${String(20 - i).padStart(2, '0')}T15:30:00.000Z`, odometerKm: 5_000.7 - i }));
    const text = faultDocument('service', car(), { ...fault({ alertCode: 'BMS_a066', repairs: [repair('2026-10-05', '2026-10-08', '2026-10-20')] }), id: 'f' }, signs, NOW);
    expect(text).toContain('차가 보낸 기록 (코드 BMS_a066): 모두 12번, 12일\n- 2026년 12월 21일 00:30, 5,000 km');
    expect(text).toContain('- 이전 기록 2번');
    expect(text).toContain('1차: 2026년 10월 5일 접수, 2026년 10월 8일 완료 (3일)\n   2026년 10월 20일 같은 증상 재발\n누적 수리 기간: 3일');
    expect(faultDocument('notice', car(), { ...fault({ repairs: [repair('2026-10-05', '2026-10-08', '2026-10-20')] }), id: 'f' }, [], NOW))
      .toContain('위와 같이 1번 수리한 뒤');
  });
});

describe('Input and the daily check', () => {
  const body = { title: ' 소리 ', serious: false, startedOn: '2026-10-01', repairs: [{ requestedOn: '2026-10-05', finishedOn: '2026-10-08' }] };
  it('accepts dates in order only', () => {
    expect(parseFault(body, TODAY)).toMatchObject({ title: '소리', closed: false, repairs: [{ recurredOn: null }] });
    const repairs = (...list: unknown[]) => () => parseFault({ ...body, repairs: list }, TODAY);
    expect(repairs({ requestedOn: '2026-09-30' })).toThrow();
    expect(repairs({ requestedOn: '2026-10-05', finishedOn: '2026-10-04' })).toThrow();
    expect(repairs({ requestedOn: '2026-10-05', recurredOn: '2026-10-06' })).toThrow();
    expect(repairs({ requestedOn: '2026-10-05' }, { requestedOn: '2026-10-06' })).toThrow();
    expect(repairs({ requestedOn: '2027-01-01' })).toThrow();
    expect(() => parseFault({ ...body, startedOn: '2026-02-30' }, TODAY)).toThrow();
    expect(() => parseFault({ ...body, title: '' }, TODAY)).toThrow();
  });

  it('checks once a day, in the daytime, and goes on after a failure', async () => {
    const store = new InMemoryWarrantyStore();
    store.cars.set('bad', car());
    store.cars.set('old', car({ deliveredOn: '2023-02-20', odometerKm: 50_000 }));
    const service = new WarrantyService(store), worker = new WarrantyWorker(service);
    const signs = store.signs.bind(store);
    store.signs = async (id) => (id === 'bad' ? Promise.reject(new Error('x')) : signs(id));
    await worker.tick('2026-12-28T00:30:00.000Z');
    expect(store.alerts).toHaveLength(0);
    await worker.tick(NOW);
    await worker.tick(NOW);
    expect(store.alerts.map((a) => a.vehicleId)).toEqual(['old']);
  });
});
