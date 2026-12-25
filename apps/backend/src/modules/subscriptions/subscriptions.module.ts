import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { DatabaseModule } from '../../database/database.module';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { TeslaModule } from '../tesla/tesla.module';
import { PROVIDER_HTTP, ProviderFetchHttpTransport } from '../users/provider-http';
import { EntitlementService } from './entitlement.service';
import { PurchaseVerificationService } from './purchase-verification.service';
import { loadPurchaseConfig, PURCHASE_CONFIG } from './purchase.config';
import { StoreNotificationsController } from './store-notifications.controller';
import { SubscriptionsController } from './subscriptions.controller';
import { PostgresSubscriptionsStore, SUBSCRIPTIONS_STORE } from './subscriptions.store';

@Module({
  imports: [DatabaseModule, TeslaModule],
  controllers: [SubscriptionsController, StoreNotificationsController],
  providers: [
    { provide: PROVIDER_HTTP, useClass: ProviderFetchHttpTransport },
    { provide: PURCHASE_CONFIG, useFactory: () => loadPurchaseConfig(process.env) },
    {
      provide: SUBSCRIPTIONS_STORE, inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => new PostgresSubscriptionsStore(pool),
    },
    EntitlementService,
    PurchaseVerificationService,
  ],
  exports: [EntitlementService],
})
export class SubscriptionsModule {}
