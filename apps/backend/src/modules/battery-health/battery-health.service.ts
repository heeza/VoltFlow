import { Inject, Injectable } from '@nestjs/common';
import { ENTITLEMENTS } from '../subscriptions/entitlements';
import { EntitlementService } from '../subscriptions/entitlement.service';
import type { BatteryHealthStore, SnapshotRow, VehicleSohTarget } from './battery-health.repository';
import { BATTERY_HEALTH_STORE } from './battery-health.tokens';
import {
  cohortSizeBucket,
  ESTIMATE_WINDOW_DAYS,
  estimateSoh,
  rangeBasedFullRangeKm,
  resolveNominalCapacityKwh,
} from './soh-estimator';

/** shortcut: one batch per run; page through vehicles once the fleet outgrows it. */
const VEHICLE_BATCH_SIZE = 500;
const KST_OFFSET_MS = 9 * 3_600_000;
const DAY_MS = 86_400_000;

export interface BatteryHealthRunSummary {
  recordedDate: string;
  written: number;
  skipped: number;
  failed: number;
  percentileRows: number;
}

export interface BatteryHealthPoint {
  date: string;
  odometerKm: number | null;
  estimatedCapacityKwh: number | null;
  sohPercent: number | null;
  peerPercentile: number | null;
}

export interface BatteryHealthLatest extends BatteryHealthPoint {
  cohortSizeBucket: string | null;
  rangeBasedFullRangeKm: number | null;
}

export interface BatteryHealthResponse {
  latest: BatteryHealthLatest | null;
  series: BatteryHealthPoint[] | null;
  upgradeRequired?: true;
}

/** KST calendar date (YYYY-MM-DD) of an instant. */
export function kstDate(iso: string): string {
  return new Date(Date.parse(iso) + KST_OFFSET_MS).toISOString().slice(0, 10);
}

@Injectable()
export class BatteryHealthService {
  constructor(
    @Inject(BATTERY_HEALTH_STORE) private readonly store: BatteryHealthStore,
    private readonly entitlements: EntitlementService,
  ) {}

  /** Writes one snapshot per vehicle for the KST day of `nowIso`, then ranks the day's cohorts. */
  async runDaily(nowIso: string): Promise<BatteryHealthRunSummary> {
    const recordedDate = kstDate(nowIso);
    const sinceIso = new Date(Date.parse(nowIso) - ESTIMATE_WINDOW_DAYS * DAY_MS).toISOString();
    const summary: BatteryHealthRunSummary = { recordedDate, written: 0, skipped: 0, failed: 0, percentileRows: 0 };
    for (const vehicle of await this.store.loadVehicles(VEHICLE_BATCH_SIZE)) {
      try {
        const snapshot = await this.buildSnapshot(vehicle, recordedDate, sinceIso);
        if (!snapshot) {
          summary.skipped += 1;
          continue;
        }
        await this.store.upsertSnapshot(snapshot);
        summary.written += 1;
      } catch (error) {
        summary.failed += 1;
        console.error('battery_health_snapshot_failed', { vehicleId: vehicle.vehicleId, error: errorMessage(error) });
      }
    }
    summary.percentileRows = await this.store.updatePeerPercentiles(recordedDate);
    return summary;
  }

  private async buildSnapshot(vehicle: VehicleSohTarget, recordedDate: string, sinceIso: string) {
    if (vehicle.odometerKm == null) return null;
    const nominal = resolveNominalCapacityKwh(vehicle.batteryCapacityKwh, vehicle.modelCode, vehicle.trimBadging);
    const estimate = estimateSoh(await this.store.loadRecentCharges(vehicle.vehicleId, sinceIso), nominal);
    if (!estimate) return null;
    return {
      vehicleId: vehicle.vehicleId,
      recordedDate,
      odometerKm: vehicle.odometerKm,
      estimatedCapacityKwh: estimate.usableCapacityKwh,
      sohPercent: estimate.sohPercent,
      rangeBasedFullRangeKm: rangeBasedFullRangeKm(await this.store.loadRangeSamples(vehicle.vehicleId, sinceIso)),
    };
  }

  async getHealth(userId: string, vehicleId: string, days: number, nowIso: string): Promise<BatteryHealthResponse> {
    const { batteryHealthTrend, batteryHealthPercentile } = ENTITLEMENTS[await this.entitlements.planFor(userId)];
    const sinceDate = batteryHealthTrend ? kstDate(new Date(Date.parse(nowIso) - days * DAY_MS).toISOString()) : null;
    const rows = await this.store.loadSnapshots(vehicleId, sinceDate, batteryHealthTrend ? null : 1);
    const latest = rows.at(-1);
    return {
      latest: latest ? toLatest(latest, batteryHealthPercentile) : null,
      series: batteryHealthTrend ? rows.map((row) => toPoint(row, batteryHealthPercentile)) : null,
      ...(!batteryHealthTrend || !batteryHealthPercentile ? { upgradeRequired: true } : {}),
    };
  }
}

function toPoint(row: SnapshotRow, withPercentile: boolean): BatteryHealthPoint {
  return {
    date: row.recordedDate,
    odometerKm: row.odometerKm,
    estimatedCapacityKwh: row.estimatedCapacityKwh,
    sohPercent: row.sohPercent,
    peerPercentile: withPercentile ? row.peerPercentile : null,
  };
}

function toLatest(row: SnapshotRow, withPercentile: boolean): BatteryHealthLatest {
  return {
    ...toPoint(row, withPercentile),
    cohortSizeBucket: withPercentile ? cohortSizeBucket(row.peerCohortSize) : null,
    rangeBasedFullRangeKm: row.rangeBasedFullRangeKm,
  };
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
