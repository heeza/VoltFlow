import type { Pool } from 'pg';
import { toBoolean, toIso, toNumber, toText } from '../common/values';
import type { ChargeType } from './charge-cost.service';
import {
  FIND_OWNED_CHARGE_SQL,
  LIST_CHARGES_IN_RANGE_SQL,
  LIST_COMPLETED_CHARGES_SQL,
  LIST_PROVIDERS_WITH_TARIFFS_SQL,
  SAVE_MANUAL_TARIFF_SQL,
} from './charge-api-sql';
import type {
  ChargeHistoryItem,
  ChargeListQuery,
  KrChargingProvider,
  ManualTariffSettlement,
  OwnedCharge,
  ProviderTariff,
  TouBandSplit,
} from './charge-history.types';

export interface ChargeHistoryStore {
  listCompletedCharges(query: ChargeListQuery): Promise<ChargeHistoryItem[]>;
  listChargesInRange(vehicleId: string, fromIso: string, toIso: string): Promise<ChargeHistoryItem[]>;
  findOwnedCharge(userId: string, chargeId: string): Promise<OwnedCharge | null>;
  /** Null when the charge does not exist or is not owned by this user. */
  saveManualTariff(
    userId: string,
    chargeId: string,
    settlement: ManualTariffSettlement,
  ): Promise<ChargeHistoryItem | null>;
  listProviders(): Promise<KrChargingProvider[]>;
}

function toChargeType(value: unknown): ChargeType {
  return value === 'DC_FAST' || value === 'SUPERCHARGER' ? value : 'AC_SLOW';
}

function compareEndTimes(a: string, b: string): number {
  const millis = Date.parse(a) - Date.parse(b);
  if (millis !== 0) return millis;
  const micros = (value: string) => Number(value.match(/\.\d{3}(\d{3})Z$/)?.[1] ?? 0);
  return micros(a) - micros(b);
}

function toChargeItem(row: Record<string, unknown>): ChargeHistoryItem | null {
  const chargeId = toText(row.id);
  const vehicleId = toText(row.vehicle_id);
  const startedAt = toIso(row.started_at);
  if (!chargeId || !vehicleId || !startedAt) return null;
  return {
    chargeId,
    vehicleId,
    startedAt,
    endedAt: toText(row.ended_at)?.replace(/(\.\d{3})000Z$/, '$1Z') ?? null,
    chargeType: toChargeType(row.charge_type),
    energyAddedKwh: toNumber(row.energy_added_kwh),
    energyBilledKwh: toNumber(row.energy_billed_kwh),
    unitPriceKrw: toNumber(row.unit_price_krw),
    totalCostKrw: toNumber(row.total_cost_krw),
    gasSavingsKrw: toNumber(row.gas_savings_krw),
    lat: toNumber(row.lat),
    lng: toNumber(row.lng),
    providerId: toText(row.provider_id),
    providerCode: toText(row.provider_code),
    providerNameKo: toText(row.provider_name_ko),
    locationId: toText(row.location_id),
    locationName: toText(row.location_name),
    locationType: toText(row.location_type),
    needsReview: toBoolean(row.needs_review) ?? false,
    isManualOverride: toBoolean(row.is_cost_manual_override) ?? false,
    ...(row.tou_bands !== undefined && { touBands: toTouBands(row.tou_bands) }),
  };
}

const BAND_KEYS: Record<string, keyof TouBandSplit> = { OFF_PEAK: 'light', MID_PEAK: 'mid', ON_PEAK: 'peak' };

export function emptyTouBands(): TouBandSplit {
  return { light: { billedKwh: 0, costKrw: 0 }, mid: { billedKwh: 0, costKrw: 0 },
    peak: { billedKwh: 0, costKrw: 0 }, flat: { billedKwh: 0, costKrw: 0 } };
}

/** `cost_breakdown.bands` is one entry per KST hour: `{touBand, billedKwh, costKrw}`. */
export function toTouBands(raw: unknown): TouBandSplit {
  const split = emptyTouBands();
  if (!Array.isArray(raw)) return split;
  for (const band of raw) {
    if (band === null || typeof band !== 'object') continue;
    const { touBand, billedKwh, costKrw } = band as Record<string, unknown>;
    const key = BAND_KEYS[String(touBand)] ?? 'flat';
    split[key] = {
      billedKwh: split[key].billedKwh + (toNumber(billedKwh) ?? 0),
      costKrw: split[key].costKrw + (toNumber(costKrw) ?? 0),
    };
  }
  return split;
}

function toOwnedCharge(row: Record<string, unknown>): OwnedCharge | null {
  const chargeId = toText(row.id);
  const startedAt = toIso(row.started_at);
  if (!chargeId || !startedAt) return null;
  const breakdown = row.cost_breakdown;
  return {
    chargeId,
    chargeType: toChargeType(row.charge_type),
    startedAt,
    energyAddedKwh: toNumber(row.energy_added_kwh),
    lat: toNumber(row.lat),
    lng: toNumber(row.lng),
    costBreakdown: typeof breakdown === 'object' && breakdown !== null ? (breakdown as Record<string, unknown>) : null,
  };
}

/** Test double. Seed `charges`, `owners` and `breakdowns` directly. */
export class InMemoryChargeHistoryStore implements ChargeHistoryStore {
  readonly charges: ChargeHistoryItem[] = [];
  readonly owners = new Map<string, string>();
  readonly breakdowns = new Map<string, Record<string, unknown> | null>();
  readonly providers: KrChargingProvider[] = [];

  async listCompletedCharges(query: ChargeListQuery): Promise<ChargeHistoryItem[]> {
    return this.sorted(query.vehicleId)
      .filter((item) => !query.fromIso || Date.parse(item.endedAt!) >= Date.parse(query.fromIso))
      .filter((item) => !query.toIso || Date.parse(item.endedAt!) <= Date.parse(query.toIso))
      .filter((item) => !query.cursor || this.beforeCursor(item, query.cursor))
      .slice(0, query.limit);
  }

  async listChargesInRange(vehicleId: string, fromIso: string, toIso: string): Promise<ChargeHistoryItem[]> {
    return this.sorted(vehicleId).filter((item) => {
      const ended = Date.parse(item.endedAt!);
      return ended >= Date.parse(fromIso) && ended < Date.parse(toIso);
    });
  }

  async findOwnedCharge(userId: string, chargeId: string): Promise<OwnedCharge | null> {
    const item = this.charges.find((candidate) => candidate.chargeId === chargeId);
    if (!item || this.owners.get(chargeId) !== userId) return null;
    return {
      chargeId,
      chargeType: item.chargeType,
      startedAt: item.startedAt,
      energyAddedKwh: item.energyAddedKwh,
      lat: item.lat,
      lng: item.lng,
      costBreakdown: this.breakdowns.get(chargeId) ?? null,
    };
  }

  async saveManualTariff(
    userId: string,
    chargeId: string,
    settlement: ManualTariffSettlement,
  ): Promise<ChargeHistoryItem | null> {
    const item = this.charges.find((candidate) => candidate.chargeId === chargeId);
    if (!item || this.owners.get(chargeId) !== userId) return null;
    Object.assign(item, {
      energyBilledKwh: settlement.energyBilledKwh,
      unitPriceKrw: settlement.unitPriceKrw,
      totalCostKrw: settlement.totalCostKrw,
      gasSavingsKrw: settlement.gasSavingsKrw,
      providerId: settlement.matchedProviderId ?? item.providerId,
      isManualOverride: true,
      needsReview: false,
    });
    this.breakdowns.set(chargeId, settlement.costBreakdown);
    return { ...item };
  }

  async listProviders(): Promise<KrChargingProvider[]> {
    return this.providers.map((provider) => ({ ...provider, tariffs: [...provider.tariffs] }));
  }

  private sorted(vehicleId: string): ChargeHistoryItem[] {
    return this.charges
      .filter((item) => item.vehicleId === vehicleId && item.endedAt !== null)
      .slice()
      .sort((a, b) => compareEndTimes(b.endedAt!, a.endedAt!) || b.chargeId.localeCompare(a.chargeId));
  }

  private beforeCursor(item: ChargeHistoryItem, cursor: { endedAt: string; chargeId: string }): boolean {
    const byEnd = compareEndTimes(item.endedAt!, cursor.endedAt);
    return byEnd < 0 || (byEnd === 0 && item.chargeId < cursor.chargeId);
  }
}

export class PostgresChargeHistoryStore implements ChargeHistoryStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async listCompletedCharges(query: ChargeListQuery): Promise<ChargeHistoryItem[]> {
    const result = await this.pool.query(LIST_COMPLETED_CHARGES_SQL, [
      query.vehicleId,
      query.fromIso,
      query.toIso,
      query.cursor?.endedAt ?? null,
      query.cursor?.chargeId ?? null,
      query.limit,
    ]);
    return result.rows.map(toChargeItem).filter((item): item is ChargeHistoryItem => item !== null);
  }

  async listChargesInRange(vehicleId: string, fromIso: string, toIso: string): Promise<ChargeHistoryItem[]> {
    const result = await this.pool.query(LIST_CHARGES_IN_RANGE_SQL, [vehicleId, fromIso, toIso]);
    return result.rows.map(toChargeItem).filter((item): item is ChargeHistoryItem => item !== null);
  }

  async findOwnedCharge(userId: string, chargeId: string): Promise<OwnedCharge | null> {
    const result = await this.pool.query(FIND_OWNED_CHARGE_SQL, [chargeId, userId]);
    return result.rows[0] ? toOwnedCharge(result.rows[0]) : null;
  }

  async saveManualTariff(
    userId: string,
    chargeId: string,
    settlement: ManualTariffSettlement,
  ): Promise<ChargeHistoryItem | null> {
    const result = await this.pool.query(SAVE_MANUAL_TARIFF_SQL, [
      chargeId,
      userId,
      settlement.energyBilledKwh,
      settlement.unitPriceKrw,
      settlement.totalCostKrw,
      settlement.gasSavingsKrw,
      settlement.matchedProviderId,
      JSON.stringify(settlement.costBreakdown),
    ]);
    return result.rows[0] ? toChargeItem(result.rows[0]) : null;
  }

  async listProviders(): Promise<KrChargingProvider[]> {
    const result = await this.pool.query(LIST_PROVIDERS_WITH_TARIFFS_SQL);
    const providers = new Map<string, KrChargingProvider>();
    for (const row of result.rows) {
      const id = toText(row.id);
      const code = toText(row.code);
      if (!id || !code) continue;
      const provider = providers.get(id) ?? {
        id,
        code,
        nameKo: toText(row.name_ko) ?? code,
        logoUrl: toText(row.logo_url),
        tariffs: [] as ProviderTariff[],
      };
      providers.set(id, provider);
      const tariff = toTariff(row);
      if (tariff) provider.tariffs.push(tariff);
    }
    return [...providers.values()];
  }
}

function toTariff(row: Record<string, unknown>): ProviderTariff | null {
  const chargerType = toText(row.charger_type);
  const price = toNumber(row.price_per_kwh);
  const effectiveFrom = toText(row.effective_from);
  if (!chargerType || price == null || !effectiveFrom) return null;
  return {
    chargerType,
    membershipType: toText(row.membership_type) ?? 'MEMBER',
    season: toText(row.season) ?? 'ALL',
    touBand: toText(row.tou_band) ?? 'FLAT',
    startHour: toNumber(row.start_hour) ?? 0,
    endHour: toNumber(row.end_hour) ?? 24,
    pricePerKwh: price,
    effectiveFrom,
  };
}
