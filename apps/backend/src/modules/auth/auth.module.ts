import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../database/database.tokens';
import { AUTH_CONFIG, loadAuthConfig } from './auth.config';
import { AuthGuard } from './auth.guard';
import { NoDatabaseVehicleAccess, PostgresVehicleAccess, VEHICLE_ACCESS, type VehicleAccess } from './vehicle-access';
import { VehicleOwnerGuard } from './vehicle-owner.guard';

@Module({
  providers: [
    { provide: AUTH_CONFIG, useFactory: () => loadAuthConfig(process.env) },
    {
      provide: VEHICLE_ACCESS,
      inject: [POSTGRES_POOL],
      useFactory: (pool: Pool | null): VehicleAccess =>
        pool ? new PostgresVehicleAccess(pool) : new NoDatabaseVehicleAccess(process.env.NODE_ENV !== 'production'),
    },
    // Order matters: global guards run in registration order, so the owner check sees `request.user`.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: VehicleOwnerGuard },
  ],
  exports: [AUTH_CONFIG, VEHICLE_ACCESS],
})
export class AuthModule {}
