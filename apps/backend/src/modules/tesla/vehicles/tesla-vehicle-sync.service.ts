import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { decryptToken } from '../crypto/token-cipher';
import type { HttpTransport } from '../http/http-transport';
import type { TeslaAccountRepository } from '../oauth/tesla-account.repository';
import { TeslaUsageService } from '../usage/tesla-usage.service';
import { HTTP_TRANSPORT, POSTGRES_POOL, TESLA_ACCOUNT_REPOSITORY, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';

export const VEHICLES_LIST_PATH = '/api/1/vehicles';

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
const MAX_DISPLAY_NAME = 64;

/**
 * A VIN held by another user's account is a resold car: retire that row before the new owner's
 * upsert so drives, charges, alerts, automations and keys stay with the previous owner.
 * The retired row keeps its history but no longer matches the VIN, so commands and telemetry
 * can no longer reach it; its rules are disabled and its keys revoked.
 */
export const RETIRE_FOREIGN_VEHICLE_SQL = `
WITH retired AS (
  UPDATE vehicles v SET vin = v.vin || '#retired:' || v.id
  FROM tesla_accounts previous, tesla_accounts incoming
  WHERE v.vin = $2 AND previous.id = v.tesla_account_id AND incoming.id = $1
    AND previous.user_id <> incoming.user_id
  RETURNING v.id
), rules AS (
  UPDATE automation_rules SET is_enabled = FALSE WHERE vehicle_id IN (SELECT id FROM retired) RETURNING id
)
UPDATE temporary_keys SET revoked_at = NOW()
WHERE vehicle_id IN (SELECT id FROM retired) AND revoked_at IS NULL
`.trim();

/** Tesla returned this VIN for this account's token; the same user re-linking keeps the row. */
export const UPSERT_SYNCED_VEHICLE_SQL = `
INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, display_name, model_code, model_year)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (vin) DO UPDATE SET
  tesla_account_id = EXCLUDED.tesla_account_id,
  tesla_vehicle_id = EXCLUDED.tesla_vehicle_id,
  display_name = COALESCE(EXCLUDED.display_name, vehicles.display_name),
  model_code = COALESCE(vehicles.model_code, EXCLUDED.model_code),
  model_year = COALESCE(EXCLUDED.model_year, vehicles.model_year)
RETURNING id
`.trim();

/**
 * A shared driver (access_type DRIVER) must never take a car from its owner: the row is only
 * created or refreshed when no other user holds the VIN.
 */
export const UPSERT_DRIVER_VEHICLE_SQL = `
INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, display_name, model_code, model_year)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (vin) DO UPDATE SET
  tesla_account_id = EXCLUDED.tesla_account_id,
  tesla_vehicle_id = EXCLUDED.tesla_vehicle_id,
  display_name = COALESCE(EXCLUDED.display_name, vehicles.display_name),
  model_code = COALESCE(vehicles.model_code, EXCLUDED.model_code),
  model_year = COALESCE(EXCLUDED.model_year, vehicles.model_year)
WHERE vehicles.tesla_account_id IN (
  SELECT id FROM tesla_accounts WHERE user_id = (SELECT user_id FROM tesla_accounts WHERE id = $1)
)
RETURNING id
`.trim();

export const LIST_USER_TESLA_ACCOUNTS_SQL = 'SELECT id FROM tesla_accounts WHERE user_id = $1 ORDER BY created_at ASC';

export interface TeslaListedVehicle {
  vin: string;
  teslaVehicleId: string;
  displayName: string | null;
  /** False only when Tesla says the account is not the owner (e.g. access_type DRIVER). */
  isOwner: boolean;
}

export type VehicleSyncResult =
  | { attempted: true; synced: number; vehicleIds: string[] }
  | { attempted: false; reason: 'live_tesla_api_disabled' | 'postgres_required' | 'tesla_account_not_found' | 'token_encryption_key_missing' | 'request_limit_reached' }
  | { attempted: true; synced: 0; vehicleIds: []; reason: 'tesla_token_expired' | 'tesla_request_failed' | 'tesla_rejected' };

/** Position 10 of a VIN: 2017 is H. I, O, Q, U, Z and 0 are never used. */
const VIN_YEARS = 'HJKLMNPRSTVWXY';

/**
 * Model (4th character) and model year (10th) of a Tesla VIN. The list API has neither. The trim is not in the VIN.
 * Seat restraints B (6th) is the six-seat Model Y L. Those sold in Korea carry C like any Y, so there the owner
 * says so (PUT /vehicles/:id/model) and a sync keeps the answer.
 */
export function decodeTeslaVin(vin: string): { modelCode: string | null; modelYear: number | null } {
  const year = VIN_YEARS.indexOf(vin[9]);
  const model = /^[S3XYC]$/.test(vin[3]) ? vin[3] : null;
  return {
    modelCode: model === 'Y' && vin[5] === 'B' ? 'Y L' : model,
    modelYear: year < 0 ? null : 2017 + year,
  };
}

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
    const accessType = typeof record.access_type === 'string' ? record.access_type.toUpperCase() : null;
    vehicles.push({ vin, teslaVehicleId, displayName: name || null, isOwner: accessType === null || accessType === 'OWNER' });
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
    private readonly usage: TeslaUsageService,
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

    if (!await this.usage.reserveRequest(account.userId)) return { attempted: false, reason: 'request_limit_reached' };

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
      const id = await this.saveVehicle(accountId, vehicle);
      if (id) vehicleIds.push(id);
    }
    return { attempted: true, synced: vehicleIds.length, vehicleIds };
  }

  /** Null when a shared driver lists a car another user owns. */
  private async saveVehicle(accountId: string, vehicle: TeslaListedVehicle): Promise<string | null> {
    const { modelCode, modelYear } = decodeTeslaVin(vehicle.vin);
    const params = [accountId, vehicle.vin, vehicle.teslaVehicleId, vehicle.displayName, modelCode, modelYear];
    if (!vehicle.isOwner) {
      const saved = await this.pool!.query(UPSERT_DRIVER_VEHICLE_SQL, params);
      return saved.rows[0] ? String(saved.rows[0].id) : null;
    }
    const client = await this.pool!.connect();
    try {
      await client.query('BEGIN');
      await client.query(RETIRE_FOREIGN_VEHICLE_SQL, [accountId, vehicle.vin]);
      const saved = await client.query(UPSERT_SYNCED_VEHICLE_SQL, params);
      await client.query('COMMIT');
      return String(saved.rows[0].id);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}
