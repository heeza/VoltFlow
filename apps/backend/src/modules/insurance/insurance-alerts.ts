import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';
import { INSURANCE_ALERT_TYPE } from './insurance.store';
import { RENEWAL_LEAD_DAYS, type InsuranceStatus } from './insurance';

export const INSURANCE_SENTENCES = {
  guideTMAP: '티맵을 켜고 출발하세요',
  guideNAVER: '네이버지도를 켜고 출발하세요',
  guideBody: '누르면 {place}까지 길 안내가 열립니다. 보험 할인에 필요한 500km 중 약 {km}km를 달렸습니다.',
  place: '차에 찍은 목적지',
  checkTitle: '보험 할인에 필요한 거리를 채운 것 같습니다',
  checkBody: '내비 앱에서 운전점수와 거리를 확인하고 보험료 지킴이에 적어 주세요.',
  renewTitle: '자동차보험 만기가 {days}일 남았습니다',
  renewApply: '점수와 거리를 채웠습니다. 갱신 견적을 받을 때 안전운전 할인을 꼭 넣으세요.',
  renewCollect: '안전운전 할인에 필요한 거리가 약 {km}km 남았습니다. 갱신 전까지 내비 앱을 켜고 달려 주세요.',
  renewCheck: '내비 앱에서 운전점수와 거리를 확인하고, 갱신 견적에 안전운전 할인을 넣으세요.',
} as const;

const fill = (sentence: string, values: Record<string, string | number>) =>
  sentence.replace(/\{(\w+)\}/g, (hole, name: string) => String(values[name] ?? hole));

/** The alerts due today that have not been sent for this policy. */
export function insuranceAlerts(status: InsuranceStatus, target: number, sent: string[], nowIso: string): AlertEventInput[] {
  const alerts: AlertEventInput[] = [];
  const add = (kind: string, title: string, body: string, metadata: Record<string, unknown>) => {
    const dedupeKey = `insurance:${kind.toLowerCase()}:${status.renewsOn}`;
    if (sent.includes(dedupeKey)) return;
    alerts.push({
      alertType: INSURANCE_ALERT_TYPE, severity: 'INFO', title, body, createdAt: nowIso, dedupeKey,
      metadata: { source: 'voltflow_alert_worker', dedupe_key: dedupeKey, kind, ...metadata },
    });
  };
  if (status.phase === 'REST') return alerts;
  if (status.daysLeft <= RENEWAL_LEAD_DAYS) {
    const left = Math.max(0, target - status.km);
    const body = status.phase === 'APPLY' ? 'renewApply' : status.phase === 'COLLECT' ? 'renewCollect' : 'renewCheck';
    add('RENEW', fill(INSURANCE_SENTENCES.renewTitle, { days: status.daysLeft }), fill(INSURANCE_SENTENCES[body], { km: left }),
      { days: status.daysLeft, body, km: left });
  } else if (status.phase === 'CHECK') {
    add('CHECK', INSURANCE_SENTENCES.checkTitle, INSURANCE_SENTENCES.checkBody, {});
  }
  return alerts;
}
