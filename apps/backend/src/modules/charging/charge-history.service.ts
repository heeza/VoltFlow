import { Inject, Injectable } from '@nestjs/common';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { MAX_EXPORT_ROWS, toCsv } from '../common/csv';
import { isUuid } from '../common/values';
import { planLimitError } from '../subscriptions/plan-limit.error';
import { encodeCursor, parseChargeListQuery, parseMonthParam } from './charge-api.validation';
import { CHARGE_HISTORY_STORE } from './charging.tokens';
import type { ChargeHistoryStore } from './charge-history.repository';
import { summarizeMonth } from './charge-history-summary';
import type { ChargeHistoryItem, MonthlyChargeSummary } from './charge-history.types';

export interface ChargeHistoryPage {
  items: ChargeHistoryItem[];
  /** Pass back as `cursor` for the next page; null when the page was not full. */
  nextCursor: string | null;
  historyLimitedToDays?: number;
}

@Injectable()
export class ChargeHistoryService {
  constructor(
    @Inject(CHARGE_HISTORY_STORE) private readonly store: ChargeHistoryStore,
    private readonly entitlements: EntitlementService,
  ) {}

  /** Finished sessions of one vehicle, newest first. */
  async listCharges(userId: string, vehicleId: string, query: Record<string, unknown>): Promise<ChargeHistoryPage> {
    const parsed = parseChargeListQuery(vehicleId, query ?? {});
    if (!isUuid(vehicleId)) return { items: [], nextCursor: null };
    const { from, ...historyLimit } = await this.entitlements.historyWindow(userId, 'chargeHistoryDays', parsed.fromIso);
    const items = await this.store.listCompletedCharges({ ...parsed, fromIso: from });
    const last = items[items.length - 1];
    const nextCursor =
      items.length === parsed.limit && last?.endedAt
        ? encodeCursor({ endedAt: last.endedAt, chargeId: last.chargeId })
        : null;
    return { items, nextCursor, ...historyLimit };
  }

  /** KST calendar month of one vehicle, with TOU split and share card. Pro only (월간 리포트). */
  async monthlySummary(userId: string, vehicleId: string, monthParam: unknown): Promise<MonthlyChargeSummary> {
    const { month, fromIso, toIso } = parseMonthParam(monthParam);
    if (!(await this.entitlements.can(userId, 'monthlyChargeReport'))) throw planLimitError('monthlyChargeReport', 0);
    if (!isUuid(vehicleId)) return summarizeMonth(month, fromIso, toIso, []);
    return summarizeMonth(month, fromIso, toIso, await this.store.listChargesInRange(vehicleId, fromIso, toIso));
  }

  /** Pro only. `range` comes from parseExportRange: both ends set, at most 366 days apart. */
  async exportCsv(userId: string, vehicleId: string, range: { from: string; to: string }): Promise<string> {
    if (!(await this.entitlements.can(userId, 'csvExport'))) throw planLimitError('csvExport', 0);
    const items = isUuid(vehicleId) ? await this.store.listChargesInRange(vehicleId, range.from, range.to) : [];
    return toCsv(CHARGE_CSV_HEADER, items.slice(0, MAX_EXPORT_ROWS).map((c) => [
      c.startedAt, c.endedAt, c.chargeType, c.energyAddedKwh, c.energyBilledKwh, c.unitPriceKrw, c.totalCostKrw,
      c.gasSavingsKrw, c.providerNameKo, c.locationName, c.lat, c.lng, c.isManualOverride, c.needsReview,
    ]));
  }
}

const CHARGE_CSV_HEADER = [
  '시작 시각', '종료 시각', '충전 유형', '충전량(kWh)', '과금 전력량(kWh)', '평균 단가(원/kWh)', '비용(원)',
  '휘발유 대비 절감(원)', '충전사', '장소', '위도', '경도', '요금 수동 보정', '요금 확인 필요',
];
