/** Minimum SOC swing of a charge session usable for a capacity estimate (docs/04 §2.2). */
export const MIN_SOC_DELTA = 20;
/** Cold weather makes the BMS report a temporarily smaller pack, so those charges are dropped. */
export const MIN_OUTSIDE_TEMP_C = 10;
/** Median window for the capacity estimate. */
export const ESTIMATE_WINDOW_DAYS = 30;
/** Below this SOC the ideal range reading is too coarse to scale to a full pack. */
export const MIN_RANGE_SAMPLE_SOC = 20;

export interface ChargeEstimateInput {
  startSoc: number | null;
  endSoc: number | null;
  energyAddedKwh: number | null;
  avgOutsideTempC: number | null;
}

export interface RangeSample {
  batteryLevel: number | null;
  idealRangeKm: number | null;
}

export interface SohEstimate {
  usableCapacityKwh: number;
  sohPercent: number;
  nominalCapacityKwh: number;
  sampleCount: number;
}

/**
 * Approximations of the Korean-market packs, used only when vehicles.battery_capacity_kwh
 * is unknown. They are rounded nameplate figures, not per-VIN data: replace them with a
 * per-model table once Tesla or the owner supplies the real pack size. The model alone is not
 * enough: judging a Long Range pack by the Standard Range size would report over 120% health.
 */
export const NOMINAL_CAPACITY_KWH_BY_MODEL: Record<string, number> = {
  '3:SR': 60,
  '3:LR': 78,
  '3:P': 82,
  'Y:SR': 60,
  'Y:LR': 78,
  'Y:P': 82,
};

/** Models sold in Korea with one pack only, so the trim is not needed. Press reports of the 2026 certification. */
const SINGLE_PACK_KWH_BY_MODEL: Record<string, number> = { 'Y L': 88.2 };

export function resolveNominalCapacityKwh(
  vehicleCapacityKwh: number | null,
  modelCode: string | null,
  trimBadging: string | null,
): number | null {
  if (vehicleCapacityKwh != null && vehicleCapacityKwh > 0) return vehicleCapacityKwh;
  const model = modelCode?.trim().toUpperCase() ?? '';
  const trim = trimBadging?.trim().toUpperCase() ?? '';
  return SINGLE_PACK_KWH_BY_MODEL[model] ?? NOMINAL_CAPACITY_KWH_BY_MODEL[`${model}:${trim}`] ?? null;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** kWh the pack took per 100% of SOC, or null when the session cannot be trusted. */
export function usableCapacityFromCharge(charge: ChargeEstimateInput): number | null {
  const delta = charge.startSoc == null || charge.endSoc == null ? null : charge.endSoc - charge.startSoc;
  if (delta == null || delta < MIN_SOC_DELTA) return null;
  if (charge.energyAddedKwh == null || charge.energyAddedKwh <= 0) return null;
  if (charge.avgOutsideTempC != null && charge.avgOutsideTempC < MIN_OUTSIDE_TEMP_C) return null;
  return charge.energyAddedKwh / (delta / 100);
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Median usable capacity of the charges inside the window (the caller passes only the
 * last ESTIMATE_WINDOW_DAYS) and the SOH against the nominal pack size.
 */
export function estimateSoh(charges: ChargeEstimateInput[], nominalCapacityKwh: number | null): SohEstimate | null {
  if (nominalCapacityKwh == null || nominalCapacityKwh <= 0) return null;
  const estimates = charges
    .map(usableCapacityFromCharge)
    .filter((value): value is number => value !== null);
  const usableCapacityKwh = median(estimates);
  if (usableCapacityKwh == null) return null;
  return {
    usableCapacityKwh: round(usableCapacityKwh, 2),
    sohPercent: round((usableCapacityKwh / nominalCapacityKwh) * 100, 2),
    nominalCapacityKwh,
    sampleCount: estimates.length,
  };
}

/**
 * Secondary indicator (docs/04 §2.2): what a full pack would show on the ideal range
 * display, from IdealBatteryRange / BatteryLevel. It is a distance, not a kWh figure,
 * so it is reported on its own and never mixed into the capacity estimate.
 */
export function rangeBasedFullRangeKm(samples: RangeSample[]): number | null {
  const scaled = samples
    .filter(
      (sample): sample is { batteryLevel: number; idealRangeKm: number } =>
        sample.batteryLevel != null &&
        sample.idealRangeKm != null &&
        sample.batteryLevel >= MIN_RANGE_SAMPLE_SOC &&
        sample.idealRangeKm > 0,
    )
    .map((sample) => (sample.idealRangeKm / sample.batteryLevel) * 100);
  const value = median(scaled);
  return value == null ? null : round(value, 2);
}

/** Cohorts below this size get no percentile at all (anonymity). */
export const MIN_COHORT_SIZE = 5;

/** Bucketed so the exact size of a small cohort is never exposed. */
export function cohortSizeBucket(size: number | null): string | null {
  if (size == null) return null;
  if (size < MIN_COHORT_SIZE) return '<5';
  if (size < 10) return '5-9';
  if (size < 50) return '10-49';
  return '50+';
}
