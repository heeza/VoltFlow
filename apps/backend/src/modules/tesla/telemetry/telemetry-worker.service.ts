import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';
import { TelemetryIngestionService } from './telemetry-ingestion.service';

@Injectable()
export class TelemetryWorkerService implements OnModuleInit, OnModuleDestroy {
  private stopping = false;
  private loop: Promise<void> | null = null;

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    private readonly ingestion: TelemetryIngestionService,
  ) {}

  onModuleInit(): void {
    if (!this.config.telemetryWorkerEnabled) return;
    this.loop = this.run();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    await this.loop;
  }

  private async run(): Promise<void> {
    const { runRedisTelemetryLoop } = await import('./redis-telemetry');
    while (!this.stopping) {
      try {
        await runRedisTelemetryLoop({
          config: this.config,
          ingestion: this.ingestion,
          stopped: () => this.stopping,
        });
      } catch {
        console.error('telemetry_worker_retry');
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }
}
