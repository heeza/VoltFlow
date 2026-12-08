import { HttpException } from '@nestjs/common';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 86_400_000;

export const MAX_RANGE_DAYS = 366;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

function bad(error: string): HttpException {
  return new HttpException({ error }, 400);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function parseVehicleId(raw: string): string {
  if (!isUuid(raw)) throw new HttpException({ error: 'vehicle_not_found' }, 404);
  return raw;
}

export function parseDriveId(raw: string): string {
  if (!isUuid(raw)) throw bad('invalid_drive_id');
  return raw;
}

export interface DateRange {
  from: string | null;
  to: string | null;
}

function parseIsoDate(raw: unknown, field: 'from' | 'to'): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string' || Number.isNaN(Date.parse(raw))) throw bad(`invalid_${field}`);
  return new Date(raw).toISOString();
}

/** Inclusive ISO date range, at most MAX_RANGE_DAYS wide. Both ends are optional. */
export function parseDateRange(from: unknown, to: unknown): DateRange {
  const range = { from: parseIsoDate(from, 'from'), to: parseIsoDate(to, 'to') };
  if (range.from && range.to) {
    const span = Date.parse(range.to) - Date.parse(range.from);
    if (span < 0) throw bad('invalid_date_range');
    if (span > MAX_RANGE_DAYS * DAY_MS) throw bad('date_range_too_large');
  }
  return range;
}

export function parseLimit(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_LIMIT;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) throw bad('invalid_limit');
  return value;
}

/** Opaque keyset cursor over (started_at, id). */
export function encodeCursor(startedAt: string, id: string): string {
  return Buffer.from(`${startedAt}|${id}`, 'utf8').toString('base64url');
}

export function decodeCursor(raw: unknown): { startedAt: string; id: string } | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') throw bad('invalid_cursor');
  const [startedAt, id, ...rest] = Buffer.from(raw, 'base64url').toString('utf8').split('|');
  if (rest.length > 0 || !startedAt || !isUuid(id) || Number.isNaN(Date.parse(startedAt))) {
    throw bad('invalid_cursor');
  }
  return { startedAt: new Date(startedAt).toISOString(), id };
}
