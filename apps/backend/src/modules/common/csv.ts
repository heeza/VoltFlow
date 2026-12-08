import { HttpException } from '@nestjs/common';

export type CsvCell = string | number | boolean | null | undefined;

const DAY_MS = 86_400_000;
export const MAX_EXPORT_RANGE_DAYS = 366;
/** shortcut: exports are built in memory; stream with a cursor if a year of rows outgrows this cap. */
export const MAX_EXPORT_ROWS = 20_000;
const BOM = '﻿';
// Spreadsheet apps evaluate a cell that starts with one of these as a formula (OWASP CSV injection).
const FORMULA_START = /^[=+\-@\t\r]/;

/** Numbers stay numeric: only text can carry a formula, so a negative temperature is not prefixed. */
function cell(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string') return String(value);
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** RFC 4180 with CRLF and a UTF-8 BOM so Excel opens Korean text correctly. */
export function toCsv(header: string[], rows: CsvCell[][]): string {
  return BOM + [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

function parseBound(raw: unknown, field: 'from' | 'to'): Date | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string' || raw.length > 40 || Number.isNaN(Date.parse(raw))) {
    throw new HttpException({ error: `invalid_${field}` }, 400);
  }
  return new Date(raw);
}

/** Missing bounds default so the span is always capped: `to` = now, `from` = `to` minus 366 days. */
export function parseExportRange(rawFrom: unknown, rawTo: unknown, now = new Date()): { from: string; to: string } {
  const to = parseBound(rawTo, 'to') ?? now;
  const from = parseBound(rawFrom, 'from') ?? new Date(to.getTime() - MAX_EXPORT_RANGE_DAYS * DAY_MS);
  const span = to.getTime() - from.getTime();
  if (span < 0) throw new HttpException({ error: 'invalid_date_range' }, 400);
  if (span > MAX_EXPORT_RANGE_DAYS * DAY_MS) throw new HttpException({ error: 'date_range_too_large' }, 400);
  return { from: from.toISOString(), to: to.toISOString() };
}
