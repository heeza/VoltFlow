import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { ChargeCostService } from './charge-cost.service';
import { ChargeSettlementWorker } from './charge-settlement.worker';
import { InMemoryChargeSettlementStore, PostgresChargeSettlementStore } from './charge-settlement.repository';
import { ChargeSettlementService } from './charge-settlement.service';
import { ChargingController } from './charging.controller';
import { CHARGE_SETTLEMENT_STORE } from './charging.tokens';

@Module({
  controllers: [ChargingController],
  providers: [
    ChargeCostService,
    {
      provide: CHARGE_SETTLEMENT_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) =>
        pool ? new PostgresChargeSettlementStore(pool) : new InMemoryChargeSettlementStore(),
    },
    ChargeSettlementService,
    ChargeSettlementWorker,
  ],
  exports: [ChargeCostService, ChargeSettlementService],
})
export class ChargingModule {}
