import { HttpException, Inject, Injectable } from '@nestjs/common';
import { MAX_EXPORT_ROWS, toCsv } from '../common/csv';
import { planLimitError } from '../subscriptions/plan-limit.error';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { toDriveItem, toDriveSummary, type DriveItem, type DriveSummary } from './drives-mapper';
import { encodeCursor } from './drives-query';
import type { DrivesStore, PathPoint } from './drives.repository';
import { DRIVES_STORE } from './drives.tokens';
import { encodePolyline } from './polyline';

/** Point budget for one drive's route (docs/04 §1: polyline per drive). */
export const MAX_PATH_POINTS = 500;

export interface DrivePage {
  items: DriveItem[];
  nextCursor: string | null;
  historyLimitedToDays?: number;
}

export interface DrivePath {
  driveId: string;
  points: Array<[number, number, string]>;
  polyline: string;
}

@Injectable()
export class DrivesService {
  constructor(
    @Inject(DRIVES_STORE) private readonly store: DrivesStore,
    private readonly entitlements: EntitlementService,
  ) {}

  async list(
    userId: string,
    vehicleId: string,
    range: { from: string | null; to: string | null },
    limit: number,
    cursor: { startedAt: string; id: string } | null,
  ): Promise<DrivePage> {
    const { from, ...historyLimit } = await this.entitlements.historyWindow(userId, 'driveHistoryDays', range.from);
    const rows = await this.store.listDrives({ vehicleId, from, to: range.to, cursor, limit: limit + 1 });
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      ...historyLimit,
      items: page.map(toDriveItem),
      nextCursor: rows.length > limit && last ? encodeCursor(last.startedAt, last.id) : null,
    };
  }

  async summarize(
    userId: string,
    vehicleId: string,
    range: { from: string | null; to: string | null },
  ): Promise<DriveSummary & { historyLimitedToDays?: number }> {
    const { from, ...historyLimit } = await this.entitlements.historyWindow(userId, 'driveHistoryDays', range.from);
    return { ...toDriveSummary(await this.store.summarizeDrives(vehicleId, from, range.to)), ...historyLimit };
  }

  /** 404 unless the drive belongs to this vehicle; the owner guard already checked the vehicle. */
  async path(userId: string, vehicleId: string, driveId: string): Promise<DrivePath> {
    const drive = await this.store.findDrive(vehicleId, driveId);
    if (!drive) throw new HttpException({ error: 'drive_not_found' }, 404);
    const { from, historyLimitedToDays } = await this.entitlements.historyWindow(userId, 'driveHistoryDays', null);
    if (historyLimitedToDays !== undefined && from && Date.parse(drive.startedAt) < Date.parse(from)) {
      throw planLimitError('driveHistoryDays', historyLimitedToDays);
    }
    const points = await this.store.loadPathPoints(vehicleId, driveId, MAX_PATH_POINTS);
    return { driveId, points: toTuplePoints(points), polyline: encodePolyline(points.map((p) => [p.lat, p.lng])) };
  }

  /** Pro only. `range` comes from parseExportRange, so both ends are set and at most 366 days apart. */
  async exportCsv(userId: string, vehicleId: string, range: { from: string; to: string }): Promise<string> {
    if (!(await this.entitlements.can(userId, 'csvExport'))) throw planLimitError('csvExport', 0);
    const rows = await this.store.listDrives({ vehicleId, ...range, cursor: null, limit: MAX_EXPORT_ROWS });
    return toCsv(DRIVE_CSV_HEADER, rows.map(toDriveItem).map((d) => [
      d.startedAt, d.endedAt, d.durationMin, d.distanceKm, d.startSoc, d.endSoc, d.socUsed,
      d.energyUsedKwh, d.efficiencyWhPerKm, d.avgOutsideTempC, d.startLat, d.startLng, d.endLat, d.endLng,
    ]));
  }
}

const DRIVE_CSV_HEADER = [
  '시작 시각', '종료 시각', '주행 시간(분)', '거리(km)', '시작 SOC(%)', '종료 SOC(%)', '사용 SOC(%)',
  '사용 전력(kWh)', '전비(Wh/km)', '평균 외기온(°C)', '출발 위도', '출발 경도', '도착 위도', '도착 경도',
];

function toTuplePoints(points: PathPoint[]): Array<[number, number, string]> {
  return points.map((point) => [point.lat, point.lng, point.ts]);
}
