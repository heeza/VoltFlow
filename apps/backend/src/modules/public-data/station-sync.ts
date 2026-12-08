import { number, record, text } from './public-data-json';
import type { ChargerType, ProviderRow, StationDraft } from './public-data.types';

/** South Korea bounds, inclusive. The feed carries 0,0 rows; anything outside is bad data. */
export const KOREA_BOUNDS = { minLat: 33, maxLat: 39, minLng: 124, maxLng: 132 };

/**
 * 환경부 `chgerType` codes → 충전기 타입, from 공공데이터포털 "한국환경공단_전기자동차 충전소 정보"
 * OpenAPI활용가이드 v1.25 (2026-07-01) §3.3, https://www.data.go.kr/data/15076352/openapi.do,
 * checked 2026-12-08.
 */
export const CHARGER_TYPE_NAMES: Record<string, string> = {
  '01': 'DC차데모',
  '02': 'AC완속',
  '03': 'DC차데모+AC3상',
  '04': 'DC콤보',
  '05': 'DC차데모+DC콤보',
  '06': 'DC차데모+AC3상+DC콤보',
  '07': 'AC3상',
  '08': 'DC콤보(완속)',
  '09': 'NACS',
  '10': 'DC콤보+NACS',
  '11': 'DC콤보2(버스전용)',
};

/**
 * Codes that make a station `DC_FAST`: every code with a fast DC connector. 08 is DC but 완속.
 * The guide gives no speed class for 09 NACS; in Korea those are Tesla Superchargers, so DC.
 * Everything else, including 07 AC3상 and codes added after v1.25, is `AC_SLOW`.
 */
const DC_FAST_CHARGER_TYPE_CODES = new Set(['01', '03', '04', '05', '06', '09', '10', '11']);

/**
 * `busiId` (기관 아이디) → provider code seeded by 06-charging-api.sql, from the same guide
 * §3.1. A wrong entry here would settle another operator's tariff without flagging it, so a
 * row applies only when the operator's own name in the feed contains one of its `hints`.
 * Otherwise the operator stays `OP_<busiId>`, which has no tariff and settles with the flagged
 * fallback price.
 */
export const OPERATOR_PROVIDER_MAP: Record<string, { providerCode: string; hints: string[] }> = {
  ME: { providerCode: 'MOE', hints: ['환경부'] },
  KP: { providerCode: 'KEPCO', hints: ['한국전력', '한전', 'KEPCO'] },
  PW: { providerCode: 'POWERCUBE', hints: ['파워큐브', 'POWERCUBE'] },
  EV: { providerCode: 'EVERON', hints: ['에버온', 'EVERON'] },
  PI: { providerCode: 'CHARGEEV', hints: ['차지비', 'CHARGEEV'] },
  TE: { providerCode: 'SUPERCHARGER', hints: ['테슬라', 'Tesla', 'TESLA'] },
};

const PROVIDER_NAME_MAX_LENGTH = 100;

/**
 * One charger row, or null when it cannot become a station: it needs a station id, a name,
 * an operator and coordinates inside South Korea.
 */
export function parseChargerItem(raw: unknown): StationDraft | null {
  const item = record(raw);
  const externalStatId = text(item.statId);
  const name = text(item.statNm);
  const busiId = text(item.busiId);
  const lat = inBounds(item.lat, KOREA_BOUNDS.minLat, KOREA_BOUNDS.maxLat);
  const lng = inBounds(item.lng, KOREA_BOUNDS.minLng, KOREA_BOUNDS.maxLng);
  if (!externalStatId || !name || !busiId || lat == null || lng == null) return null;
  return {
    externalStatId,
    name,
    address: text(item.addr),
    busiId,
    operatorNames: [text(item.busiNm), text(item.bnm)].filter((value): value is string => value !== null),
    chargerType: chargerTypeOf(item.chgerType),
    lat,
    lng,
  };
}

/** Folds one page of charger rows into `stations`, keyed by station id. Returns the rows skipped. */
export function mergeChargerItems(stations: Map<string, StationDraft>, items: unknown[]): number {
  let skipped = 0;
  for (const raw of items) {
    const row = parseChargerItem(raw);
    if (!row) {
      skipped += 1;
      continue;
    }
    const station = stations.get(row.externalStatId);
    if (!station) {
      stations.set(row.externalStatId, row);
      continue;
    }
    station.address ??= row.address;
    if (row.chargerType === 'DC_FAST') station.chargerType = 'DC_FAST';
    for (const name of row.operatorNames) {
      if (!station.operatorNames.includes(name)) station.operatorNames.push(name);
    }
  }
  return skipped;
}

/** `kr_charging_providers.code` for the station's operator; `OP_<busiId>` when it is not known. */
export function providerCodeFor(station: Pick<StationDraft, 'busiId' | 'operatorNames'>): string {
  const mapped = OPERATOR_PROVIDER_MAP[station.busiId];
  const nameAgrees = mapped?.hints.some((hint) => station.operatorNames.some((name) => name.includes(hint)));
  return nameAgrees ? mapped.providerCode : `OP_${station.busiId}`;
}

/** One provider per code, in first-seen order. Seeded codes keep their seeded name. */
export function providerRows(stations: StationDraft[]): ProviderRow[] {
  const byCode = new Map<string, string>();
  for (const station of stations) {
    const code = providerCodeFor(station);
    if (!byCode.has(code)) byCode.set(code, (station.operatorNames[0] ?? station.busiId).slice(0, PROVIDER_NAME_MAX_LENGTH));
  }
  return [...byCode].map(([code, nameKo]) => ({ code, nameKo }));
}

function chargerTypeOf(chgerType: unknown): ChargerType {
  return DC_FAST_CHARGER_TYPE_CODES.has(String(chgerType ?? '').trim().padStart(2, '0')) ? 'DC_FAST' : 'AC_SLOW';
}

function inBounds(value: unknown, min: number, max: number): number | null {
  const parsed = number(value);
  return parsed != null && parsed >= min && parsed <= max ? parsed : null;
}
