import { Module } from '@nestjs/common';
import type { Pool } from 'pg';
import { DatabaseModule } from '../../database/database.module';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { AuthModule } from '../auth/auth.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AccountController } from './account.controller';
import { ACCOUNT_EXPORT_STORE, PostgresAccountExportStore } from './account-export.store';
import { PROVIDER_HTTP, ProviderFetchHttpTransport } from './provider-http';
import { SocialAuthController, SocialRateLimiter } from './social-auth.controller';
import { SocialIdentityService } from './social-identity.service';
import { loadSocialConfig, SOCIAL_CONFIG } from './social.config';
import { SocialSessionService } from './social-session.service';
import { PostgresUsersStore, USERS_STORE } from './users.store';

@Module({
  imports: [DatabaseModule, AuthModule, SubscriptionsModule],
  controllers: [SocialAuthController, AccountController],
  providers: [
    { provide: PROVIDER_HTTP, useClass: ProviderFetchHttpTransport },
    { provide: SOCIAL_CONFIG, useFactory: () => loadSocialConfig(process.env) },
    { provide: USERS_STORE, inject: [POSTGRES_POOL], useFactory: (pool: Pool | null) => new PostgresUsersStore(pool) },
    {
      provide: ACCOUNT_EXPORT_STORE, inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null) => new PostgresAccountExportStore(pool),
    },
    SocialIdentityService,
    SocialRateLimiter,
    SocialSessionService,
  ],
})
export class UsersModule {}
