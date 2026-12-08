import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { BatteryHealthService, errorMessage, kstDate } from './battery-health.service';

const DEFAULT_INTERVAL_MS = 3_600_000;

function isEnabled(): boolean {
  return process.env.BATTERY_HEALTH_WORKER_ENABLED?.trim().toLowerCase() === 'true';
}

function intervalMs(): number {
  const raw = Number(process.env.BATTERY_HEALTH_INTERVAL_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_INTERVAL_MS;
}

/**
 * Polls hourly and runs once per KST day. The daily write is an upsert on
 * (vehicle_id, recorded_date), so a restart that re-runs the same day is harmless.
 */
@Injectable()
export class BatteryHealthWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private lastRunDate: string | null = null;

  constructor(private readonly batteryHealth: BatteryHealthService) {}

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
    const today = kstDate(new Date().toISOString());
    if (today === this.lastRunDate) return;
    this.running = true;
    try {
      await this.batteryHealth.runDaily(new Date().toISOString());
      this.lastRunDate = today;
    } catch (error) {
      console.error('battery_health_daily_run_failed', { error: errorMessage(error) });
    } finally {
      this.running = false;
    }
  }
}
