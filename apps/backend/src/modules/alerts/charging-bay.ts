import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';

export const CHARGING_BAY_ALERT_TYPE = 'CHARGING_BAY_LIMIT';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const KST_MS = 9 * HOUR_MS;

/**
 * How long an electric car may stand in a charging bay before it can be fined 100,000 won.
 * https://easylaw.go.kr (환경친화적 자동차 > 전기자동차 충전, checked 2026-12-26): 1 hour at a fast charger
 * (40 kW or more), 14 hours at a slow one. The 0:00-6:00 exclusion is written for plug-in hybrids only.
 */
export const BAY_LIMIT_HOURS = { FAST: 1, SLOW: 14 } as const;
export type BayKind = keyof typeof BAY_LIMIT_HOURS;

const FAST_LEAD_MS = 10 * MINUTE_MS;
const SLOW_LEAD_MS = HOUR_MS;
/** A slow bay's warning that would come at night comes at 21:30 the evening before. */
const NIGHT_FROM_HOUR = 22;
const NIGHT_TO_HOUR = 8;
const EVENING_MS = 21.5 * HOUR_MS;
/** After an outage an old overstay is no news. */
const OVER_WINDOW_MS = 2 * HOUR_MS;

export interface BayStay {
  vehicleId: string;
  kind: BayKind;
  chargeStartedAt: string;
  /** When the clock starts. The rule does not say whether that is parking or plugging in, so the earlier one counts. */
  since: string;
  limitAt: string;
  placeId: string | null;
  placeName: string | null;
  /** False where the owner said the limit does not apply. */
  limitApplies: boolean;
}

export function toBayStay(row: Record<string, unknown>): BayStay {
  const kind: BayKind = row.charge_type === 'AC_SLOW' || row.charge_type == null ? 'SLOW' : 'FAST';
  const limitMs = BAY_LIMIT_HOURS[kind] * HOUR_MS;
  const charge = new Date(row.charge_started_at as string | Date).getTime();
  const parked = row.parked_at == null ? charge : new Date(row.parked_at as string | Date).getTime();
  // A car parked for longer than the limit before it charged was hardly in a charging bay all that time.
  const since = parked < charge && charge - parked < limitMs ? parked : charge;
  return {
    vehicleId: String(row.vehicle_id),
    kind,
    chargeStartedAt: new Date(charge).toISOString(),
    since: new Date(since).toISOString(),
    limitAt: new Date(since + limitMs).toISOString(),
    placeId: row.place_id == null ? null : String(row.place_id),
    placeName: row.place_name == null ? null : String(row.place_name),
    limitApplies: row.limit_applies !== false,
  };
}

function isNight(ms: number): boolean {
  const hour = new Date(ms + KST_MS).getUTCHours();
  return hour >= NIGHT_FROM_HOUR || hour < NIGHT_TO_HOUR;
}

export function bayWarnAt(stay: Pick<BayStay, 'kind' | 'limitAt'>): number {
  const limit = Date.parse(stay.limitAt);
  if (stay.kind === 'FAST') return limit - FAST_LEAD_MS;
  const warn = limit - SLOW_LEAD_MS;
  if (!isNight(warn)) return warn;
  const korean = warn + KST_MS;
  const midnight = Math.floor(korean / (24 * HOUR_MS)) * 24 * HOUR_MS;
  const evening = midnight + EVENING_MS;
  return (evening <= korean ? evening : evening - 24 * HOUR_MS) - KST_MS;
}

/** The alert that is due now, if any: one before the limit and one once it has passed. */
export function bayAlert(stay: BayStay, nowIso: string): AlertEventInput | null {
  const now = Date.parse(nowIso);
  const limit = Date.parse(stay.limitAt);
  if (!stay.limitApplies || now < bayWarnAt(stay)) return null;
  const over = now >= limit;
  // Nobody moves a car from a slow bay in the small hours; the evening warning has named the time.
  if (over && (now >= limit + OVER_WINDOW_MS || (stay.kind === 'SLOW' && isNight(limit)))) return null;
  const rule = `${stay.placeName ? `${stay.placeName}: ` : ''}${stay.kind === 'FAST' ? '급속' : '완속'} 충전 구역에는 ${BAY_LIMIT_HOURS[stay.kind]}시간까지 세울 수 있습니다.`;
  const dedupeKey = `charging_bay:${over ? 'over' : 'soon'}:${stay.chargeStartedAt}`;
  return {
    alertType: CHARGING_BAY_ALERT_TYPE,
    severity: 'WARNING',
    title: over ? '충전 구역 제한 시간이 지났습니다' : `${koreanTime(limit)}까지 차를 옮기세요`,
    body: over
      ? `${rule} 지금 옮기지 않으면 과태료 10만 원이 나올 수 있습니다.`
      : `${rule} 충전이 끝났어도 그대로 두면 과태료 10만 원이 나올 수 있습니다.`,
    metadata: {
      source: 'voltflow_alert_worker',
      kind: stay.kind,
      place_name: stay.placeName,
      since: stay.since,
      limit_at: stay.limitAt,
      charge_started_at: stay.chargeStartedAt,
      dedupe_key: dedupeKey,
    },
    createdAt: nowIso,
    dedupeKey,
  };
}

/** '12월 27일 오전 9:05'. A date instead of '내일', because a repeated sweep must write the same text. */
function koreanTime(ms: number): string {
  const t = new Date(ms + KST_MS);
  const hour = t.getUTCHours();
  return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 ${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
}
