import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import type { Pool } from 'pg';
import { DatabaseModule } from '../../database/database.module';
import { POSTGRES_POOL } from '../../database/database.tokens';
import type { HttpTransport } from '../tesla/http/http-transport';
import { TeslaModule } from '../tesla/tesla.module';
import { HTTP_TRANSPORT } from '../tesla/tesla.tokens';
import { AutomationController } from './automation.controller';
import { AutomationEngine } from './automation-engine.service';
import { AutomationEvaluatorService } from './automation-evaluator.service';
import { AUTOMATION_STORE, InMemoryAutomationStore, PostgresAutomationStore } from './automation.repository';
import { AutomationWorker } from './automation.worker';
import { MET_NORWAY_USER_AGENT, MetNorwayWeatherProvider, WEATHER_PROVIDER } from './weather-provider';

@Module({
  imports: [SubscriptionsModule, DatabaseModule, TeslaModule],
  controllers: [AutomationController],
  providers: [
    {
      provide: AUTOMATION_STORE,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => pool ? new PostgresAutomationStore(pool) : new InMemoryAutomationStore(),
    },
    {
      provide: WEATHER_PROVIDER,
      inject: [HTTP_TRANSPORT],
      useFactory: (transport: HttpTransport) =>
        new MetNorwayWeatherProvider(
          transport,
          process.env.AUTOMATION_WEATHER_ENABLED?.trim().toLowerCase() === 'true',
          process.env.AUTOMATION_WEATHER_USER_AGENT?.trim() || MET_NORWAY_USER_AGENT,
        ),
    },
    AutomationEvaluatorService,
    AutomationEngine,
    AutomationWorker,
  ],
})
export class AutomationModule {}
