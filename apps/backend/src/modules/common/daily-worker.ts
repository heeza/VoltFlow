import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { koreanDay } from '../warranty/warranty';
import { errorCode } from './log-error';

const CHECK_MS = 10 * 60_000;
/** Nothing these find is urgent, so it comes in the daytime. */
const FROM_HOUR = 10;
const TO_HOUR = 20;

/** Runs `sweep` once a Korean day. Reads the database only. */
export abstract class DailyWorker implements OnModuleInit, OnModuleDestroy {
  protected abstract readonly failure: string;
  protected abstract sweep(nowIso: string): Promise<unknown>;
  private timer: NodeJS.Timeout | null = null;
  private doneOn: string | null = null;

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
      await this.sweep(nowIso);
    } catch (error) {
      this.doneOn = before;
      console.error(this.failure, { error: errorCode(error) });
    }
  }
}
