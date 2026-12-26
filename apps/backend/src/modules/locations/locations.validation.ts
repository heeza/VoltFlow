import { HttpException } from '@nestjs/common';
import { isUuid } from '../common/values';

export const LOCATION_TYPES = ['HOME', 'WORK', 'CUSTOM'] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export const MAX_LOCATION_NAME_LENGTH = 40;
export const MIN_RADIUS_METERS = 50;
export const MAX_RADIUS_METERS = 500;
export const DEFAULT_RADIUS_METERS = 150;
export const MIN_CUSTOM_PRICE_KRW = 1;
export const MAX_CUSTOM_PRICE_KRW = 2000;

/** A row of `user_saved_locations` as the API exposes it. */
export interface SavedLocation {
  id: string;
  name: string;
  locationType: LocationType;
  lat: number;
  lng: number;
  radiusMeters: number;
  providerId: string | null;
  customPriceKrw: number | null;
  useTouTariff: boolean;
  /** False where parking too long in a charging bay is not fined: a house, or a complex under 100 homes. */
  chargingLimitApplies: boolean;
}

export interface SavedLocationInput {
  name: string;
  locationType: LocationType;
  lat: number;
  lng: number;
  radiusMeters: number;
  providerId: string | null;
  customPriceKrw: number | null;
  useTouTariff: boolean;
  chargingLimitApplies: boolean;
}

/** Every field optional: only the keys present in the request body are validated and applied. */
export type SavedLocationPatch = Partial<SavedLocationInput>;

function bad(error: string): HttpException {
  return new HttpException({ error }, 400);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseLocationName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (name.length < 1 || name.length > MAX_LOCATION_NAME_LENGTH) throw bad('invalid_location_name');
  return name;
}

export function parseLocationType(value: unknown): LocationType {
  if (typeof value !== 'string' || !(LOCATION_TYPES as readonly string[]).includes(value)) {
    throw bad('invalid_location_type');
  }
  return value as LocationType;
}

function parseCoordinate(value: unknown, limit: number, error: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > limit) throw bad(error);
  return value;
}

export function parseRadius(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < MIN_RADIUS_METERS || value > MAX_RADIUS_METERS) {
    throw bad('invalid_radius_meters');
  }
  return value;
}

function parseProviderId(value: unknown): string | null {
  if (value === null) return null;
  if (!isUuid(value)) throw bad('invalid_provider_id');
  return value;
}

function parseCustomPrice(value: unknown): number | null {
  if (value === null) return null;
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < MIN_CUSTOM_PRICE_KRW ||
    value > MAX_CUSTOM_PRICE_KRW
  ) {
    throw bad('invalid_custom_price_krw');
  }
  return value;
}

function parseFlag(value: unknown, error: string): boolean {
  if (typeof value !== 'boolean') throw bad(error);
  return value;
}

/**
 * Validate a create (`partial = false`) or patch (`partial = true`) body by hand.
 * A patch must carry at least one known field so a typo cannot look like a success.
 */
export function parseLocationBody(body: unknown, partial: boolean): SavedLocationInput | SavedLocationPatch {
  const raw = isRecord(body) ? body : {};
  const out: SavedLocationPatch = {};
  // A patch that moves the point must carry both coordinates: one alone cannot rebuild the geography.
  if (partial && 'lat' in raw !== 'lng' in raw) throw bad('incomplete_coordinates');

  // Optional fields are only parsed when the body carries them; the required ones are
  // checked below so a create without them fails as a whole.
  if ('name' in raw) out.name = parseLocationName(raw.name);
  if ('locationType' in raw) out.locationType = parseLocationType(raw.locationType);
  if ('lat' in raw) out.lat = parseCoordinate(raw.lat, 90, 'invalid_latitude');
  if ('lng' in raw) out.lng = parseCoordinate(raw.lng, 180, 'invalid_longitude');
  if ('radiusMeters' in raw) out.radiusMeters = parseRadius(raw.radiusMeters);
  if ('providerId' in raw) out.providerId = parseProviderId(raw.providerId ?? null);
  if ('customPriceKrw' in raw) out.customPriceKrw = parseCustomPrice(raw.customPriceKrw ?? null);
  if ('useTouTariff' in raw) out.useTouTariff = parseFlag(raw.useTouTariff, 'invalid_use_tou_tariff');
  if ('chargingLimitApplies' in raw) {
    out.chargingLimitApplies = parseFlag(raw.chargingLimitApplies, 'invalid_charging_limit_applies');
  }

  if (partial) {
    if (Object.keys(out).length === 0) throw bad('empty_location_patch');
    return out;
  }
  if (out.name === undefined || out.locationType === undefined || out.lat === undefined || out.lng === undefined) {
    throw bad('missing_location_fields');
  }
  return {
    name: out.name,
    locationType: out.locationType,
    lat: out.lat,
    lng: out.lng,
    radiusMeters: out.radiusMeters ?? DEFAULT_RADIUS_METERS,
    providerId: out.providerId ?? null,
    customPriceKrw: out.customPriceKrw ?? null,
    useTouTariff: out.useTouTariff ?? true,
    chargingLimitApplies: out.chargingLimitApplies ?? true,
  };
}
