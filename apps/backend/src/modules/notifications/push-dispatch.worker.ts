import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { NOTIFICATIONS, PUSH_SENDERS, type NotificationStore, type Outcome, type PendingAlert,
  type Platform, type Preferences } from './notification.store';
import { inLanguage } from '../alerts/alert-language';
import type { PushSender } from './push-senders';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { withinFreeSafetyLimit } from './free-safety-alert';

export function mayPush(prefs: Preferences, type: string, severity: string, at: Date): boolean {
  if (prefs.types[type] === false) return false;
  if (!prefs.quietHours || severity === 'CRITICAL') return true;
  const { start, end } = prefs.quietHours;
  const kst = new Date(at.getTime() + 9 * 3600_000).toISOString().slice(11, 16);
  return start < end ? kst < start || kst >= end : kst >= end && kst < start;
}

@Injectable()
export class PushDispatchWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(@Inject(NOTIFICATIONS) private readonly db: NotificationStore,
    @Inject(PUSH_SENDERS) private readonly senders: Record<Platform, PushSender>,
    private readonly entitlements: EntitlementService) {}

  onModuleInit() {
    if (process.env.PUSH_ENABLED !== 'true' || process.env.PUSH_WORKER_ENABLED !== 'true') return;
    this.timer = setInterval(() => void this.tick(), 10_000);
    this.timer.unref();
  }
  onModuleDestroy() { clearInterval(this.timer); }

  async tick() {
    if (this.running || process.env.PUSH_ENABLED !== 'true') return;
    this.running = true;
    try {
      for (let i = 0; i < 25; i++) {
        const alert = await this.db.claim();
        if (!alert) break;
        let outcome: Outcome = 'failed';
        try { outcome = await this.dispatch(alert); }
        catch { console.error('push_dispatch_failed', { alertId: alert.id, error: 'recipient_lookup_failed' }); }
        try { await this.db.finish(alert.id, outcome); }
        catch { console.error('push_outcome_failed', { alertId: alert.id, error: 'outcome_write_failed' }); }
      }
    } catch {
      console.error('push_claim_failed', { error: 'claim_query_failed' });
    } finally { this.running = false; }
  }

  private async dispatch(alert: PendingAlert): Promise<Outcome> {
    const prefs = await this.db.preferences(alert.userId);
    if (!mayPush(prefs, alert.type, alert.severity, new Date())) return 'suppressed';
    // The inbox keeps every alert; Free only limits which safety type reaches the lock screen.
    if (!withinFreeSafetyLimit(prefs, alert.type) && !await this.entitlements.can(alert.userId, 'unlimitedSafetyAlerts')) {
      return 'suppressed';
    }
    const devices = await this.db.devices(alert.userId);
    if (!devices.length) return 'no_devices';
    let sent = 0;
    for (const device of devices) {
      try {
        const result = await this.senders[device.platform].send(device.pushToken, inLanguage(alert, device.language ?? 'ko'));
        if (result === 'sent') sent++;
        if (result === 'invalid') await this.db.remove(alert.userId, device.id, device.registration);
        if (result === 'failed') console.error('push_device_failed', { alertId: alert.id, deviceId: device.id, error: 'provider_rejected' });
      } catch {
        // Transport and database errors can contain private URLs or tokens.
        console.error('push_device_failed', { alertId: alert.id, deviceId: device.id, error: 'delivery_failed' });
      }
    }
    return sent === devices.length ? 'sent' : sent > 0 ? 'partial' : 'failed';
  }
}
