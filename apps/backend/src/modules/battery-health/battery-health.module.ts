import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { BatteryHealthController } from './battery-health.controller';
import { InMemoryBatteryHealthStore, PostgresBatteryHealthStore } from './battery-health.repository';
import { BatteryHealthService } from './battery-health.service';
import { BATTERY_HEALTH_STORE } from './battery-health.tokens';
import { BatteryHealthWorker } from './battery-health.worker';

@Module({
  imports: [SubscriptionsModule],
  controllers: [BatteryHealthController],
  providers: [
    {
      provide: BATTERY_HEALTH_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) =>
        pool ? new PostgresBatteryHealthStore(pool) : new InMemoryBatteryHealthStore(),
    },
    BatteryHealthService,
    BatteryHealthWorker,
  ],
  exports: [BatteryHealthService],
})
export class BatteryHealthModule {}
