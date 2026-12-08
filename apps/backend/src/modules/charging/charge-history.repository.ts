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

function toChargeItem(row: Record<string, unknown>): ChargeHistoryItem | null {
  const chargeId = toText(row.id);
  const vehicleId = toText(row.vehicle_id);
  const startedAt = toIso(row.started_at);
  if (!chargeId || !vehicleId || !startedAt) return null;
  return {
    chargeId,
    vehicleId,
    startedAt,
    endedAt: toIso(row.ended_at),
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
  };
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
      .sort((a, b) => Date.parse(b.endedAt!) - Date.parse(a.endedAt!) || b.chargeId.localeCompare(a.chargeId));
  }

  private beforeCursor(item: ChargeHistoryItem, cursor: { endedAt: string; chargeId: string }): boolean {
    const ended = Date.parse(item.endedAt!);
    const cursorEnded = Date.parse(cursor.endedAt);
    return ended < cursorEnded || (ended === cursorEnded && item.chargeId < cursor.chargeId);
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
  const effectiveFrom = row.effective_from instanceof Date ? row.effective_from.toISOString().slice(0, 10) : toText(row.effective_from);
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
