import { HttpException } from '@nestjs/common';
import { isUuid } from '../common/values';
import {
  parseLocationName,
  parseLocationType,
  parseRadius,
  type LocationType,
} from '../locations/locations.validation';
import type { ChargeCursor, ChargeListQuery } from './charge-history.types';

export const DEFAULT_CHARGE_LIMIT = 20;
export const MAX_CHARGE_LIMIT = 100;
export const MIN_UNIT_PRICE_KRW = 1;
export const MAX_UNIT_PRICE_KRW = 2000;

export interface TariffOverrideInput {
  unitPriceKrw: number | null;
  providerId: string | null;
  preset: { name: string; locationType: LocationType; radiusMeters: number } | null;
}

function bad(error: string): HttpException {
  return new HttpException({ error }, 400);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * `YYYY-MM-DD` is read as a KST calendar day, anything else as an absolute instant.
 * `endOfDay` makes a date-only upper bound inclusive.
 */
function parseBound(value: unknown, error: string, endOfDay: boolean): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw bad(error);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const raw = dateOnly ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00'}+09:00` : value;
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) throw bad(error);
  return new Date(ms).toISOString();
}

export function encodeCursor(cursor: ChargeCursor): string {
  return Buffer.from(`${cursor.endedAt}|${cursor.chargeId}`, 'utf8').toString('base64url');
}

export function decodeCursor(value: unknown): ChargeCursor | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw bad('invalid_cursor');
  const [endedAt, chargeId, ...rest] = Buffer.from(value, 'base64url').toString('utf8').split('|');
  if (rest.length > 0 || !endedAt || !isUuid(chargeId) || !Number.isFinite(Date.parse(endedAt))) {
    throw bad('invalid_cursor');
  }
  const normalized = new Date(endedAt).toISOString();
  const hasMicros = /\.\d{6}Z$/.test(endedAt) && endedAt.startsWith(normalized.slice(0, -1));
  return { endedAt: hasMicros ? endedAt : normalized, chargeId };
}

export function parseChargeListQuery(vehicleId: string, query: Record<string, unknown>): ChargeListQuery {
  const rawLimit = query.limit;
  const limit = rawLimit === undefined || rawLimit === '' ? DEFAULT_CHARGE_LIMIT : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_CHARGE_LIMIT) throw bad('invalid_limit');

  const fromIso = parseBound(query.from, 'invalid_from', false);
  const toIso = parseBound(query.to, 'invalid_to', true);
  if (fromIso && toIso && Date.parse(fromIso) > Date.parse(toIso)) throw bad('invalid_range');

  return { vehicleId, fromIso, toIso, limit, cursor: decodeCursor(query.cursor) };
}

/** KST month boundaries as UTC instants: [first day 00:00 KST, first day of the next month 00:00 KST). */
export function parseMonthParam(value: unknown): { month: string; fromIso: string; toIso: string } {
  const month = typeof value === 'string' ? value : '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw bad('invalid_month');
  const [year, monthNumber] = month.split('-').map(Number);
  const nextYear = monthNumber === 12 ? year + 1 : year;
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;
  const to = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+09:00`;
  return {
    month,
    fromIso: new Date(`${month}-01T00:00:00+09:00`).toISOString(),
    toIso: new Date(to).toISOString(),
  };
}

function parseUnitPrice(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < MIN_UNIT_PRICE_KRW ||
    value > MAX_UNIT_PRICE_KRW
  ) {
    throw bad('invalid_unit_price_krw');
  }
  return value;
}

function parsePreset(value: unknown): TariffOverrideInput['preset'] {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) throw bad('invalid_preset');
  return {
    name: parseLocationName(value.name),
    locationType: parseLocationType(value.locationType),
    radiusMeters: parseRadius(value.radiusMeters),
  };
}

/** Exactly one of `unitPriceKrw` / `providerId` decides what the charge is re-billed with. */
export function parseTariffOverrideBody(body: unknown): TariffOverrideInput {
  const raw = isRecord(body) ? body : {};
  const hasPrice = raw.unitPriceKrw !== undefined && raw.unitPriceKrw !== null;
  const hasProvider = raw.providerId !== undefined && raw.providerId !== null;
  if (hasPrice === hasProvider) throw bad('invalid_tariff_override');

  return {
    unitPriceKrw: hasPrice ? parseUnitPrice(raw.unitPriceKrw) : null,
    providerId: hasProvider ? parseProviderIdValue(raw.providerId) : null,
    preset: parsePreset(raw.savePresetForLocation),
  };
}

function parseProviderIdValue(value: unknown): string {
  if (!isUuid(value)) throw bad('invalid_provider_id');
  return value;
}
