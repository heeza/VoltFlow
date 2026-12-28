import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { NotificationsModule } from '../notifications/notifications.module';
import { TeslaModule } from '../tesla/tesla.module';
import { InsuranceController } from './insurance.controller';
import { InsuranceService } from './insurance.service';
import { InsuranceWorker } from './insurance.worker';
import { InMemoryInsuranceStore, INSURANCE_STORE, PostgresInsuranceStore } from './insurance.store';

@Module({
  imports: [NotificationsModule, TeslaModule],
  controllers: [InsuranceController],
  providers: [
    {
      provide: INSURANCE_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => (pool ? new PostgresInsuranceStore(pool) : new InMemoryInsuranceStore()),
    },
    InsuranceService,
    InsuranceWorker,
  ],
})
export class InsuranceModule {}
