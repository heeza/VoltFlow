import { randomUUID } from 'crypto';
import type { Pool } from 'pg';
import { toBoolean, toNumber, toText } from '../common/values';
import {
  buildUpdateLocationStatement,
  COUNT_HOME_LOCATIONS_SQL,
  DELETE_OWNED_LOCATION_SQL,
  FIND_OWNED_LOCATION_SQL,
  INSERT_LOCATION_SQL,
  LIST_LOCATIONS_SQL,
  PROVIDER_EXISTS_SQL,
} from './locations-sql';
import type { LocationType, SavedLocation, SavedLocationInput, SavedLocationPatch } from './locations.validation';

export interface SavedLocationStore {
  listByUser(userId: string): Promise<SavedLocation[]>;
  findOwned(userId: string, locationId: string): Promise<SavedLocation | null>;
  /** HOME rows of this user, ignoring `excludeLocationId` when given. */
  countHome(userId: string, excludeLocationId: string | null): Promise<number>;
  providerExists(providerId: string): Promise<boolean>;
  create(userId: string, input: SavedLocationInput): Promise<SavedLocation>;
  update(userId: string, locationId: string, patch: SavedLocationPatch): Promise<SavedLocation | null>;
  /** False when the row does not exist or belongs to someone else. */
  deleteOwned(userId: string, locationId: string): Promise<boolean>;
}

/** A location that still has charges pointing at it cannot be deleted. */
export class LocationInUseError extends Error {
  constructor() {
    super('location_in_use');
  }
}

export function isHomeLocationConflict(error: unknown): boolean {
  const postgresError = error as { code?: string; constraint?: string } | null;
  return postgresError?.code === '23505' && postgresError.constraint === 'uq_user_locations_home';
}

/** Test double. Seed `rows` and `owners` directly; ids are assigned on create. */
export class InMemorySavedLocationStore implements SavedLocationStore {
  readonly rows = new Map<string, SavedLocation>();
  readonly owners = new Map<string, string>();
  readonly providers = new Set<string>();

  async listByUser(userId: string): Promise<SavedLocation[]> {
    return [...this.rows.values()].filter((row) => this.owners.get(row.id) === userId).map((row) => ({ ...row }));
  }

  async findOwned(userId: string, locationId: string): Promise<SavedLocation | null> {
    const row = this.owners.get(locationId) === userId ? this.rows.get(locationId) : undefined;
    return row ? { ...row } : null;
  }

  async countHome(userId: string, excludeLocationId: string | null): Promise<number> {
    return [...this.rows.values()].filter(
      (row) => this.owners.get(row.id) === userId && row.locationType === 'HOME' && row.id !== excludeLocationId,
    ).length;
  }

  async providerExists(providerId: string): Promise<boolean> {
    return this.providers.has(providerId);
  }

  async create(userId: string, input: SavedLocationInput): Promise<SavedLocation> {
    const row: SavedLocation = { id: randomUUID(), ...input };
    this.rows.set(row.id, row);
    this.owners.set(row.id, userId);
    return { ...row };
  }

  async update(userId: string, locationId: string, patch: SavedLocationPatch): Promise<SavedLocation | null> {
    const row = this.owners.get(locationId) === userId ? this.rows.get(locationId) : undefined;
    if (!row) return null;
    Object.assign(row, patch);
    return { ...row };
  }

  async deleteOwned(userId: string, locationId: string): Promise<boolean> {
    if (this.owners.get(locationId) !== userId) return false;
    this.rows.delete(locationId);
    this.owners.delete(locationId);
    return true;
  }
}

function toLocation(row: Record<string, unknown>): SavedLocation | null {
  const id = toText(row.id);
  const lat = toNumber(row.lat);
  const lng = toNumber(row.lng);
  if (!id || lat == null || lng == null) return null;
  return {
    id,
    name: toText(row.name) ?? '',
    locationType: (toText(row.location_type) ?? 'CUSTOM') as LocationType,
    lat,
    lng,
    radiusMeters: toNumber(row.radius_meters) ?? 0,
    providerId: toText(row.provider_id),
    customPriceKrw: toNumber(row.custom_price_krw),
    useTouTariff: toBoolean(row.use_tou_tariff) ?? true,
    chargingLimitApplies: toBoolean(row.charging_limit_applies) ?? true,
  };
}

export class PostgresSavedLocationStore implements SavedLocationStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async listByUser(userId: string): Promise<SavedLocation[]> {
    const result = await this.pool.query(LIST_LOCATIONS_SQL, [userId]);
    return result.rows.map(toLocation).filter((row): row is SavedLocation => row !== null);
  }

  async findOwned(userId: string, locationId: string): Promise<SavedLocation | null> {
    const result = await this.pool.query(FIND_OWNED_LOCATION_SQL, [userId, locationId]);
    return result.rows[0] ? toLocation(result.rows[0]) : null;
  }

  async countHome(userId: string, excludeLocationId: string | null): Promise<number> {
    const result = await this.pool.query(COUNT_HOME_LOCATIONS_SQL, [userId, excludeLocationId]);
    return toNumber(result.rows[0]?.home_count) ?? 0;
  }

  async providerExists(providerId: string): Promise<boolean> {
    const result = await this.pool.query(PROVIDER_EXISTS_SQL, [providerId]);
    return result.rows.length > 0;
  }

  async create(userId: string, input: SavedLocationInput): Promise<SavedLocation> {
    const result = await this.pool.query(INSERT_LOCATION_SQL, [
      userId,
      input.lng,
      input.lat,
      input.radiusMeters,
      input.name,
      input.locationType,
      input.providerId,
      input.customPriceKrw,
      input.useTouTariff,
      input.chargingLimitApplies,
    ]);
    const row = toLocation(result.rows[0]);
    if (!row) throw new Error('location_insert_failed');
    return row;
  }

  async update(userId: string, locationId: string, patch: SavedLocationPatch): Promise<SavedLocation | null> {
    const statement = buildUpdateLocationStatement(locationId, userId, patch as Record<string, unknown>);
    const result = await this.pool.query(statement.text, statement.values);
    return result.rows[0] ? toLocation(result.rows[0]) : null;
  }

  async deleteOwned(userId: string, locationId: string): Promise<boolean> {
    try {
      const result = await this.pool.query(DELETE_OWNED_LOCATION_SQL, [locationId, userId]);
      return (result.rowCount ?? 0) > 0;
    } catch (error) {
      // charges.matched_location_id still references this row.
      if ((error as { code?: string }).code === '23503') throw new LocationInUseError();
      throw error;
    }
  }
}
