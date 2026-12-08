import { kstDate, kstHour } from '../charging/tariff-resolver';
import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';

export const PHANTOM_DRAIN_ALERT_TYPE = 'PHANTOM_DRAIN';
export const UNPLUGGED_REMINDER_ALERT_TYPE = 'UNPLUGGED_REMINDER';
const SAFETY_ALERT_SEVERITY = 'WARNING';
const ALERT_SOURCE = 'voltflow_alert_worker';

/** docs/04 §2.5: sentry off, 2% or more lost over 4 hours. */
const SENTRY_OFF_MIN_DROP_PCT = 2;
const SENTRY_OFF_MIN_RATE_PCT_PER_HOUR = 2 / 4;
/** docs/04 §2.5: sentry on, more than 1.5%/h. SOC is an integer, so also require a 6% drop (1.5%/h over 4h). */
const SENTRY_ON_MIN_DROP_PCT = 6;
const SENTRY_ON_MIN_RATE_PCT_PER_HOUR = 1.5;
/** Shorter windows are dominated by SOC rounding and post-wake recalibration. */
const MIN_OBSERVATION_HOURS = 1;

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
  /** Last SOC at or before the park start; null when unknown. */
  startSoc: number | null;
  /** SOC readings after the park start, oldest first. */
  readings: SocReading[];
  /** Null when no sentry signal is known. */
  sentryMode: boolean | null;
}

export interface PhantomDrainFinding {
  dropPct: number;
  hours: number;
  ratePctPerHour: number;
  sentryMode: boolean | null;
}

/**
 * Average drain over the whole park window.
 * shortcut: a burst late in a long park is diluted by the average; switch to a trailing 4h window if users miss alerts.
 */
export function evaluatePhantomDrain(window: ParkedWindow): PhantomDrainFinding | null {
  const latest = window.readings.at(-1);
  if (window.startSoc == null || !latest) return null;
  const hours = (Date.parse(latest.ts) - Date.parse(window.parkStartedAt)) / HOUR_MS;
  if (!Number.isFinite(hours) || hours < MIN_OBSERVATION_HOURS) return null;
  const dropPct = window.startSoc - latest.soc;
  const ratePctPerHour = dropPct / hours;
  // Unknown sentry uses the lenient sentry-on limit: no false alarm for a car we cannot see.
  const lenient = window.sentryMode !== false;
  const minDrop = lenient ? SENTRY_ON_MIN_DROP_PCT : SENTRY_OFF_MIN_DROP_PCT;
  const minRate = lenient ? SENTRY_ON_MIN_RATE_PCT_PER_HOUR : SENTRY_OFF_MIN_RATE_PCT_PER_HOUR;
  const tripped = lenient ? ratePctPerHour > minRate : ratePctPerHour >= minRate;
  if (dropPct < minDrop || !tripped) return null;
  return { dropPct, hours, ratePctPerHour, sentryMode: window.sentryMode };
}

export function toPhantomDrainAlert(window: ParkedWindow, finding: PhantomDrainFinding, nowIso: string): AlertEventInput {
  const dedupeKey = `phantom_drain:${new Date(window.parkStartedAt).toISOString()}`;
  const hours = round1(finding.hours);
  const rate = round1(finding.ratePctPerHour);
  const cause = finding.sentryMode
    ? '센트리 모드 소모가 평소보다 큽니다. 센트리 모드 사용 시간을 확인하세요.'
    : '센트리 모드, 실내 과열 방지, 외부 앱의 차량 깨우기 여부를 확인하세요.';
  return {
    alertType: PHANTOM_DRAIN_ALERT_TYPE,
    severity: SAFETY_ALERT_SEVERITY,
    title: '대기 전력 누수 감지',
    body: `주차 후 ${hours}시간 동안 배터리가 ${finding.dropPct}% 줄었습니다(시간당 ${rate}%). ${cause}`,
    metadata: {
      source: ALERT_SOURCE,
      park_started_at: window.parkStartedAt,
      start_soc: window.startSoc,
      drop_pct: finding.dropPct,
      hours,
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
