import { describe, expect, it } from 'vitest';
import { bayAlert, bayWarnAt, toBayStay } from '../src/modules/alerts/charging-bay';
import { InMemorySafetyAlertStore } from '../src/modules/alerts/safety-alert.repository';
import { SafetyAlertService } from '../src/modules/alerts/safety-alert.service';

/** A Korean wall-clock time in December 2026. */
const kst = (day: number, time: string) => new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00+09:00`).toISOString();
const stay = (charge: string, extra: Record<string, unknown> = {}) =>
  toBayStay({ vehicle_id: 'car', charge_started_at: charge, charge_type: 'AC_SLOW', parked_at: null, place_name: null, limit_applies: true, ...extra });
const warnAt = (charge: string, extra = {}) => new Date(bayWarnAt(stay(charge, extra))).toISOString();

describe('How long a car may stand in a charging bay', () => {
  it('is 14 hours at a slow charger and 1 hour at any fast one', () => {
    expect(stay(kst(10, '19:00')).limitAt).toBe(kst(11, '09:00'));
    for (const charge_type of ['DC_FAST', 'SUPERCHARGER']) {
      expect(stay(kst(10, '19:00'), { charge_type })).toMatchObject({ kind: 'FAST', limitAt: kst(10, '20:00') });
    }
  });

  it('starts when the car was parked, if it plugged in later', () => {
    expect(stay(kst(10, '23:00'), { parked_at: kst(10, '19:00') }).since).toBe(kst(10, '19:00'));
    // The drive is closed two minutes after P, so a quick plug comes first.
    expect(stay(kst(10, '19:00'), { parked_at: kst(10, '19:02') }).since).toBe(kst(10, '19:00'));
    expect(stay(kst(12, '19:00'), { parked_at: kst(10, '19:00') }).since).toBe(kst(12, '19:00'));
  });

  it('warns 10 minutes before at a fast charger, day or night', () => {
    expect(warnAt(kst(10, '23:30'), { charge_type: 'DC_FAST' })).toBe(kst(11, '00:20'));
  });

  it('warns an hour before at a slow one, but the evening before when that is at night', () => {
    expect(warnAt(kst(10, '19:30'))).toBe(kst(11, '08:30'));
    expect(warnAt(kst(10, '18:59'))).toBe(kst(10, '21:30'));
    expect(warnAt(kst(10, '10:00'))).toBe(kst(10, '21:30'));
    expect(warnAt(kst(10, '08:50'))).toBe(kst(10, '21:50'));
  });
});

describe('Charging bay alerts', () => {
  it('names the time to be gone by, then says once that it has passed', () => {
    const slow = stay(kst(10, '19:05'), { place_name: '우리 아파트' });
    expect(bayAlert(slow, kst(11, '08:04'))).toBeNull();
    const soon = bayAlert(slow, kst(11, '08:05'))!;
    expect(soon.title).toBe('12월 11일 오전 9:05까지 차를 옮기세요');
    expect(soon.body).toContain('우리 아파트: 완속 충전 구역에는 14시간까지');
    const over = bayAlert(slow, kst(11, '09:05'))!;
    expect(over.title).toBe('충전 구역 제한 시간이 지났습니다');
    expect(over.dedupeKey).not.toBe(soon.dedupeKey);
    expect(bayAlert(slow, kst(11, '11:05'))).toBeNull();
  });

  it('does not wake anyone for a slow bay whose limit runs out at night', () => {
    const slow = stay(kst(10, '16:00'));
    expect(bayAlert(slow, kst(10, '21:30'))?.title).toBe('12월 11일 오전 6:00까지 차를 옮기세요');
    expect(bayAlert(slow, kst(11, '06:00'))).toBeNull();
  });

  it('is silent where the owner said the limit does not apply', () => {
    expect(bayAlert(stay(kst(10, '19:00'), { limit_applies: false }), kst(11, '08:30'))).toBeNull();
  });

  it('is written once per stay across sweeps, midnight included', async () => {
    const store = new InMemorySafetyAlertStore();
    store.bays.push(stay(kst(10, '16:00')));
    const alerts = new SafetyAlertService(store);
    expect((await alerts.sweep(kst(10, '21:30'), 3)).chargingBay).toBe(1);
    const first = [...store.alerts.values()][0].alert;
    await alerts.sweep(kst(11, '00:10'), 3);
    expect(store.alerts.size).toBe(1);
    expect([...store.alerts.values()][0].alert).toMatchObject({ title: first.title, body: first.body, metadata: first.metadata });
  });
});
