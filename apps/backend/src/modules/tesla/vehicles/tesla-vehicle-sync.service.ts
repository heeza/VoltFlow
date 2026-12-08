import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { decryptToken } from '../crypto/token-cipher';
import type { HttpTransport } from '../http/http-transport';
import type { TeslaAccountRepository } from '../oauth/tesla-account.repository';
import { HTTP_TRANSPORT, POSTGRES_POOL, TESLA_ACCOUNT_REPOSITORY, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';

export const VEHICLES_LIST_PATH = '/api/1/vehicles';

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
const MAX_DISPLAY_NAME = 64;

/**
 * Tesla returned this VIN for this account's token, so the account has access to it now.
 * A resold car moves to its new owner's account.
 */
export const UPSERT_SYNCED_VEHICLE_SQL = `
INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, display_name)
VALUES ($1, $2, $3, $4)
ON CONFLICT (vin) DO UPDATE SET
  tesla_account_id = EXCLUDED.tesla_account_id,
  tesla_vehicle_id = EXCLUDED.tesla_vehicle_id,
  display_name = COALESCE(EXCLUDED.display_name, vehicles.display_name)
RETURNING id
`.trim();

export const LIST_USER_TESLA_ACCOUNTS_SQL = 'SELECT id FROM tesla_accounts WHERE user_id = $1 ORDER BY created_at ASC';

export interface TeslaListedVehicle {
  vin: string;
  teslaVehicleId: string;
  displayName: string | null;
}

export type VehicleSyncResult =
  | { attempted: true; synced: number; vehicleIds: string[] }
  | { attempted: false; reason: 'live_tesla_api_disabled' | 'postgres_required' | 'tesla_account_not_found' | 'token_encryption_key_missing' }
  | { attempted: true; synced: 0; vehicleIds: []; reason: 'tesla_token_expired' | 'tesla_request_failed' | 'tesla_rejected' };

/** Parse `GET /api/1/vehicles`. Rows without a valid VIN or numeric id are skipped, never guessed. */
export function parseVehicleList(raw: string): TeslaListedVehicle[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const rows = (parsed as { response?: unknown })?.response;
  if (!Array.isArray(rows)) return [];
  const vehicles: TeslaListedVehicle[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const vin = typeof record.vin === 'string' ? record.vin.toUpperCase() : '';
    const id = record.vehicle_id ?? record.id;
    const teslaVehicleId = typeof id === 'number' || typeof id === 'string' ? String(id) : '';
    if (!VIN_RE.test(vin) || !/^\d{1,20}$/.test(teslaVehicleId)) continue;
    const name = typeof record.display_name === 'string' ? record.display_name.trim().slice(0, MAX_DISPLAY_NAME) : '';
    vehicles.push({ vin, teslaVehicleId, displayName: name || null });
  }
  return vehicles;
}

/** Copies the Tesla account's vehicle list into `vehicles` so ownership and dispatch can find it. */
@Injectable()
export class TeslaVehicleSyncService {
  clock: () => number = () => Date.now();

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransport,
    @Inject(TESLA_ACCOUNT_REPOSITORY) private readonly accounts: TeslaAccountRepository,
    @Inject(POSTGRES_POOL) private readonly pool: Pool | null,
  ) {}

  async syncUser(userId: string): Promise<VehicleSyncResult[]> {
    if (!this.pool) return [{ attempted: false, reason: 'postgres_required' }];
    const owned = await this.pool.query(LIST_USER_TESLA_ACCOUNTS_SQL, [userId]);
    const results: VehicleSyncResult[] = [];
    for (const row of owned.rows) results.push(await this.syncAccount(String(row.id)));
    return results;
  }

  async syncAccount(accountId: string): Promise<VehicleSyncResult> {
    if (!this.config.fleetApiEnabled) return { attempted: false, reason: 'live_tesla_api_disabled' };
    if (!this.pool) return { attempted: false, reason: 'postgres_required' };
    if (!this.config.tokenEncryptionKey) return { attempted: false, reason: 'token_encryption_key_missing' };
    const account = await this.accounts.findById(accountId);
    if (!account) return { attempted: false, reason: 'tesla_account_not_found' };
    if (account.tokenExpiresAt.getTime() <= this.clock()) {
      return { attempted: true, synced: 0, vehicleIds: [], reason: 'tesla_token_expired' };
    }

    let response;
    try {
      response = await this.transport.request({
        url: `${this.config.fleetApiBaseUrl}${VEHICLES_LIST_PATH}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${decryptToken(account.accessTokenEnc, this.config.tokenEncryptionKey)}` },
      });
    } catch {
      return { attempted: true, synced: 0, vehicleIds: [], reason: 'tesla_request_failed' };
    }
    if (response.status < 200 || response.status >= 300) {
      return { attempted: true, synced: 0, vehicleIds: [], reason: 'tesla_rejected' };
    }

    const vehicleIds: string[] = [];
    for (const vehicle of parseVehicleList(response.body)) {
      const saved = await this.pool.query(UPSERT_SYNCED_VEHICLE_SQL, [
        accountId,
        vehicle.vin,
        vehicle.teslaVehicleId,
        vehicle.displayName,
      ]);
      vehicleIds.push(String(saved.rows[0].id));
    }
    return { attempted: true, synced: vehicleIds.length, vehicleIds };
  }
}
