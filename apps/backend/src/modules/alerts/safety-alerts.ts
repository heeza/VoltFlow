import { kstDate, kstHour } from '../charging/tariff-resolver';
import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';

export const PHANTOM_DRAIN_ALERT_TYPE = 'PHANTOM_DRAIN';
export const UNPLUGGED_REMINDER_ALERT_TYPE = 'UNPLUGGED_REMINDER';
const SAFETY_ALERT_SEVERITY = 'WARNING';
const ALERT_SOURCE = 'voltflow_alert_worker';

/** docs/04 §2.5 judges drain over a 4-hour window. */
export const DRAIN_WINDOW_HOURS = 4;
/** Sentry off: 2% or more in 4 hours, i.e. at least 0.5%/h with at least 2% lost. */
const SENTRY_OFF_MIN_DROP_PCT = 2;
const SENTRY_OFF_MIN_RATE_PCT_PER_HOUR = SENTRY_OFF_MIN_DROP_PCT / DRAIN_WINDOW_HOURS;
/** Sentry on: more than 1.5%/h. */
const SENTRY_ON_RATE_LIMIT_PCT_PER_HOUR = 1.5;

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
  /** Last SOC reading at or before 4 hours before `latest`; null when unknown. */
  base: SocReading | null;
  /** Latest known sentry state; null when never reported. */
  sentryMode: boolean | null;
}

export interface PhantomDrainFinding {
  dropPct: number;
  hours: number;
  ratePctPerHour: number;
  sentryMode: boolean | null;
}

/**
 * Drain rate from the base reading (or the park start, if later) to the latest reading.
 * While the car reports, that span is about 4 hours. A sleeping car reports nothing, so
 * the span grows and the rate dilutes instead of turning a weekend's loss into a 4h burst.
 */
export function evaluatePhantomDrain(window: ParkedWindow): PhantomDrainFinding | null {
  const { latest, base } = window;
  if (!latest || !base) return null;
  const latestMs = Date.parse(latest.ts);
  const parkMs = Date.parse(window.parkStartedAt);
  // Before 4 parked hours the window would reach back into the drive.
  if (!Number.isFinite(latestMs) || !Number.isFinite(parkMs) || latestMs - parkMs < DRAIN_WINDOW_HOURS * HOUR_MS) return null;
  const hours = (latestMs - Math.max(Date.parse(base.ts), parkMs)) / HOUR_MS;
  if (!Number.isFinite(hours) || hours <= 0) return null;
  const dropPct = base.soc - latest.soc;
  const ratePctPerHour = dropPct / hours;
  // Unknown sentry uses the lenient sentry-on limit: no false alarm for a car we cannot see.
  const tripped =
    window.sentryMode === false
      ? dropPct >= SENTRY_OFF_MIN_DROP_PCT && ratePctPerHour >= SENTRY_OFF_MIN_RATE_PCT_PER_HOUR
      : ratePctPerHour > SENTRY_ON_RATE_LIMIT_PCT_PER_HOUR;
  if (!tripped) return null;
  return { dropPct, hours, ratePctPerHour, sentryMode: window.sentryMode };
}

export function toPhantomDrainAlert(window: ParkedWindow, finding: PhantomDrainFinding, nowIso: string): AlertEventInput {
  const dedupeKey = `phantom_drain:${new Date(window.parkStartedAt).toISOString()}`;
  const hours = round1(finding.hours);
  const rate = round1(finding.ratePctPerHour);
  const cause = finding.sentryMode
    ? '감시 모드가 평소보다 배터리를 많이 쓰고 있습니다. 필요 없으면 꺼 주세요.'
    : '감시 모드나 실내 과열 방지가 켜져 있는지 확인해 주세요. 차를 자주 확인하는 다른 앱도 배터리를 줄입니다.';
  return {
    alertType: PHANTOM_DRAIN_ALERT_TYPE,
    severity: SAFETY_ALERT_SEVERITY,
    title: '주차 중에 배터리가 빨리 줄었습니다',
    body: `주차 중 ${hours}시간 동안 배터리가 ${finding.dropPct}% 줄었습니다(시간당 ${rate}%). ${cause}`,
    metadata: {
      source: ALERT_SOURCE,
      park_started_at: window.parkStartedAt,
      window_ended_at: window.latest?.ts ?? null,
      window_started_at: window.base?.ts ?? null,
      base_soc: window.base?.soc ?? null,
      latest_soc: window.latest?.soc ?? null,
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
    title: '충전기가 꽂혀 있지 않습니다',
    body: `${snapshot.homeName}에 주차 중이고 배터리가 ${snapshot.soc}%입니다. 충전기를 꽂아 주세요.`,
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
