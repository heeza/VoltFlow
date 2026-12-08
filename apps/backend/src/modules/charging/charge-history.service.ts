import { Inject, Injectable } from '@nestjs/common';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { isUuid } from '../common/values';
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

  /** KST calendar month of one vehicle. */
  async monthlySummary(userId: string, vehicleId: string, monthParam: unknown): Promise<MonthlyChargeSummary> {
    const { month, fromIso, toIso } = parseMonthParam(monthParam);
    if (!isUuid(vehicleId)) return summarizeMonth(month, fromIso, toIso, []);
    const { from, ...historyLimit } = await this.entitlements.historyWindow(userId, 'chargeHistoryDays', fromIso);
    const start = from && Date.parse(from) < Date.parse(toIso) ? from : toIso;
    const items = start === toIso ? [] : await this.store.listChargesInRange(vehicleId, start, toIso);
    return { ...summarizeMonth(month, start, toIso, items), ...historyLimit };
  }
}
