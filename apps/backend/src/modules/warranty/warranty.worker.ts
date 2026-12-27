import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { errorCode } from '../common/log-error';
import { koreanDay } from './warranty';
import { WarrantyService } from './warranty.service';

const CHECK_MS = 10 * 60_000;
/** Nothing here is urgent, so it comes in the daytime. */
const FROM_HOUR = 10;
const TO_HOUR = 20;

/** Once a day: faults that keep coming back, warranties about to end, repairs that drag on. Reads the database only. */
@Injectable()
export class WarrantyWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private doneOn: string | null = null;

  constructor(private readonly warranty: WarrantyService) {}

  onModuleInit(): void {
    // One switch for everything that writes safety alerts.
    if (process.env.SAFETY_ALERT_WORKER_ENABLED?.trim().toLowerCase() !== 'true') return;
    this.timer = setInterval(() => void this.tick(new Date().toISOString()), CHECK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(nowIso: string): Promise<void> {
    const today = koreanDay(nowIso), hour = (new Date(nowIso).getUTCHours() + 9) % 24;
    if (this.doneOn === today || hour < FROM_HOUR || hour >= TO_HOUR) return;
    const before = this.doneOn;
    this.doneOn = today;
    try {
      await this.warranty.sweep(nowIso);
    } catch (error) {
      this.doneOn = before;
      console.error('warranty_sweep_failed', { error: errorCode(error) });
    }
  }
}
