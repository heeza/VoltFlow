import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { SAFETY_ALERT_STORE } from './alerts.tokens';
import { InMemorySafetyAlertStore, PostgresSafetyAlertStore } from './safety-alert.repository';
import { SafetyAlertService } from './safety-alert.service';
import { SafetyAlertWorker } from './safety-alert.worker';

@Module({
  providers: [
    {
      provide: SAFETY_ALERT_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => (pool ? new PostgresSafetyAlertStore(pool) : new InMemorySafetyAlertStore()),
    },
    SafetyAlertService,
    SafetyAlertWorker,
  ],
  exports: [SafetyAlertService],
})
export class AlertsModule {}
