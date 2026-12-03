import { Inject, Injectable } from '@nestjs/common';
import { createClient, type RedisClientType } from 'redis';
import { TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';
import type { VehicleStateCache } from './telemetry-ingestion.service';
import { vehicleStateCacheKey, type VehicleCacheSnapshot } from './telemetry.types';

@Injectable()
export class RedisVehicleStateCache implements VehicleStateCache {
  private client: RedisClientType | null = null;

  constructor(@Inject(TESLA_CONFIG) private readonly config: TeslaConfig) {}

  async get(vehicleRef: string): Promise<VehicleCacheSnapshot | null> {
    if (!this.config.redisUrl) return null;
    try {
      const client = await this.connect();
      const raw = await client.get(vehicleStateCacheKey(vehicleRef));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as VehicleCacheSnapshot;
      return parsed?.vehicleId ? parsed : null;
    } catch {
      return null;
    }
  }

  async set(vehicleRef: string, snapshot: VehicleCacheSnapshot): Promise<void> {
    if (!this.config.redisUrl) return;
    try {
      const client = await this.connect();
      await client.set(vehicleStateCacheKey(vehicleRef), JSON.stringify(snapshot));
    } catch {
      console.error('vehicle_state_cache_write_failed');
    }
  }

  private async connect(): Promise<RedisClientType> {
    if (this.client?.isOpen) return this.client;
    const client = createClient({ url: this.config.redisUrl! });
    client.on('error', () => undefined);
    await client.connect();
    this.client = client;
    return client;
  }
}
