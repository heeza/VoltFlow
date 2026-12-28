import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { TeslaOAuthError } from '../oauth/tesla-oauth.service';
import type { TelemetryMode } from '../fleet/fleet-telemetry-config';
import { POSTGRES_POOL, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';

export interface VehicleFlagStore {
  markVirtualKeyPaired(vehicleId: string): Promise<void>;
  markTelemetryEnabled(vehicleId: string): Promise<void>;
  /** What the config Tesla just accepted asks for. */
  markConfigAccepted(vehicleId: string, mode: TelemetryMode, locationIncluded: boolean, destinationIncluded: boolean): Promise<void>;
  markConfigFailed(vehicleId: string): Promise<void>;
  isPaired(vehicleId: string): boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class MemoryVehicleFlagStore implements VehicleFlagStore {
  readonly paired = new Set<string>();
  readonly telemetry = new Set<string>();
  readonly location = new Map<string, boolean>();
  readonly mode = new Map<string, TelemetryMode>();

  async markVirtualKeyPaired(vehicleId: string): Promise<void> {
    this.paired.add(vehicleId);
  }

  async markTelemetryEnabled(vehicleId: string): Promise<void> {
    this.telemetry.add(vehicleId);
  }

  async markConfigAccepted(vehicleId: string, mode: TelemetryMode, locationIncluded: boolean, destinationIncluded: boolean): Promise<void> {
    this.mode.set(vehicleId, mode);
    this.location.set(vehicleId, locationIncluded);
  }

  async markConfigFailed(): Promise<void> {}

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

  async markConfigAccepted(vehicleId: string, mode: TelemetryMode, locationIncluded: boolean, destinationIncluded: boolean): Promise<void> {
    await this.run(
      'UPDATE vehicles SET telemetry_mode = $2, telemetry_has_location = $3, telemetry_has_destination = $4, telemetry_config_failed_at = NULL WHERE id = $1',
      [vehicleId, mode, locationIncluded, destinationIncluded],
    );
  }

  async markConfigFailed(vehicleId: string): Promise<void> {
    await this.run('UPDATE vehicles SET telemetry_config_failed_at = now() WHERE id = $1', [vehicleId]);
  }

  isPaired(vehicleId: string): boolean {
    return this.memory.isPaired(vehicleId);
  }

  private async update(vehicleId: string, column: 'virtual_key_paired' | 'telemetry_enabled'): Promise<void> {
    await this.run(`UPDATE vehicles SET ${column} = TRUE WHERE id = $1`, [vehicleId]);
  }

  private async run(sql: string, values: [vehicleId: string, ...rest: unknown[]]): Promise<void> {
    if (this.config.persistence !== 'postgres' || !this.pool) return;
    if (!UUID_RE.test(values[0])) return;
    try {
      await this.pool.query(sql, values);
    } catch {
      throw new TeslaOAuthError('onboarding_persist_failed', 500);
    }
  }
}
