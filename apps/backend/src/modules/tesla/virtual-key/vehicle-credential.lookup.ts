import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { decryptToken, TokenCipherError } from '../crypto/token-cipher';
import { TeslaOAuthError } from '../oauth/tesla-oauth.service';
import { POSTGRES_POOL, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';

export interface SqlQuery {
  query(queryText: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
}

export interface VehicleDispatchCredentials {
  vehicleRef: string;
  accessToken: string;
  expiresAt: Date;
  locationAllowed: boolean;
  destinationWanted: boolean;
}

export interface VehicleCredentialLookup {
  findForDispatch(vehicleId: string, nowMs: number): Promise<VehicleDispatchCredentials | null | 'expired'>;
}

export const VEHICLE_DISPATCH_SQL = `
SELECT v.vin AS vehicle_ref, a.access_token_enc, a.token_expires_at, vehicle_location_allowed(v.id) AS location_allowed,
       vehicle_destination_wanted(v.id) AS destination_wanted
FROM vehicles v
INNER JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE v.id = $1
`.trim();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class MemoryVehicleCredentialLookup implements VehicleCredentialLookup {
  async findForDispatch(): Promise<null> {
    return null;
  }
}

export class PostgresVehicleCredentialLookup implements VehicleCredentialLookup {
  constructor(
    private readonly pool: SqlQuery,
    private readonly config: TeslaConfig,
  ) {}

  async findForDispatch(vehicleId: string, nowMs: number): Promise<VehicleDispatchCredentials | null | 'expired'> {
    if (!UUID_RE.test(vehicleId)) return null;
    let result;
    try {
      result = await this.pool.query(VEHICLE_DISPATCH_SQL, [vehicleId]);
    } catch {
      throw new TeslaOAuthError('vehicle_lookup_failed', 500);
    }
    const row = result.rows[0] as
      | { vehicle_ref?: unknown; access_token_enc?: unknown; token_expires_at?: unknown; location_allowed?: unknown; destination_wanted?: unknown }
      | undefined;
    if (!row || typeof row.vehicle_ref !== 'string' || !row.vehicle_ref) return null;
    const expiresAt = new Date(row.token_expires_at as string | Date);
    if (Number.isNaN(expiresAt.getTime())) throw new TeslaOAuthError('token_decrypt_failed', 500);
    if (expiresAt.getTime() <= nowMs) return 'expired';
    if (!this.config.tokenEncryptionKey) throw new TeslaOAuthError('token_encryption_key_missing', 503);
    try {
      const accessToken = decryptToken(asBuffer(row.access_token_enc), this.config.tokenEncryptionKey);
      return {
        vehicleRef: row.vehicle_ref, accessToken, expiresAt,
        locationAllowed: row.location_allowed === true, destinationWanted: row.destination_wanted === true,
      };
    } catch (error) {
      if (error instanceof TokenCipherError) throw new TeslaOAuthError(error.code, 500);
      throw new TeslaOAuthError('token_decrypt_failed', 500);
    }
  }
}

function asBuffer(value: unknown): Buffer {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  throw new TokenCipherError('token_ciphertext_invalid');
}

@Injectable()
export class NestVehicleCredentialLookup implements VehicleCredentialLookup {
  private readonly inner: VehicleCredentialLookup;

  constructor(
    @Inject(TESLA_CONFIG) config: TeslaConfig,
    @Inject(POSTGRES_POOL) pool: Pool | null,
  ) {
    this.inner =
      config.persistence === 'postgres' && pool
        ? new PostgresVehicleCredentialLookup(
            { query: (queryText, values) => pool.query(queryText, values) },
            config,
          )
        : new MemoryVehicleCredentialLookup();
  }

  findForDispatch(vehicleId: string, nowMs: number): Promise<VehicleDispatchCredentials | null | 'expired'> {
    return this.inner.findForDispatch(vehicleId, nowMs);
  }
}
