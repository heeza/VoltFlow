import { Module } from '@nestjs/common';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { TeslaCommandService } from '../tesla/commands/tesla-command.service';
import { TeslaModule } from '../tesla/tesla.module';
import { TESLA_CONFIG, type TeslaConfig } from '../tesla/tesla.tokens';
import { TempKeyRateLimiter } from './temp-key-rate-limiter';
import { PublicTempKeysController, TempKeyPageController, TempKeysController } from './temp-keys.controller';
import { PostgresTempKeyStore } from './temp-keys.repository';
import { TempKeysService } from './temp-keys.service';

function loadPublicBaseUrl(raw: string | undefined): string {
  try {
    const url = new URL(raw?.trim() || 'https://api.voltflow.co.kr');
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password && !url.search && !url.hash) {
      return url.href.replace(/\/+$/, '');
    }
  } catch {
    // Report configuration errors without printing the configured URL.
  }
  throw new Error('TEMP_KEY_PUBLIC_BASE_URL must be an absolute HTTP(S) URL without credentials, a query or a fragment');
}

@Module({
  imports: [SubscriptionsModule, TeslaModule],
  controllers: [TempKeysController, PublicTempKeysController, TempKeyPageController],
  providers: [
    {
      provide: TempKeyRateLimiter,
      inject: [TESLA_CONFIG],
      useFactory: (config: TeslaConfig) => new TempKeyRateLimiter(config.redisUrl),
    },
    {
      provide: TempKeysService,
      inject: [POSTGRES_POOL, TeslaCommandService, TempKeyRateLimiter, EntitlementService],
      useFactory: (pool: Pool | null, tesla: TeslaCommandService, limiter: TempKeyRateLimiter, entitlements: EntitlementService) =>
        new TempKeysService(
          pool ? new PostgresTempKeyStore(pool) : null,
          tesla,
          limiter,
          loadPublicBaseUrl(process.env.TEMP_KEY_PUBLIC_BASE_URL),
          entitlements,
        ),
    },
  ],
})
export class TempKeysModule {}
