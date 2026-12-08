import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { errorMessage, SafetyAlertService } from './safety-alert.service';

const DEFAULT_INTERVAL_MS = 60_000;

function isEnabled(): boolean {
  return process.env.SAFETY_ALERT_WORKER_ENABLED?.trim().toLowerCase() === 'true';
}

function intervalMs(): number {
  const raw = Number(process.env.SAFETY_ALERT_INTERVAL_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_INTERVAL_MS;
}

/**
 * Polls stored telemetry for phantom drain and, during the reminder hour, unplugged
 * vehicles at home. Polling keeps it correct across restarts; dedupe keys make
 * repeated ticks idempotent.
 */
@Injectable()
export class SafetyAlertWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly alerts: SafetyAlertService) {}

  onModuleInit(): void {
    if (!isEnabled()) return;
    this.timer = setInterval(() => void this.tick(), intervalMs());
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.alerts.sweep(new Date().toISOString());
    } catch (error) {
      console.error('safety_alert_sweep_failed', { error: errorMessage(error) });
    } finally {
      this.running = false;
    }
  }
}
