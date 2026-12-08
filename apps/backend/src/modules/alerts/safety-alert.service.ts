import { Inject, Injectable } from '@nestjs/common';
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
}

/**
 * Reads only stored telemetry (never wakes the vehicle, docs/01 §5.2) and records
 * MVP safety alerts in alert_events. Push delivery is not wired yet.
 */
@Injectable()
export class SafetyAlertService {
  constructor(@Inject(SAFETY_ALERT_STORE) private readonly store: SafetyAlertStore) {}

  async sweep(nowIso: string, reminderKstHour = unpluggedReminderKstHour()): Promise<SafetyAlertSweepResult> {
    const phantomDrain = await this.sweepPhantomDrain(nowIso);
    const unpluggedReminder = isUnpluggedReminderHour(nowIso, reminderKstHour)
      ? await this.sweepUnplugged(nowIso)
      : 0;
    return { phantomDrain, unpluggedReminder };
  }

  private async sweepPhantomDrain(nowIso: string): Promise<number> {
    let saved = 0;
    for (const window of await this.store.loadParkedWindows(SWEEP_BATCH_SIZE)) {
      const finding = evaluatePhantomDrain(window);
      if (!finding) continue;
      await this.store.saveAlert(window.vehicleId, toPhantomDrainAlert(window, finding, nowIso));
      saved += 1;
    }
    return saved;
  }

  private async sweepUnplugged(nowIso: string): Promise<number> {
    let saved = 0;
    for (const snapshot of await this.store.loadHomeParkedSnapshots(nowIso, SWEEP_BATCH_SIZE)) {
      if (!shouldRemindUnplugged(snapshot)) continue;
      await this.store.saveAlert(snapshot.vehicleId, toUnpluggedReminderAlert(snapshot, nowIso));
      saved += 1;
    }
    return saved;
  }
}
