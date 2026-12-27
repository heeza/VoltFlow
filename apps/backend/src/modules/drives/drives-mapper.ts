/** Minimum distance for a Wh/km figure: below this, rounding noise dominates. */
export const MIN_EFFICIENCY_DISTANCE_KM = 0.5;
/** The car reports whole percents, so under this a single drive's figure could be off by half or more. */
export const MIN_EFFICIENCY_SOC_USED = 3;

export interface DriveRow {
  id: string;
  startedAt: string;
  endedAt: string | null;
  distanceKm: number | null;
  startSoc: number | null;
  endSoc: number | null;
  avgOutsideTempC: number | null;
  startLat: number | null;
  startLng: number | null;
  endLat: number | null;
  endLng: number | null;
  batteryCapacityKwh: number | null;
}

export interface DriveItem {
  id: string;
  startedAt: string;
  endedAt: string | null;
  distanceKm: number | null;
  durationMin: number | null;
  startSoc: number | null;
  endSoc: number | null;
  socUsed: number | null;
  energyUsedKwh: number | null;
  efficiencyWhPerKm: number | null;
  avgOutsideTempC: number | null;
  startLat: number | null;
  startLng: number | null;
  endLat: number | null;
  endLng: number | null;
}

export interface DriveSummaryRow {
  driveCount: number;
  totalDistanceKm: number;
  totalEnergyKwh: number;
  efficiencyDistanceKm: number;
  efficiencyEnergyKwh: number;
}

export interface DriveSummary {
  driveCount: number;
  totalDistanceKm: number;
  totalEnergyKwh: number;
  /** Distance-weighted: total Wh over the km of drives that have a usable figure. */
  avgEfficiencyWhPerKm: number | null;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function socUsed(row: DriveRow): number | null {
  return row.startSoc == null || row.endSoc == null ? null : row.startSoc - row.endSoc;
}

/**
 * shortcut: energy is derived from SOC x nominal capacity instead of the stored
 * drives.energy_used_kwh, which the telemetry pipeline does not fill yet. Use the
 * stored value once the ingestion worker reports per-drive energy.
 */
export function energyUsedKwh(row: DriveRow): number | null {
  const used = socUsed(row);
  return used == null || row.batteryCapacityKwh == null ? null : round((used / 100) * row.batteryCapacityKwh, 3);
}

export function efficiencyWhPerKm(distanceKm: number | null, energyKwh: number | null): number | null {
  if (distanceKm == null || energyKwh == null || distanceKm < MIN_EFFICIENCY_DISTANCE_KM) return null;
  return round((energyKwh * 1000) / distanceKm, 1);
}

export function durationMin(startedAt: string, endedAt: string | null): number | null {
  if (!endedAt) return null;
  const minutes = (Date.parse(endedAt) - Date.parse(startedAt)) / 60_000;
  return Number.isFinite(minutes) ? round(Math.max(minutes, 0), 1) : null;
}

export function toDriveItem(row: DriveRow): DriveItem {
  const energy = energyUsedKwh(row);
  const used = socUsed(row);
  return {
    id: row.id,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    distanceKm: row.distanceKm,
    durationMin: durationMin(row.startedAt, row.endedAt),
    startSoc: row.startSoc,
    endSoc: row.endSoc,
    socUsed: used,
    energyUsedKwh: energy,
    efficiencyWhPerKm: used != null && used >= MIN_EFFICIENCY_SOC_USED ? efficiencyWhPerKm(row.distanceKm, energy) : null,
    avgOutsideTempC: row.avgOutsideTempC,
    startLat: row.startLat,
    startLng: row.startLng,
    endLat: row.endLat,
    endLng: row.endLng,
  };
}

export function toDriveSummary(row: DriveSummaryRow): DriveSummary {
  return {
    driveCount: row.driveCount,
    totalDistanceKm: round(row.totalDistanceKm, 2),
    totalEnergyKwh: round(row.totalEnergyKwh, 3),
    avgEfficiencyWhPerKm: efficiencyWhPerKm(row.efficiencyDistanceKm, row.efficiencyEnergyKwh),
  };
}
