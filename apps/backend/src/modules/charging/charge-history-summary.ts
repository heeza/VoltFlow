import type {
  ChargeHistoryItem,
  ChargeShareCard,
  ChargeSplit,
  MonthlyChargeSummary,
  ProviderChargeSplit,
  TouBandSplit,
} from './charge-history.types';
import { emptyTouBands } from './charge-history.repository';

const KRW_FORMAT = new Intl.NumberFormat('ko-KR');

function emptySplit(): ChargeSplit {
  return { sessions: 0, energyKwh: 0, costKrw: 0 };
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function add(split: ChargeSplit, item: ChargeHistoryItem): void {
  split.sessions += 1;
  split.energyKwh += item.energyAddedKwh ?? 0;
  split.costKrw += item.totalCostKrw ?? 0;
}

function finish(split: ChargeSplit): ChargeSplit {
  return { sessions: split.sessions, energyKwh: round(split.energyKwh, 3), costKrw: Math.round(split.costKrw) };
}

/** DC includes Supercharger sessions: both are fast chargers. */
function isAc(item: ChargeHistoryItem): boolean {
  return item.chargeType === 'AC_SLOW';
}

function providerSplits(items: ChargeHistoryItem[]): ProviderChargeSplit[] {
  const byProvider = new Map<string, ProviderChargeSplit>();
  for (const item of items) {
    const key = item.providerId ?? `unmatched:${item.providerCode ?? ''}`;
    const split = byProvider.get(key) ?? {
      ...emptySplit(),
      providerId: item.providerId,
      providerCode: item.providerCode,
      providerNameKo: item.providerNameKo,
    };
    add(split, item);
    byProvider.set(key, split);
  }
  return [...byProvider.values()]
    .map((split) => ({ ...finish(split), providerId: split.providerId, providerCode: split.providerCode, providerNameKo: split.providerNameKo }))
    .sort((a, b) => b.costKrw - a.costKrw || (a.providerCode ?? '').localeCompare(b.providerCode ?? ''));
}

function touSplit(items: ChargeHistoryItem[]): TouBandSplit {
  const sum = emptyTouBands();
  for (const item of items) {
    if (!item.touBands || item.totalCostKrw === null) continue;
    for (const key of Object.keys(sum) as Array<keyof TouBandSplit>) {
      sum[key] = { billedKwh: sum[key].billedKwh + item.touBands[key].billedKwh, costKrw: sum[key].costKrw + item.touBands[key].costKrw };
    }
  }
  const done = (band: TouBandSplit['light']) => ({ billedKwh: round(band.billedKwh, 3), costKrw: Math.round(band.costKrw) });
  return { light: done(sum.light), mid: done(sum.mid), peak: done(sum.peak), flat: done(sum.flat) };
}

function shareCard(
  month: string,
  totals: ChargeSplit,
  gasSavingsKrw: number,
  averageUnitPriceKrw: number | null,
  providers: ProviderChargeSplit[],
): ChargeShareCard {
  const top = providers.find((provider) => provider.providerId !== null);
  return {
    month,
    sessions: totals.sessions,
    totalEnergyKwh: totals.energyKwh,
    totalCostKrw: totals.costKrw,
    gasSavingsKrw,
    averageUnitPriceKrw,
    topProviderNameKo: top?.providerNameKo ?? null,
    headline: `${month} 충전 ${totals.energyKwh}kWh · ${KRW_FORMAT.format(totals.costKrw)}원`,
  };
}

/** Aggregate one month of finished sessions. Rows without a settlement add no cost. */
export function summarizeMonth(
  month: string,
  fromIso: string,
  toIso: string,
  items: ChargeHistoryItem[],
): MonthlyChargeSummary {
  const ac = emptySplit();
  const dc = emptySplit();
  let totalBilledKwh = 0;
  let gasSavingsKrw = 0;
  let unsettledSessions = 0;

  for (const item of items) {
    add(isAc(item) ? ac : dc, item);
    totalBilledKwh += item.energyBilledKwh ?? 0;
    gasSavingsKrw += item.gasSavingsKrw ?? 0;
    if (item.totalCostKrw === null) unsettledSessions += 1;
  }

  const total = finish({ sessions: ac.sessions + dc.sessions, energyKwh: ac.energyKwh + dc.energyKwh, costKrw: ac.costKrw + dc.costKrw });
  const billedKwh = round(totalBilledKwh, 3);
  const averageUnitPriceKrw = billedKwh > 0 ? round(total.costKrw / billedKwh, 2) : null;
  const providers = providerSplits(items);

  return {
    month,
    from: fromIso,
    to: toIso,
    sessions: total.sessions,
    unsettledSessions,
    totalEnergyKwh: total.energyKwh,
    totalBilledKwh: billedKwh,
    totalCostKrw: total.costKrw,
    gasSavingsKrw: Math.round(gasSavingsKrw),
    averageUnitPriceKrw,
    acDc: { ac: finish(ac), dc: finish(dc) },
    touBands: touSplit(items),
    providers,
    shareCard: shareCard(month, total, Math.round(gasSavingsKrw), averageUnitPriceKrw, providers),
  };
}
