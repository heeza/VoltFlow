import { randomUUID } from 'crypto';
import { HttpException, Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { invalid, record } from '../alerts/alert-input';
import { inLanguage } from '../alerts/alert-language';
import { errorCode } from '../common/log-error';
import { NOTIFICATIONS, PUSH_SENDERS, type NotificationStore, type Platform } from '../notifications/notification.store';
import type { PushSender } from '../notifications/push-senders';
import { DestinationFeed, type DestinationSet } from '../tesla/telemetry/destination-feed';
import { VirtualKeyService } from '../tesla/virtual-key/virtual-key.service';
import { isDay, koreanDay } from '../warranty/warranty';
import { insuranceAlerts, INSURANCE_SENTENCES } from './insurance-alerts';
import {
  addMonths, applied, appliedAlready, insuranceStatus, INSURERS, NAV_APPS, navUrl, RATES_AS_OF, TARGET_KM,
  wantsGuide, type InsurancePlan,
} from './insurance';
import { INSURANCE_ALERT_TYPE, INSURANCE_STORE, type InsuranceStore } from './insurance.store';

/** Later than this the car is on its way, or the record was sent again after a gap. */
const FRESH_MS = 3 * 60_000;
/** The car repeats its destination whenever it reconnects. */
const SAME_TRIP_MS = 3 * 3_600_000;

@Injectable()
export class InsuranceService implements OnModuleInit {
  /** Last destination per car, in memory only: after a restart one reminder may repeat. */
  private readonly last = new Map<string, { place: string; at: number }>();

  constructor(
    @Inject(INSURANCE_STORE) private readonly store: InsuranceStore,
    @Inject(NOTIFICATIONS) private readonly notifications: NotificationStore,
    @Inject(PUSH_SENDERS) private readonly senders: Record<Platform, PushSender>,
    private readonly feed: DestinationFeed,
    private readonly virtualKeys: VirtualKeyService,
  ) {}

  onModuleInit() {
    this.feed.listen((destination) => void this.guide(destination, Date.now())
      .catch((error) => console.error('insurance_guide_failed', { vehicleId: destination.vehicleId, error: errorCode(error) })));
  }

  async view(vehicleId: string, nowIso = new Date().toISOString()) {
    const plan = await this.store.plan(vehicleId);
    const today = koreanDay(nowIso);
    return {
      today, targetKm: TARGET_KM, ratesAsOf: RATES_AS_OF,
      plan: plan && { ...plan, ...insuranceStatus(plan, await this.store.guidedKm(vehicleId, plan, today), today) },
    };
  }

  /** The policy itself. Numbers and applications from before stay. */
  async save(vehicleId: string, userId: string, body: unknown, nowIso = new Date().toISOString()) {
    const today = koreanDay(nowIso);
    if (!record(body)) invalid('insurance');
    const { renewsOn, navApp, insurer = null, premiumKrw = null, guide } = body;
    if (!isDay(renewsOn) || renewsOn < today || renewsOn > addMonths(today, 13)) invalid('renews_on');
    if (!NAV_APPS.some((app) => app === navApp)) invalid('nav_app');
    if (insurer !== null && !INSURERS.some((one) => one === insurer)) invalid('insurer');
    if (premiumKrw !== null && (!Number.isInteger(premiumKrw) || Number(premiumKrw) < 10_000 || Number(premiumKrw) > 20_000_000)) invalid('premium');
    if (typeof guide !== 'boolean') invalid('guide');
    const old = await this.store.plan(vehicleId);
    let plan = {
      appliedOn: old?.appliedOn ?? null,
      // Another app counts its own distance and score.
      checked: old?.navApp === navApp ? old!.checked : null,
      renewsOn, navApp, insurer, premiumKrw, guide,
    } as InsurancePlan;
    if (body.alreadyApplied === true) plan = appliedAlready(plan, today);
    await this.store.save(vehicleId, plan);
    this.syncCar(userId);
  }

  /** What the navigation app shows. */
  async check(vehicleId: string, body: unknown, nowIso = new Date().toISOString()) {
    const plan = await this.planOf(vehicleId);
    const whole = (value: unknown, max: number, field: string) =>
      (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= max ? Number(value) : invalid(field));
    if (!record(body)) invalid('check');
    const checked = { at: nowIso, km: whole(body.km, 100_000, 'km'), score: whole(body.score, 100, 'score') };
    await this.store.save(vehicleId, { ...plan, checked });
  }

  async apply(vehicleId: string, nowIso = new Date().toISOString()) {
    const today = koreanDay(nowIso);
    const plan = await this.planOf(vehicleId);
    // Pressed twice, it must not move the renewal by another year.
    if (insuranceStatus(plan, 0, today).phase !== 'REST') await this.store.save(vehicleId, applied(plan, today));
  }

  async remove(vehicleId: string, userId: string) {
    await this.store.remove(vehicleId);
    this.last.delete(vehicleId);
    this.syncCar(userId);
  }

  /** The car got a destination: the owner's phones open the same one. True when one was reached. */
  async guide(to: DestinationSet, nowMs: number): Promise<boolean> {
    if (nowMs - Date.parse(to.at) > FRESH_MS) return false;
    const place = `${to.lat.toFixed(3)},${to.lng.toFixed(3)}`;
    const before = this.last.get(to.vehicleId);
    if (before?.place === place && nowMs - before.at < SAME_TRIP_MS) return false;
    const plan = await this.store.plan(to.vehicleId);
    if (!plan) return false;
    const today = koreanDay(new Date(nowMs).toISOString());
    const status = insuranceStatus(plan, await this.store.guidedKm(to.vehicleId, plan, today), today);
    if (!wantsGuide(plan, status.phase)) return false;
    const user = await this.store.owner(to.vehicleId);
    if (!user || (await this.notifications.preferences(user)).types[INSURANCE_ALERT_TYPE] === false) return false;
    this.last.set(to.vehicleId, { place, at: nowMs });

    const id = randomUUID();
    const metadata = { kind: 'GUIDE', place: to.name, km: status.km };
    let reached = false;
    for (const device of await this.notifications.devices(user)) {
      const words = inLanguage({
        type: INSURANCE_ALERT_TYPE, title: INSURANCE_SENTENCES[`guide${plan.navApp}`], metadata,
        body: INSURANCE_SENTENCES.guideBody.replace('{place}', to.name ?? INSURANCE_SENTENCES.place).replace('{km}', String(status.km)),
      }, device.language ?? 'ko');
      try {
        const result = await this.senders[device.platform].send(device.pushToken, {
          id, vehicleId: to.vehicleId, title: words.title, body: words.body, openUrl: navUrl(plan.navApp, to, INSURANCE_SENTENCES.place),
        });
        reached ||= result === 'sent';
        if (result === 'invalid') await this.notifications.remove(user, device.id, device.registration);
      } catch {
        // The error could hold the token.
        console.error('insurance_push_failed', { vehicleId: to.vehicleId, deviceId: device.id });
      }
    }
    // Only a phone that was reached can have opened its navigation.
    if (reached) await this.store.logGuide(to.vehicleId);
    return reached;
  }

  /** One car's failure must not stop the others. */
  async sweep(nowIso: string): Promise<number> {
    const today = koreanDay(nowIso);
    let saved = 0;
    for (const id of await this.store.carsWithPlan()) {
      try {
        const plan = await this.store.plan(id);
        if (!plan) continue;
        const status = insuranceStatus(plan, await this.store.guidedKm(id, plan, today), today);
        for (const alert of insuranceAlerts(status, TARGET_KM, await this.store.sentAlerts(id), nowIso)) {
          await this.store.saveAlert(id, alert);
          saved += 1;
        }
      } catch (error) {
        console.error('insurance_sweep_failed', { vehicleId: id, error: errorCode(error) });
      }
    }
    return saved;
  }

  /** The car starts or stops sending its destination. The hourly check does it when this fails. */
  private syncCar(userId: string) {
    void this.virtualKeys.syncOwner(userId).catch((error) => console.error('insurance_telemetry_failed', { error: errorCode(error) }));
  }

  private async planOf(vehicleId: string) {
    const plan = await this.store.plan(vehicleId);
    if (!plan) throw new HttpException({ error: 'insurance_not_found' }, 404);
    return plan;
  }
}
