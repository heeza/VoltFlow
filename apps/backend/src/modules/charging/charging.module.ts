import { Module } from '@nestjs/common';
import { LocationViewModule } from '../location-consent/location-view.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { LocationsModule } from '../locations/locations.module';
import { PublicDataModule } from '../public-data/public-data.module';
import { ChargeCostService } from './charge-cost.service';
import { ChargeSettlementWorker } from './charge-settlement.worker';
import { InMemoryChargeSettlementStore, PostgresChargeSettlementStore } from './charge-settlement.repository';
import { ChargeSettlementService } from './charge-settlement.service';
import { ChargeHistoryController, ChargeTariffController } from './charge-history.controller';
import { InMemoryChargeHistoryStore, PostgresChargeHistoryStore } from './charge-history.repository';
import { ChargeHistoryService } from './charge-history.service';
import { ChargeTariffService } from './charge-tariff.service';
import { ChargingController } from './charging.controller';
import { CHARGE_HISTORY_STORE, CHARGE_SETTLEMENT_STORE } from './charging.tokens';
import { KrChargingController } from './kr-charging.controller';
import { KrChargingProviderService } from './kr-charging-provider.service';

@Module({
  // LocationsModule is imported (not only registered in AppModule) because the manual
  // tariff correction saves a location preset through LocationsService.
  imports: [LocationViewModule, SubscriptionsModule, LocationsModule, PublicDataModule],
  controllers: [ChargingController, ChargeHistoryController, ChargeTariffController, KrChargingController],
  providers: [
    ChargeCostService,
    {
      provide: CHARGE_SETTLEMENT_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) =>
        pool ? new PostgresChargeSettlementStore(pool) : new InMemoryChargeSettlementStore(),
    },
    {
      provide: CHARGE_HISTORY_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) =>
        pool ? new PostgresChargeHistoryStore(pool) : new InMemoryChargeHistoryStore(),
    },
    ChargeSettlementService,
    ChargeSettlementWorker,
    ChargeHistoryService,
    ChargeTariffService,
    KrChargingProviderService,
  ],
  exports: [ChargeCostService, ChargeSettlementService],
})
export class ChargingModule {}
