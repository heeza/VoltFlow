import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { AutomationEngine } from './automation-engine.service';

@Injectable()
export class AutomationWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly engine: AutomationEngine) {}

  onModuleInit(): void {
    if (process.env.AUTOMATION_WORKER_ENABLED?.trim().toLowerCase() !== 'true') return;
    this.timer = setInterval(() => void this.tick(), 60_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.engine.evaluate();
    } catch {
      console.error('automation_sweep_failed', { error: 'enabled_rules_query_failed' });
    } finally {
      this.running = false;
    }
  }
}
