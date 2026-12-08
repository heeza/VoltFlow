import { Inject, Injectable } from '@nestjs/common';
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
}

@Injectable()
export class ChargeHistoryService {
  constructor(@Inject(CHARGE_HISTORY_STORE) private readonly store: ChargeHistoryStore) {}

  /** Finished sessions of one vehicle, newest first. */
  async listCharges(vehicleId: string, query: Record<string, unknown>): Promise<ChargeHistoryPage> {
    const parsed = parseChargeListQuery(vehicleId, query ?? {});
    if (!isUuid(vehicleId)) return { items: [], nextCursor: null };
    const items = await this.store.listCompletedCharges(parsed);
    const last = items[items.length - 1];
    const nextCursor =
      items.length === parsed.limit && last?.endedAt
        ? encodeCursor({ endedAt: last.endedAt, chargeId: last.chargeId })
        : null;
    return { items, nextCursor };
  }

  /** KST calendar month of one vehicle. */
  async monthlySummary(vehicleId: string, monthParam: unknown): Promise<MonthlyChargeSummary> {
    const { month, fromIso, toIso } = parseMonthParam(monthParam);
    if (!isUuid(vehicleId)) return summarizeMonth(month, fromIso, toIso, []);
    const items = await this.store.listChargesInRange(vehicleId, fromIso, toIso);
    return summarizeMonth(month, fromIso, toIso, items);
  }
}
