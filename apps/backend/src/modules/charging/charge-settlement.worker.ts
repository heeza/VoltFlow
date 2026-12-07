import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ChargeSettlementService } from './charge-settlement.service';

const DEFAULT_INTERVAL_MS = 5_000;

function isEnabled(): boolean {
  return process.env.CHARGE_SETTLEMENT_WORKER_ENABLED?.trim().toLowerCase() === 'true';
}

function intervalMs(): number {
  const raw = Number(process.env.CHARGE_SETTLEMENT_INTERVAL_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_INTERVAL_MS;
}

/**
 * Sweeps finished charges that still have no settlement. Polling instead of an
 * in-band event keeps the worker correct across restarts and outages: a charge
 * that completed while nothing was listening is still settled on the next tick.
 */
@Injectable()
export class ChargeSettlementWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly settlement: ChargeSettlementService) {}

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
      await this.settlement.settlePending();
    } catch {
      console.error('charge_settlement_sweep_failed');
    } finally {
      this.running = false;
    }
  }
}
