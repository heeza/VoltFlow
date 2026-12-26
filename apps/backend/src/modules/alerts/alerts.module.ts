import { Module } from '@nestjs/common';
import { LocationViewModule } from '../location-consent/location-view.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { SAFETY_ALERT_STORE } from './alerts.tokens';
import { AlertInboxController } from './alert-inbox.controller';
import { ALERT_INBOX, InMemoryAlertInbox, PostgresAlertInbox } from './alert-inbox.store';
import { ChargingBayController } from './charging-bay.controller';
import { InMemorySafetyAlertStore, PostgresSafetyAlertStore } from './safety-alert.repository';
import { SafetyAlertService } from './safety-alert.service';
import { SafetyAlertWorker } from './safety-alert.worker';

@Module({
  imports: [LocationViewModule, SubscriptionsModule],
  controllers: [AlertInboxController, ChargingBayController],
  providers: [
    {
      provide: ALERT_INBOX,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => pool ? new PostgresAlertInbox(pool) : new InMemoryAlertInbox(),
    },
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
