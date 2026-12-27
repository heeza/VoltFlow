import { errorCode as errorMessage } from '../common/log-error';
import { Inject, Injectable } from '@nestjs/common';
import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';
import { bayAlert } from './charging-bay';
import { SAFETY_ALERT_STORE } from './alerts.tokens';
import type { SafetyAlertStore } from './safety-alert.repository';
import {
  evaluatePhantomDrain,
  isUnpluggedReminderHour,
  shouldRemindUnplugged,
  toPhantomDrainAlert,
  toUnpluggedReminderAlert,
} from './safety-alerts';

/** shortcut: one batch per tick; page through vehicles once the fleet outgrows it. */
const SWEEP_BATCH_SIZE = 500;
const DEFAULT_UNPLUGGED_REMINDER_KST_HOUR = 21;

export function unpluggedReminderKstHour(raw = process.env.UNPLUGGED_REMINDER_KST_HOUR): number {
  const hour = Number(raw);
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : DEFAULT_UNPLUGGED_REMINDER_KST_HOUR;
}

export interface SafetyAlertSweepResult {
  phantomDrain: number;
  unpluggedReminder: number;
  chargingBay: number;
}

/**
 * Reads only stored telemetry (never wakes the vehicle, docs/01 §5.2) and records
 * safety alerts in alert_events for the inbox and push dispatcher.
 */
@Injectable()
export class SafetyAlertService {
  constructor(@Inject(SAFETY_ALERT_STORE) private readonly store: SafetyAlertStore) {}

  async sweep(nowIso: string, reminderKstHour = unpluggedReminderKstHour()): Promise<SafetyAlertSweepResult> {
    const phantomDrain = await this.sweepPhantomDrain(nowIso);
    const unpluggedReminder = isUnpluggedReminderHour(nowIso, reminderKstHour)
      ? await this.sweepUnplugged(nowIso)
      : 0;
    for (const { vehicleId, episode } of await this.store.loadServiceMoves(nowIso, SWEEP_BATCH_SIZE)) {
      const dedupeKey = 'SERVICE_MODE_MOVE|' + episode;
      await this.save(vehicleId, { alertType: 'SERVICE_MODE_MOVE', severity: 'CRITICAL',
        title: '정비를 맡긴 차가 움직였습니다', body: '최근 30분 사이에 300m 넘게 이동했습니다. 시험 운전인지 정비소에 확인해 주세요.',
        metadata: { dedupe_key: dedupeKey }, createdAt: nowIso, dedupeKey });
    }
    let chargingBay = 0;
    for (const stay of await this.store.loadBayStays(nowIso, SWEEP_BATCH_SIZE)) {
      const alert = bayAlert(stay, nowIso);
      if (alert && (await this.save(stay.vehicleId, alert))) chargingBay += 1;
    }
    return { phantomDrain, unpluggedReminder, chargingBay };
  }

  private async sweepPhantomDrain(nowIso: string): Promise<number> {
    let saved = 0;
    for (const window of await this.store.loadParkedWindows(SWEEP_BATCH_SIZE)) {
      const finding = evaluatePhantomDrain(window);
      if (finding && (await this.save(window.vehicleId, toPhantomDrainAlert(window, finding, nowIso)))) saved += 1;
    }
    return saved;
  }

  private async sweepUnplugged(nowIso: string): Promise<number> {
    let saved = 0;
    for (const snapshot of await this.store.loadHomeUnpluggedSnapshots(nowIso, SWEEP_BATCH_SIZE)) {
      if (!shouldRemindUnplugged(snapshot)) continue;
      if (await this.save(snapshot.vehicleId, toUnpluggedReminderAlert(snapshot, nowIso))) saved += 1;
    }
    return saved;
  }

  /** One vehicle's failed write must not stop the rest of the sweep. */
  private async save(vehicleId: string, alert: AlertEventInput): Promise<boolean> {
    try {
      await this.store.saveAlert(vehicleId, alert);
      return true;
    } catch (error) {
      console.error('safety_alert_save_failed', { vehicleId, alertType: alert.alertType, error: errorMessage(error) });
      return false;
    }
  }
}

export { errorMessage };
