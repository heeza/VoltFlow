import type { Pool } from 'pg';
import { LOG_LOCATION_USE_SQL } from '../location-consent/location-use-sql';
import type { TariffBand } from './charge-cost.service';
import {
  buildSaveSettlementStatement,
  FIND_NEAREST_STATION_SQL,
  FIND_USER_LOCATION_SQL,
  LOAD_CHARGE_ENERGY_SAMPLES_SQL,
  LOAD_PROVIDER_SQL,
  LOAD_PROVIDER_TARIFFS_SQL,
  LOAD_UNSETTLED_CHARGES_SQL,
} from './charging-sql';
import type {
  ChargeSettlementCandidate,
  EnergySample,
  PersistedSettlement,
  ProviderInfo,
  StationMatch,
  UserLocationMatch,
} from './charge-settlement.types';

export interface TariffQuery {
  providerId: string;
  chargerType: string;
  season: string;
  membershipType: string;
  onDate: string;
}

export interface ChargeSettlementStore {
  findUnsettledCharges(limit: number): Promise<ChargeSettlementCandidate[]>;
  loadEnergySamples(vehicleId: string, startedAt: string, endedAt: string): Promise<EnergySample[]>;
  findUserLocation(vehicleId: string, lat: number, lng: number): Promise<UserLocationMatch | null>;
  findNearestStation(lat: number, lng: number, radiusMeters: number): Promise<StationMatch | null>;
  loadProvider(providerId: string): Promise<ProviderInfo | null>;
  loadTariffBands(query: TariffQuery): Promise<TariffBand[]>;
  /** False when the row was settled or manually overridden in the meantime. */
  saveSettlement(chargeId: string, settlement: PersistedSettlement): Promise<boolean>;
}

/** Test double. Seed it directly; every method is deterministic. */
export class InMemoryChargeSettlementStore implements ChargeSettlementStore {
  readonly charges: ChargeSettlementCandidate[] = [];
  readonly samples = new Map<string, EnergySample[]>();
  readonly locations: Array<UserLocationMatch & { vehicleId: string }> = [];
  readonly stations: StationMatch[] = [];
  readonly providers = new Map<string, ProviderInfo>();
  readonly tariffs: Array<TariffBand & { providerId: string; chargerType: string; season: string; membershipType: string }> = [];
  readonly saved: Array<{ chargeId: string; settlement: PersistedSettlement }> = [];

  async findUnsettledCharges(limit: number): Promise<ChargeSettlementCandidate[]> {
    return this.charges.slice(0, limit);
  }

  async loadEnergySamples(vehicleId: string): Promise<EnergySample[]> {
    return this.samples.get(vehicleId) ?? [];
  }

  async findUserLocation(vehicleId: string): Promise<UserLocationMatch | null> {
    return this.locations.find((location) => location.vehicleId === vehicleId) ?? null;
  }

  async findNearestStation(): Promise<StationMatch | null> {
    return this.stations[0] ?? null;
  }

  async loadProvider(providerId: string): Promise<ProviderInfo | null> {
    return this.providers.get(providerId) ?? null;
  }

  async loadTariffBands(query: TariffQuery): Promise<TariffBand[]> {
    return this.tariffs
      .filter(
        (row) =>
          row.providerId === query.providerId &&
          row.chargerType === query.chargerType &&
          row.membershipType === query.membershipType &&
          (row.season === 'ALL' || row.season === query.season),
      )
      .map(({ touBand, startHour, endHour, pricePerKwh }) => ({ touBand, startHour, endHour, pricePerKwh }));
  }

  async saveSettlement(chargeId: string, settlement: PersistedSettlement): Promise<boolean> {
    this.saved.push({ chargeId, settlement });
    return true;
  }
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function num(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function iso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return null;
}

export class PostgresChargeSettlementStore implements ChargeSettlementStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async findUnsettledCharges(limit: number): Promise<ChargeSettlementCandidate[]> {
    const result = await this.pool.query(LOAD_UNSETTLED_CHARGES_SQL, [limit]);
    const candidates: ChargeSettlementCandidate[] = [];
    for (const row of result.rows) {
      const chargeId = text(row.id);
      const vehicleId = text(row.vehicle_id);
      const startedAt = iso(row.started_at);
      const endedAt = iso(row.ended_at);
      if (!chargeId || !vehicleId || !startedAt || !endedAt) continue;
      const chargeType = text(row.charge_type);
      candidates.push({
        chargeId,
        vehicleId,
        startedAt,
        endedAt,
        chargeType: chargeType === 'DC_FAST' || chargeType === 'SUPERCHARGER' ? chargeType : 'AC_SLOW',
        energyAddedKwh: num(row.energy_added_kwh),
        lat: num(row.lat),
        lng: num(row.lng),
      });
    }
    return candidates;
  }

  async loadEnergySamples(vehicleId: string, startedAt: string, endedAt: string): Promise<EnergySample[]> {
    const result = await this.pool.query(LOAD_CHARGE_ENERGY_SAMPLES_SQL, [vehicleId, startedAt, endedAt]);
    return result.rows
      .map((row) => ({ ts: iso(row.ts) ?? '', chargeEnergyAddedKwh: num(row.charge_energy_added_kwh) }))
      .filter((sample) => sample.ts !== '');
  }

  async findUserLocation(vehicleId: string, lat: number, lng: number): Promise<UserLocationMatch | null> {
    await this.pool.query(LOG_LOCATION_USE_SQL, [[vehicleId], 'CHARGE_COST']);
    const result = await this.pool.query(FIND_USER_LOCATION_SQL, [vehicleId, lat, lng]);
    const row = result.rows[0];
    if (!row) return null;
    const id = text(row.id);
    if (!id) return null;
    return {
      id,
      name: text(row.name) ?? '',
      providerId: text(row.provider_id),
      customPriceKrw: num(row.custom_price_krw),
      useTouTariff: row.use_tou_tariff !== false,
    };
  }

  async findNearestStation(lat: number, lng: number, radiusMeters: number): Promise<StationMatch | null> {
    const result = await this.pool.query(FIND_NEAREST_STATION_SQL, [lat, lng, radiusMeters]);
    const row = result.rows[0];
    if (!row) return null;
    const id = text(row.id);
    const providerId = text(row.provider_id);
    if (!id || !providerId) return null;
    return {
      id,
      name: text(row.name) ?? '',
      providerId,
      chargerType: text(row.charger_type) ?? 'AC_SLOW',
    };
  }

  async loadProvider(providerId: string): Promise<ProviderInfo | null> {
    const result = await this.pool.query(LOAD_PROVIDER_SQL, [providerId]);
    const row = result.rows[0];
    if (!row) return null;
    const id = text(row.id);
    const code = text(row.code);
    if (!id || !code) return null;
    return { id, code, nameKo: text(row.name_ko) ?? code };
  }

  async loadTariffBands(query: TariffQuery): Promise<TariffBand[]> {
    const result = await this.pool.query(LOAD_PROVIDER_TARIFFS_SQL, [
      query.providerId,
      query.chargerType,
      query.membershipType,
      query.season,
      query.onDate,
    ]);
    const bands: TariffBand[] = [];
    for (const row of result.rows) {
      const price = num(row.price_per_kwh);
      const startHour = num(row.start_hour);
      const endHour = num(row.end_hour);
      const touBand = text(row.tou_band);
      if (price == null || startHour == null || endHour == null || !touBand) continue;
      bands.push({
        touBand: touBand === 'OFF_PEAK' || touBand === 'MID_PEAK' || touBand === 'ON_PEAK' ? touBand : 'FLAT',
        startHour,
        endHour,
        pricePerKwh: price,
      });
    }
    return bands;
  }

  async saveSettlement(chargeId: string, settlement: PersistedSettlement): Promise<boolean> {
    const statement = buildSaveSettlementStatement(chargeId, settlement);
    const result = await this.pool.query(statement.text, statement.values);
    return (result.rowCount ?? 0) > 0;
  }
}
