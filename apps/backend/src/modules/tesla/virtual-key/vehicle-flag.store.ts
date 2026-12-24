import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { TeslaOAuthError } from '../oauth/tesla-oauth.service';
import { POSTGRES_POOL, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';

export interface VehicleFlagStore {
  markVirtualKeyPaired(vehicleId: string): Promise<void>;
  markTelemetryEnabled(vehicleId: string): Promise<void>;
  /** What the config Tesla just accepted asks for. */
  markLocationInConfig(vehicleId: string, included: boolean): Promise<void>;
  isPaired(vehicleId: string): boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class MemoryVehicleFlagStore implements VehicleFlagStore {
  readonly paired = new Set<string>();
  readonly telemetry = new Set<string>();
  readonly location = new Map<string, boolean>();

  async markVirtualKeyPaired(vehicleId: string): Promise<void> {
    this.paired.add(vehicleId);
  }

  async markTelemetryEnabled(vehicleId: string): Promise<void> {
    this.telemetry.add(vehicleId);
  }

  async markLocationInConfig(vehicleId: string, included: boolean): Promise<void> {
    this.location.set(vehicleId, included);
  }

  isPaired(vehicleId: string): boolean {
    return this.paired.has(vehicleId);
  }
}

@Injectable()
export class NestVehicleFlagStore implements VehicleFlagStore {
  private readonly memory = new MemoryVehicleFlagStore();

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(POSTGRES_POOL) private readonly pool: Pool | null,
  ) {}

  async markVirtualKeyPaired(vehicleId: string): Promise<void> {
    this.memory.paired.add(vehicleId);
    await this.update(vehicleId, 'virtual_key_paired');
  }

  async markTelemetryEnabled(vehicleId: string): Promise<void> {
    this.memory.telemetry.add(vehicleId);
    await this.update(vehicleId, 'telemetry_enabled');
  }

  async markLocationInConfig(vehicleId: string, included: boolean): Promise<void> {
    await this.update(vehicleId, 'telemetry_has_location', included);
  }

  isPaired(vehicleId: string): boolean {
    return this.memory.isPaired(vehicleId);
  }

  private async update(vehicleId: string, column: 'virtual_key_paired' | 'telemetry_enabled' | 'telemetry_has_location', value = true): Promise<void> {
    if (this.config.persistence !== 'postgres' || !this.pool) return;
    if (!UUID_RE.test(vehicleId)) return;
    try {
      await this.pool.query(`UPDATE vehicles SET ${column} = $2 WHERE id = $1`, [vehicleId, value]);
    } catch {
      throw new TeslaOAuthError('onboarding_persist_failed', 500);
    }
  }
}
