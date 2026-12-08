import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { InMemoryNotificationStore, NOTIFICATIONS, PUSH_SENDERS } from './notification.store';
import { PostgresNotificationStore } from './postgres-notification.store';
import { NotificationsController } from './notifications.controller';
import { ApnsSender, FcmSender } from './push-senders';
import { PushDispatchWorker } from './push-dispatch.worker';

@Module({
  controllers: [NotificationsController],
  providers: [
    { provide: NOTIFICATIONS, inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => pool ? new PostgresNotificationStore(pool) : new InMemoryNotificationStore() },
    { provide: PUSH_SENDERS, useFactory: () => ({ android: new FcmSender(), ios: new ApnsSender() }) },
    PushDispatchWorker,
  ],
})
export class NotificationsModule {}
