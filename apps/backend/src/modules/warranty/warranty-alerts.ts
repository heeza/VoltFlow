import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';
import { coverages, daysBetween, faultProgress, koreanDay, type CarFacts, type CoverageKind, type Fault } from './warranty';
import { WARRANTY_ALERT_TYPE, type Sign } from './warranty.store';

/** Seen on this many days within REPEAT_WITHIN_DAYS, a fault is no longer a hiccup. */
const REPEAT_DAYS = 3;
export const REPEAT_WITHIN_DAYS = 90;
/** Time enough to get an appointment. */
const LEAD_DAYS: Record<CoverageKind, number> = { EXCHANGE: 30, BASIC: 60, BATTERY: 90 };

export const ENDING_TITLES: Record<CoverageKind, string> = {
  EXCHANGE: '새 차 교환·환불 기간이 곧 끝납니다',
  BASIC: '기본 보증이 곧 끝납니다',
  BATTERY: '배터리와 모터 보증이 곧 끝납니다',
};
export const LONG_REPAIR_TITLE = '수리 기간이 모두 합쳐 30일을 넘었습니다';

/** The alerts due today that have not been sent before. */
export function warrantyAlerts(
  car: CarFacts, signs: Sign[], faults: Fault[], sent: Array<{ key: string; at: string }>, nowIso: string,
): AlertEventInput[] {
  const today = koreanDay(nowIso);
  const covers = coverages(car, today);
  const open = faults.filter((f) => !f.closed);
  const alerts: AlertEventInput[] = [];
  const add = (dedupeKey: string, title: string, body: string, metadata: Record<string, unknown>) => alerts.push({
    alertType: WARRANTY_ALERT_TYPE, severity: 'WARNING', title, body, createdAt: nowIso, dedupeKey,
    metadata: { source: 'voltflow_alert_worker', dedupe_key: dedupeKey, ...metadata },
  });

  const daysOf = new Map<string, { title: string; days: Set<string> }>();
  for (const sign of signs) {
    const day = koreanDay(sign.at);
    if (daysBetween(day, today) >= REPEAT_WITHIN_DAYS) continue;
    const seen = daysOf.get(sign.code) ?? { title: sign.title, days: new Set<string>() };
    seen.days.add(day);
    daysOf.set(sign.code, seen);
  }
  const allEnded = covers.length > 0 && covers.every((c) => c.ended);
  for (const [code, { title, days }] of daysOf) {
    const key = `warranty:repeat:${code}:`;
    const told = sent.some((s) => s.key.startsWith(key) && daysBetween(koreanDay(s.at), today) < REPEAT_WITHIN_DAYS);
    if (days.size < REPEAT_DAYS || allEnded || told || open.some((f) => f.alertCode === code)) continue;
    add(key + today, `같은 이상이 ${days.size}일 나타났습니다`,
      `${title}. 날짜와 횟수를 보증 지킴이에 모아 두었습니다. 그대로 서비스에 보낼 수 있습니다.`, { kind: 'REPEAT', fault: title, days: days.size });
  }

  for (const cover of covers) {
    const key = `warranty:ending:${cover.kind}`;
    if (cover.ended || cover.endsOn == null || daysBetween(today, cover.endsOn) > LEAD_DAYS[cover.kind]) continue;
    // The exchange period says nothing to an owner whose car is fine.
    if (sent.some((s) => s.key === key) || (cover.kind === 'EXCHANGE' && open.length === 0)) continue;
    add(key, ENDING_TITLES[cover.kind],
      `지금처럼 타면 ${koreanDate(cover.endsOn)}에 끝납니다. 불편한 곳이 있으면 그 전에 서비스에 접수해 주세요.`, { kind: 'ENDING', ends_on: cover.endsOn });
  }

  for (const fault of open) {
    const key = `warranty:repair:${fault.id}`;
    const progress = faultProgress(fault, car, today);
    if (progress.step !== 'CAN_APPLY' || progress.repairDays <= 30 || sent.some((s) => s.key === key)) continue;
    add(key, LONG_REPAIR_TITLE,
      `${fault.title}: 교환이나 환불을 신청할 수 있는 조건일 수 있습니다. 보증 지킴이에서 확인해 주세요.`, { kind: 'LONG_REPAIR', fault: fault.title });
  }
  return alerts;
}

/** '2027년 3월 2일' */
export function koreanDate(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return `${year}년 ${month}월 ${date}일`;
}
