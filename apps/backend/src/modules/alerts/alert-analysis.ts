import { invalid } from './alert-input';
import { PHANTOM_DRAIN_ALERT_TYPE, UNPLUGGED_REMINDER_ALERT_TYPE } from './safety-alerts';

export const DEFAULT_ANALYSIS_DAYS = 90;
export const MAX_ANALYSIS_DAYS = 365;
/** shortcut: alerts are deduped per park/day, so a year is a few hundred rows; aggregate in SQL if this cap is hit. */
export const MAX_ANALYSIS_ROWS = 10_000;
const KST_OFFSET_MS = 9 * 3_600_000;

/** One alert as the analysis needs it; drain fields come from PHANTOM_DRAIN metadata. */
export interface AlertAnalysisRow {
  type: string;
  createdAt: string;
  ratePctPerHour: number | null;
  dropPct: number | null;
}

export interface AlertAnalysis {
  days: number;
  from: string;
  to: string;
  totals: Record<string, number>;
  /** KST months, oldest first; only months with at least one alert. */
  monthly: Array<{ month: string; counts: Record<string, number> }>;
  phantomDrain: {
    count: number;
    avgRatePctPerHour: number | null;
    maxRatePctPerHour: number | null;
    totalDropPct: number;
  };
  unpluggedReminder: { count: number };
  lastByType: Record<string, string>;
  truncated: boolean;
}

export function parseAnalysisDays(raw: unknown): number {
  if (raw === undefined || raw === '') return DEFAULT_ANALYSIS_DAYS;
  if (typeof raw !== 'string' || !/^\d{1,3}$/.test(raw)) invalid('days');
  const days = Number(raw);
  if (days < 1 || days > MAX_ANALYSIS_DAYS) invalid('days');
  return days;
}

function kstMonth(iso: string): string {
  return new Date(Date.parse(iso) + KST_OFFSET_MS).toISOString().slice(0, 7);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function bump(counts: Record<string, number>, key: string): Record<string, number> {
  return { ...counts, [key]: (counts[key] ?? 0) + 1 };
}

function drainStats(rows: AlertAnalysisRow[]): AlertAnalysis['phantomDrain'] {
  const drains = rows.filter((row) => row.type === PHANTOM_DRAIN_ALERT_TYPE);
  const rates = drains.map((row) => row.ratePctPerHour).filter((rate): rate is number => rate !== null);
  return {
    count: drains.length,
    avgRatePctPerHour: rates.length ? round1(rates.reduce((sum, rate) => sum + rate, 0) / rates.length) : null,
    maxRatePctPerHour: rates.length ? Math.max(...rates) : null,
    totalDropPct: round1(drains.reduce((sum, row) => sum + (row.dropPct ?? 0), 0)),
  };
}

/** Rows may arrive in any order. */
export function analyzeAlerts(rows: AlertAnalysisRow[], days: number, from: string, to: string): AlertAnalysis {
  const sorted = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let totals: Record<string, number> = {};
  const months = new Map<string, Record<string, number>>();
  const lastByType: Record<string, string> = {};
  for (const row of sorted) {
    totals = bump(totals, row.type);
    const month = kstMonth(row.createdAt);
    months.set(month, bump(months.get(month) ?? {}, row.type));
    lastByType[row.type] = row.createdAt;
  }
  return {
    days,
    from,
    to,
    totals,
    monthly: [...months].map(([month, counts]) => ({ month, counts })),
    phantomDrain: drainStats(sorted),
    unpluggedReminder: { count: totals[UNPLUGGED_REMINDER_ALERT_TYPE] ?? 0 },
    lastByType,
    truncated: rows.length >= MAX_ANALYSIS_ROWS,
  };
}
