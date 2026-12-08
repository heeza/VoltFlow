import type { HourlyChargeSlice, TariffBand } from './charge-cost.service';
import type { EnergySample } from './charge-settlement.types';

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * Placeholder national averages, used only when no saved location, station or
 * Supercharger tariff matches. Every settlement that uses them is flagged
 * `needsReview` and is meant to be replaced by the 공공데이터 sync.
 */
// 환경부 public member price (ev.or.kr, checked 2026-12-08) and Tesla Korea Supercharger (339).
export const FALLBACK_PRICE_KRW: Record<'AC_SLOW' | 'DC_FAST' | 'SUPERCHARGER', number> = {
  AC_SLOW: 295,
  DC_FAST: 348.4,
  SUPERCHARGER: 339,
};

/** KST hour (0-23) of an ISO timestamp, or null when the timestamp is unusable. */
export function kstHour(iso: string): number | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + KST_OFFSET_MS).getUTCHours();
}

/** KST calendar date (YYYY-MM-DD) of an ISO timestamp. */
export function kstDate(iso: string): string {
  const ms = Date.parse(iso);
  const shifted = Number.isFinite(ms) ? new Date(ms + KST_OFFSET_MS) : new Date();
  return shifted.toISOString().slice(0, 10);
}

/**
 * KEPCO-style TOU seasons: 여름 6~8월, 겨울 10~2월, 봄·가을 3~5월·9월.
 */
export function seasonForKstDate(iso: string): 'SUMMER' | 'WINTER' | 'SPRING_AUTUMN' {
  const month = Number(kstDate(iso).slice(5, 7));
  if (month >= 6 && month <= 8) return 'SUMMER';
  if (month === 10 || month === 11 || month === 12 || month <= 2) return 'WINTER';
  return 'SPRING_AUTUMN';
}

export interface HourlySliceResult {
  slices: HourlyChargeSlice[];
  energyFromSamples: number;
  /** A cumulative counter that went backwards; the hour split is then unreliable. */
  resetDetected: boolean;
}

/**
 * Rebuild per-hour energy from cumulative `charge_energy_added_kwh` readings.
 * The first usable reading is the baseline, so energy charged before telemetry
 * started is not counted here; callers reconcile that with the session total.
 */
export function buildHourlySlices(samples: EnergySample[]): HourlySliceResult {
  const ordered = samples
    .filter((sample) => kstHour(sample.ts) !== null)
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));

  const byHour = new Map<number, number>();
  let previous: number | null = null;
  let energyFromSamples = 0;
  let resetDetected = false;

  for (const sample of ordered) {
    const value = sample.chargeEnergyAddedKwh;
    if (value == null || !Number.isFinite(value)) continue;
    if (previous == null) {
      previous = value;
      continue;
    }
    if (value < previous) {
      resetDetected = true;
      previous = value;
      continue;
    }
    const delta = value - previous;
    previous = value;
    if (delta <= 0) continue;
    const hour = kstHour(sample.ts);
    if (hour === null) continue;
    byHour.set(hour, (byHour.get(hour) ?? 0) + delta);
    energyFromSamples += delta;
  }

  const slices = [...byHour.entries()]
    .map(([hourKst, energyAddedKwh]) => ({ hourKst, energyAddedKwh: round(energyAddedKwh, 4) }))
    .sort((a, b) => a.hourKst - b.hourKst);

  return { slices, energyFromSamples: round(energyFromSamples, 4), resetDetected };
}

/**
 * Scale hourly slices so they add up to the energy the car reported for the
 * session. Telemetry gaps otherwise understate the bill.
 */
export function scaleSlices(slices: HourlyChargeSlice[], targetKwh: number): HourlyChargeSlice[] {
  const total = slices.reduce((sum, slice) => sum + slice.energyAddedKwh, 0);
  if (targetKwh <= 0 || total <= 0) return slices;
  const factor = targetKwh / total;
  return slices.map((slice) => ({ hourKst: slice.hourKst, energyAddedKwh: round(slice.energyAddedKwh * factor, 4) }));
}

export function flatBand(pricePerKwh: number): TariffBand[] {
  return [{ touBand: 'FLAT', startHour: 0, endHour: 24, pricePerKwh }];
}

/** Keep the most recent row per TOU band when a provider has several effective dates. */
export function pickLatestBands(rows: TariffBand[]): TariffBand[] {
  const byBand = new Map<string, TariffBand>();
  for (const row of rows) {
    const key = `${row.touBand}:${row.startHour}-${row.endHour}`;
    if (!byBand.has(key)) byBand.set(key, row);
  }
  return [...byBand.values()];
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
