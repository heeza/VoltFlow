import type { Pool } from 'pg';

export const VEHICLE_ACCESS = Symbol('VEHICLE_ACCESS');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const VEHICLE_OWNED_BY_USER_SQL = `
SELECT 1
FROM vehicles v
JOIN tesla_accounts a ON a.id = v.tesla_account_id
WHERE v.id = $1 AND a.user_id = $2
LIMIT 1
`.trim();

/** Does this VoltFlow user own this vehicle (through one of their Tesla accounts)? */
export interface VehicleAccess {
  isOwner(userId: string, vehicleId: string): Promise<boolean>;
}

export class PostgresVehicleAccess implements VehicleAccess {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async isOwner(userId: string, vehicleId: string): Promise<boolean> {
    // Both columns are UUIDs: anything else cannot match and must not reach the query.
    if (!UUID_RE.test(vehicleId) || !UUID_RE.test(userId)) return false;
    const result = await this.pool.query(VEHICLE_OWNED_BY_USER_SQL, [vehicleId, userId]);
    return result.rows.length > 0;
  }
}

/**
 * Without Postgres there is no ownership data. Development scaffolding (memory
 * persistence) may run every route; production refuses instead of guessing.
 */
export class NoDatabaseVehicleAccess implements VehicleAccess {
  constructor(private readonly allowAll: boolean) {}

  async isOwner(): Promise<boolean> {
    if (this.allowAll) return true;
    throw new VehicleAccessUnavailableError();
  }
}

/** Test double: grants exactly the (user, vehicle) pairs it was given. */
export class InMemoryVehicleAccess implements VehicleAccess {
  private readonly owned = new Set<string>();

  grant(userId: string, vehicleId: string): this {
    this.owned.add(`${userId}|${vehicleId}`);
    return this;
  }

  async isOwner(userId: string, vehicleId: string): Promise<boolean> {
    return this.owned.has(`${userId}|${vehicleId}`);
  }
}

export class VehicleAccessUnavailableError extends Error {
  constructor() {
    super('vehicle_access_unavailable');
  }
}
