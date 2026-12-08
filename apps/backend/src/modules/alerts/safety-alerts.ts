import { kstDate, kstHour } from '../charging/tariff-resolver';
import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';

export const PHANTOM_DRAIN_ALERT_TYPE = 'PHANTOM_DRAIN';
export const UNPLUGGED_REMINDER_ALERT_TYPE = 'UNPLUGGED_REMINDER';
const SAFETY_ALERT_SEVERITY = 'WARNING';
const ALERT_SOURCE = 'voltflow_alert_worker';

/** docs/04 §2.5 judges drain over a 4-hour window. */
export const DRAIN_WINDOW_HOURS = 4;
/** Sentry off: 2% or more lost in 4 hours. */
const SENTRY_OFF_MIN_DROP_PCT = 2;
/** Sentry on: more than 1.5%/h, i.e. more than 6% in 4 hours. */
const SENTRY_ON_DROP_LIMIT_PCT = 1.5 * DRAIN_WINDOW_HOURS;

export const UNPLUGGED_MAX_SOC_PCT = 50;
const HOUR_MS = 3_600_000;

export interface SocReading {
  ts: string;
  soc: number;
}

/** A vehicle parked (no drive or charge in progress) since `parkStartedAt`. */
export interface ParkedWindow {
  vehicleId: string;
  parkStartedAt: string;
  /** Latest SOC reported after the park start; null when none yet. */
  latest: SocReading | null;
  /** SOC held 4 hours before `latest` (last reading at or before then); null when unknown. */
  baseSoc: number | null;
  /** Latest known sentry state; null when never reported. */
  sentryMode: boolean | null;
}

export interface PhantomDrainFinding {
  dropPct: number;
  ratePctPerHour: number;
  sentryMode: boolean | null;
}

/** Drain over the 4 hours ending at the latest SOC reading. SOC is sent on change, so the value held at a time is the last reading before it. */
export function evaluatePhantomDrain(window: ParkedWindow): PhantomDrainFinding | null {
  const { latest, baseSoc } = window;
  if (!latest || baseSoc == null) return null;
  const parkedHours = (Date.parse(latest.ts) - Date.parse(window.parkStartedAt)) / HOUR_MS;
  // Before 4 parked hours the window would reach back into the drive.
  if (!Number.isFinite(parkedHours) || parkedHours < DRAIN_WINDOW_HOURS) return null;
  const dropPct = baseSoc - latest.soc;
  // Unknown sentry uses the lenient sentry-on limit: no false alarm for a car we cannot see.
  const tripped = window.sentryMode === false ? dropPct >= SENTRY_OFF_MIN_DROP_PCT : dropPct > SENTRY_ON_DROP_LIMIT_PCT;
  if (!tripped) return null;
  return { dropPct, ratePctPerHour: dropPct / DRAIN_WINDOW_HOURS, sentryMode: window.sentryMode };
}

export function toPhantomDrainAlert(window: ParkedWindow, finding: PhantomDrainFinding, nowIso: string): AlertEventInput {
  const dedupeKey = `phantom_drain:${new Date(window.parkStartedAt).toISOString()}`;
  const rate = round1(finding.ratePctPerHour);
  const cause = finding.sentryMode
    ? '센트리 모드 소모가 평소보다 큽니다. 센트리 모드 사용 시간을 확인하세요.'
    : '센트리 모드, 실내 과열 방지, 외부 앱의 차량 깨우기 여부를 확인하세요.';
  return {
    alertType: PHANTOM_DRAIN_ALERT_TYPE,
    severity: SAFETY_ALERT_SEVERITY,
    title: '대기 전력 누수 감지',
    body: `주차 중 최근 ${DRAIN_WINDOW_HOURS}시간 동안 배터리가 ${finding.dropPct}% 줄었습니다(시간당 ${rate}%). ${cause}`,
    metadata: {
      source: ALERT_SOURCE,
      park_started_at: window.parkStartedAt,
      window_ended_at: window.latest?.ts ?? null,
      base_soc: window.baseSoc,
      latest_soc: window.latest?.soc ?? null,
      drop_pct: finding.dropPct,
      rate_pct_per_hour: rate,
      sentry_mode: finding.sentryMode,
      dedupe_key: dedupeKey,
    },
    createdAt: nowIso,
    dedupeKey,
  };
}

/** Last known values of a vehicle parked inside the owner's HOME radius. */
export interface HomeParkedSnapshot {
  vehicleId: string;
  homeName: string;
  soc: number | null;
  chargeState: string | null;
}

/** True only inside the configured KST hour, so a restart at 03:00 does not send last night's reminder. */
export function isUnpluggedReminderHour(nowIso: string, reminderKstHour: number): boolean {
  return kstHour(nowIso) === reminderKstHour;
}

/** Unknown SOC or charge state never alerts. */
export function shouldRemindUnplugged(snapshot: HomeParkedSnapshot): boolean {
  return snapshot.soc != null && snapshot.soc <= UNPLUGGED_MAX_SOC_PCT && snapshot.chargeState === 'Disconnected';
}

export function toUnpluggedReminderAlert(snapshot: HomeParkedSnapshot, nowIso: string): AlertEventInput {
  const date = kstDate(nowIso);
  const dedupeKey = `unplugged_reminder:${date}`;
  return {
    alertType: UNPLUGGED_REMINDER_ALERT_TYPE,
    severity: SAFETY_ALERT_SEVERITY,
    title: '충전 케이블 미연결',
    body: `${snapshot.homeName}에 주차 중이고 배터리가 ${snapshot.soc}%입니다. 충전 케이블을 연결하세요.`,
    metadata: {
      source: ALERT_SOURCE,
      home_name: snapshot.homeName,
      soc: snapshot.soc,
      charge_state: snapshot.chargeState,
      kst_date: date,
      dedupe_key: dedupeKey,
    },
    createdAt: nowIso,
    dedupeKey,
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
