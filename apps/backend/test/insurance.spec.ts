import { afterEach, describe, expect, it, vi } from 'vitest';
import { inLanguage } from '../src/modules/alerts/alert-language';
import { addMonths, applied, appliedAlready, insuranceStatus, navUrl, wantsGuide, type InsurancePlan } from '../src/modules/insurance/insurance';
import { insuranceAlerts } from '../src/modules/insurance/insurance-alerts';
import { InsuranceService } from '../src/modules/insurance/insurance.service';
import { InMemoryInsuranceStore } from '../src/modules/insurance/insurance.store';
import { InMemoryNotificationStore } from '../src/modules/notifications/notification.store';
import type { PushMessage } from '../src/modules/notifications/push-senders';
import { buildFleetTelemetryConfig } from '../src/modules/tesla/fleet/fleet-telemetry-config';
import { DestinationFeed } from '../src/modules/tesla/telemetry/destination-feed';
import { parseFleetTelemetryPayload } from '../src/modules/tesla/telemetry/telemetry-record.mapper';
import type { VirtualKeyService } from '../src/modules/tesla/virtual-key/virtual-key.service';

const TODAY = '2026-12-28', NOW = '2026-12-28T03:00:00.000Z', CAR = 'car';
const plan = (over: Partial<InsurancePlan> = {}): InsurancePlan => ({
  renewsOn: '2027-08-10', navApp: 'TMAP', insurer: 'SAMSUNG', premiumKrw: 800_000, guide: true, appliedOn: null, checked: null, ...over,
});
const looked = (km: number, score: number, at = NOW) => ({ at, km, score });

describe('insuranceStatus', () => {
  it('collects 500 km, asks for the real numbers, then says to apply', () => {
    expect(insuranceStatus(plan(), 120.4, TODAY)).toMatchObject({ phase: 'COLLECT', km: 120, midTerm: true, daysLeft: 225 });
    expect(insuranceStatus(plan(), 500, TODAY).phase).toBe('CHECK');
    expect(insuranceStatus(plan({ checked: looked(300, 95) }), 100, TODAY)).toMatchObject({ phase: 'COLLECT', km: 400 });
    expect(insuranceStatus(plan({ checked: looked(300, 95) }), 210, TODAY).phase).toBe('CHECK');
    expect(insuranceStatus(plan({ checked: looked(510, 80) }), 0, TODAY).phase).toBe('LOW_SCORE');
    expect(insuranceStatus(plan({ checked: looked(510, 81) }), 0, TODAY).phase).toBe('APPLY');
    expect(insuranceStatus(plan({ insurer: 'DB', checked: looked(510, 61) }), 0, TODAY)).toMatchObject({ phase: 'APPLY', minScore: 61 });
  });

  it('does not trust numbers from more than 90 days ago', () => {
    expect(insuranceStatus(plan({ checked: looked(900, 99, '2026-09-20T03:00:00Z') }), 40, TODAY)).toMatchObject({ phase: 'COLLECT', km: 40 });
  });

  it('gives back only the rest of the policy when joining halfway', () => {
    // 800,000 × 23.1% × 225/365, down to a thousand
    expect(insuranceStatus(plan(), 0, TODAY).maxSavingKrw).toBe(113_000);
    expect(insuranceStatus(plan({ renewsOn: '2027-02-10' }), 0, TODAY)).toMatchObject({ midTerm: false, maxSavingKrw: 184_000 });
    expect(insuranceStatus(plan({ insurer: null }), 0, TODAY).maxSavingKrw).toBeNull();
  });

  it('rests after a mid-term discount until six months before the renewal', () => {
    const done = applied(plan(), TODAY);
    expect(done).toMatchObject({ appliedOn: TODAY, renewsOn: '2027-08-10' });
    expect(insuranceStatus(done, 900, TODAY)).toMatchObject({ phase: 'REST', restUntil: '2027-02-10' });
    expect(insuranceStatus(done, 0, '2027-02-10').phase).toBe('COLLECT');
    // Nothing done at the renewal: the next policy starts without the discount.
    expect(insuranceStatus(done, 0, '2027-08-11')).toMatchObject({ phase: 'COLLECT', renewsOn: '2028-08-10' });
  });

  it('rests to the last month when the discount came within six months of the renewal', () => {
    const late = applied(plan({ renewsOn: '2027-05-10' }), TODAY);
    expect(insuranceStatus(late, 0, TODAY)).toMatchObject({ phase: 'REST', restUntil: '2027-04-10' });
  });

  it('counts an application in the last three months for the next policy', () => {
    const next = applied(plan({ renewsOn: '2027-01-15' }), TODAY);
    expect(next.renewsOn).toBe('2028-01-15');
    expect(insuranceStatus(next, 0, TODAY)).toMatchObject({ phase: 'REST', restUntil: '2027-07-15' });
  });

  it('knows an owner who had the discount before', () => {
    expect(insuranceStatus(appliedAlready(plan(), TODAY), 0, TODAY)).toMatchObject({ phase: 'REST', restUntil: '2027-02-10' });
    expect(insuranceStatus(appliedAlready(plan({ renewsOn: '2027-02-10' }), TODAY), 0, TODAY).phase).toBe('COLLECT');
  });

  it('keeps the day of the month where it exists', () => {
    expect(addMonths('2027-08-31', -6)).toBe('2027-02-28');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
    expect(insuranceStatus(plan({ renewsOn: '2024-02-29' }), 0, '2027-12-01').renewsOn).toBe('2028-02-29');
  });

  it('opens the navigation only while something is missing', () => {
    expect((['COLLECT', 'CHECK', 'LOW_SCORE', 'APPLY', 'REST'] as const).map((phase) => wantsGuide(plan(), phase))).toEqual([true, true, true, false, false]);
    expect(wantsGuide(plan({ guide: false }), 'COLLECT')).toBe(false);
  });
});

describe('insuranceAlerts', () => {
  const alerts = (p: InsurancePlan, km: number, today: string, sent: string[] = []) =>
    insuranceAlerts(insuranceStatus(p, km, today), 500, sent, `${today}T03:00:00.000Z`);

  it('tells once that the distance should be there', () => {
    const [alert] = alerts(plan(), 520, TODAY);
    expect(alert).toMatchObject({ dedupeKey: 'insurance:check:2027-08-10', alertType: 'INSURANCE_GUARD' });
    expect(alerts(plan(), 520, TODAY, [alert.dedupeKey])).toEqual([]);
    expect(alerts(plan(), 200, TODAY)).toEqual([]);
  });

  it('tells a month before the renewal what is missing', () => {
    expect(alerts(plan(), 380, '2027-07-11')[0]).toMatchObject({
      title: '자동차보험 만기가 30일 남았습니다',
      body: '안전운전 할인에 필요한 거리가 약 120km 남았습니다. 갱신 전까지 내비 앱을 켜고 달려 주세요.',
    });
    expect(alerts(plan({ checked: looked(600, 95, '2027-07-01T03:00:00Z') }), 0, '2027-07-11')[0].body).toContain('안전운전 할인을 꼭 넣으세요');
    expect(alerts(applied(plan(), '2027-07-10'), 0, '2027-07-11')).toEqual([]);
  });

  it('speaks the phone\'s language', () => {
    const [alert] = alerts(plan(), 380, '2027-07-11');
    const english = inLanguage({ type: alert.alertType, title: alert.title, body: alert.body, metadata: alert.metadata }, 'en');
    expect(english).toMatchObject({ title: 'Your car insurance ends in 30 days', body: expect.stringContaining('About 120 km to go') });
  });
});

describe('guide', () => {
  afterEach(() => vi.restoreAllMocks());
  const to = { vehicleId: CAR, at: NOW, lat: 37.3947, lng: 127.1112, name: '판교역' };

  async function setup(p: InsurancePlan | null = plan()) {
    const store = new InMemoryInsuranceStore(), notifications = new InMemoryNotificationStore();
    if (p) store.plans.set(CAR, p);
    const sent: PushMessage[] = [];
    let answer: 'sent' | 'failed' | 'invalid' = 'sent';
    const sender = { send: async (_: string, message: PushMessage) => { sent.push(message); return answer; } };
    await notifications.register('owner', { platform: 'android', pushToken: 'token', language: 'ko' });
    const syncOwner = vi.fn(async () => {});
    const service = new InsuranceService(store, notifications, { android: sender, ios: sender }, new DestinationFeed(), { syncOwner } as unknown as VirtualKeyService);
    return { service, store, notifications, sent, syncOwner, fail: (how: typeof answer) => { answer = how; } };
  }

  it('sends the car\'s destination to the phone once per trip', async () => {
    const { service, store, sent } = await setup();
    store.km = 312;
    const now = Date.parse(NOW);
    expect(await service.guide(to, now)).toBe(true);
    expect(sent[0]).toMatchObject({
      title: '티맵을 켜고 출발하세요',
      body: '누르면 판교역까지 길 안내가 열립니다. 보험 할인에 필요한 500km 중 약 312km를 달렸습니다.',
      openUrl: 'tmap://route?goalname=%ED%8C%90%EA%B5%90%EC%97%AD&goalx=127.1112&goaly=37.3947',
    });
    expect(await service.guide({ ...to, at: new Date(now + 600_000).toISOString() }, now + 600_000)).toBe(false);
    expect(await service.guide({ ...to, lat: 37.5, at: new Date(now + 700_000).toISOString() }, now + 700_000)).toBe(true);
    expect(store.guides).toHaveLength(2);
  });

  it('stays quiet for old records, finished policies, a switched-off notice and cars without a policy', async () => {
    const now = Date.parse(NOW);
    expect(await (await setup()).service.guide(to, now + 200_000)).toBe(false);
    expect(await (await setup(null)).service.guide(to, now)).toBe(false);
    expect(await (await setup(plan({ checked: looked(600, 95) }))).service.guide(to, now)).toBe(false);
    const off = await setup();
    await off.notifications.put('owner', { types: { INSURANCE_GUARD: false }, quietHours: null });
    expect(await off.service.guide(to, now)).toBe(false);
    expect(off.sent).toEqual([]);
  });

  it('does not count a drive when no phone was reached', async () => {
    const { service, store, notifications, fail } = await setup();
    fail('invalid');
    expect(await service.guide(to, Date.parse(NOW))).toBe(false);
    expect(store.guides).toEqual([]);
    expect(await notifications.devices('owner')).toEqual([]);
  });

  it('checks what the owner types', async () => {
    const { service, store, syncOwner } = await setup(null);
    const body = { renewsOn: '2027-08-10', navApp: 'TMAP', insurer: 'DB', premiumKrw: 750_000, guide: true };
    for (const wrong of [{ renewsOn: '2026-12-27' }, { renewsOn: '2028-03-01' }, { renewsOn: '2027-02-30' }, { navApp: 'KAKAO' },
      { insurer: 'X' }, { premiumKrw: 12.5 }, { premiumKrw: 5 }, { guide: 'yes' }]) {
      await expect(service.save(CAR, 'owner', { ...body, ...wrong }, NOW)).rejects.toMatchObject({ status: 400 });
    }
    await expect(service.check(CAR, { km: 1, score: 1 }, NOW)).rejects.toMatchObject({ status: 404 });
    await service.save(CAR, 'owner', body, NOW);
    expect(syncOwner).toHaveBeenCalledWith('owner');
    await expect(service.check(CAR, { km: 500, score: 101 }, NOW)).rejects.toMatchObject({ status: 400 });
    await service.check(CAR, { km: 560, score: 96 }, NOW);
    expect((await service.view(CAR, NOW)).plan).toMatchObject({ phase: 'APPLY', km: 560 });
    // The same app keeps the numbers, another one has its own.
    await service.save(CAR, 'owner', { ...body, premiumKrw: 800_000 }, NOW);
    expect(store.plans.get(CAR)!.checked).not.toBeNull();
    await service.apply(CAR, NOW);
    await service.apply(CAR, NOW);
    expect((await service.view(CAR, NOW)).plan).toMatchObject({ phase: 'REST', renewsOn: '2027-08-10' });
    await service.save(CAR, 'owner', { ...body, navApp: 'NAVER' }, NOW);
    expect(store.plans.get(CAR)!.checked).toBeNull();
  });
});

describe('the car\'s destination', () => {
  const payload = (data: unknown[]) => JSON.stringify({ vin: '5YJTEST', createdAt: NOW, data });
  const read = (data: unknown[]) => {
    const parsed = parseFleetTelemetryPayload(payload(data), { distanceUnit: 'miles' });
    return parsed.ok ? parsed.sample.destination : 'refused';
  };
  const at = (latitude: number, longitude: number) => ({ key: 'DestinationLocation', value: { locationValue: { latitude, longitude } } });

  it('is read from the telemetry', () => {
    expect(read([at(37.39, 127.11), { key: 'DestinationName', value: { stringValue: ' 판교역 ' } }])).toEqual({ lat: 37.39, lng: 127.11, name: '판교역' });
    expect(read([at(37.39, 127.11)])).toEqual({ lat: 37.39, lng: 127.11, name: null });
    expect(read([at(0, 0)])).toBeNull();
    expect(read([{ key: 'DestinationLocation', value: { invalid: true } }])).toBeNull();
    expect(read([{ key: 'Gear', value: { stringValue: 'D' } }])).toBeNull();
  });

  it('is asked for only with a policy and location consent', () => {
    const config = { telemetryHost: 'h', telemetryPort: 443, telemetryCaPem: '' };
    const asks = (location: boolean, wanted?: boolean) => 'DestinationLocation' in buildFleetTelemetryConfig(config, location, 'FULL', wanted).fields;
    expect([asks(true), asks(true, true), asks(false, true)]).toEqual([false, true, false]);
  });

  it('opens Naver Map with the link Naver documents', () => {
    expect(navUrl('NAVER', { lat: 37.39, lng: 127.11, name: null }, '목적지'))
      .toBe('nmap://navigation?dlat=37.39&dlng=127.11&dname=%EB%AA%A9%EC%A0%81%EC%A7%80&appname=kr.voltflow.app');
  });
});
