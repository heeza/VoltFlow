import type { Language } from '../common/language';
import { CHARGING_BAY_ALERT_TYPE } from './charging-bay';
import { PHANTOM_DRAIN_ALERT_TYPE, UNPLUGGED_REMINDER_ALERT_TYPE } from './safety-alerts';
import { INSURANCE_SENTENCES } from '../insurance/insurance-alerts';
import { INSURANCE_ALERT_TYPE } from '../insurance/insurance.store';
import { ENDING_TITLES, LONG_REPAIR_TITLE } from '../warranty/warranty-alerts';
import { WARRANTY_ALERT_TYPE } from '../warranty/warranty.store';
import { ALERT_WORDS } from './words';

/**
 * Korean sentences of VoltFlow's own alerts that hold a value, and those the alert's stored text joins to them.
 * The other sentences are looked up as they were stored.
 */
export const ALERT_SENTENCES = {
  noWords: '아직 쉬운 설명이 없는 알림입니다. 차 화면에 안내가 떠 있으면 그대로 따라 주세요. 반복되면 테슬라 서비스에 이 코드를 알려 주세요: {code}',
  drain: '주차 중 {hours}시간 동안 배터리가 {pct}% 줄었습니다(시간당 {rate}%).',
  drainSentry: '감시 모드가 평소보다 배터리를 많이 쓰고 있습니다. 필요 없으면 꺼 주세요.',
  drainCheck: '감시 모드나 실내 과열 방지가 켜져 있는지 확인해 주세요. 차를 자주 확인하는 다른 앱도 배터리를 줄입니다.',
  unplugged: '{place}에 주차 중이고 배터리가 {soc}%입니다. 충전기를 꽂아 주세요.',
  bayMove: '{time}까지 차를 옮기세요',
  bayFast: '급속 충전 구역에는 1시간까지 세울 수 있습니다.',
  baySlow: '완속 충전 구역에는 14시간까지 세울 수 있습니다.',
  bayOver: '지금 옮기지 않으면 과태료 10만 원이 나올 수 있습니다.',
  baySoon: '충전이 끝났어도 그대로 두면 과태료 10만 원이 나올 수 있습니다.',
  warrantyRepeat: '같은 이상이 {days}일 나타났습니다',
  warrantyRepeatBody: '{fault}. 날짜와 횟수를 보증 지킴이에 모아 두었습니다. 그대로 서비스에 보낼 수 있습니다.',
  warrantyExchange: ENDING_TITLES.EXCHANGE,
  warrantyBasic: ENDING_TITLES.BASIC,
  warrantyBattery: ENDING_TITLES.BATTERY,
  warrantyEndingBody: '지금처럼 타면 {date}에 끝납니다. 불편한 곳이 있으면 그 전에 서비스에 접수해 주세요.',
  warrantyRepair: LONG_REPAIR_TITLE,
  warrantyRepairBody: '{fault}: 교환이나 환불을 신청할 수 있는 조건일 수 있습니다. 보증 지킴이에서 확인해 주세요.',
  ...INSURANCE_SENTENCES,
} as const;
const NO_WORDS_PREFIX = ALERT_SENTENCES.noWords.replace('{code}', '');

export interface AlertText {
  type: string;
  title: string;
  body: string;
  guide?: string | null;
  metadata: Record<string, unknown> | null;
}

/** The alert's texts in another language. What has no translation, such as the message of the user's own rule, stays as it is. */
export function inLanguage<T extends AlertText>(alert: T, language: Language): T {
  // The owner wrote these words, or they are Korean already.
  if (language === 'ko' || alert.type === 'AUTOMATION') return alert;
  const words = ALERT_WORDS[language];
  const say = (korean: string, values: Record<string, string> = {}) =>
    (words[korean] ?? korean).replace(/\{(\w+)\}/g, (hole, name: string) => values[name] ?? hole);
  const number = (value: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value);

  const translated = { ...alert, title: say(alert.title), body: say(alert.body) };
  if (alert.guide) translated.guide = say(alert.guide);
  if (alert.body.startsWith(NO_WORDS_PREFIX)) {
    translated.body = say(ALERT_SENTENCES.noWords, { code: say(alert.body.slice(NO_WORDS_PREFIX.length)) });
  }

  const data = alert.metadata ?? {};
  if (alert.type === PHANTOM_DRAIN_ALERT_TYPE) {
    const { hours, drop_pct: pct, rate_pct_per_hour: rate, sentry_mode: sentry } = data;
    if (typeof hours === 'number' && typeof pct === 'number' && typeof rate === 'number') {
      const drop = say(ALERT_SENTENCES.drain, { hours: number(hours), pct: number(pct), rate: number(rate) });
      translated.body = join(language, drop, say(sentry ? ALERT_SENTENCES.drainSentry : ALERT_SENTENCES.drainCheck));
    }
  } else if (alert.type === UNPLUGGED_REMINDER_ALERT_TYPE) {
    const { home_name: place, soc } = data;
    if (typeof place === 'string' && typeof soc === 'number') {
      translated.body = say(ALERT_SENTENCES.unplugged, { place, soc: number(soc) });
    }
  } else if (alert.type === CHARGING_BAY_ALERT_TYPE) {
    const limit = typeof data.limit_at === 'string' ? Date.parse(data.limit_at) : NaN;
    if (Number.isFinite(limit)) {
      const over = String(data.dedupe_key).startsWith('charging_bay:over');
      if (!over) translated.title = say(ALERT_SENTENCES.bayMove, { time: koreanClock(limit, language) });
      const rule = join(language, say(data.kind === 'FAST' ? ALERT_SENTENCES.bayFast : ALERT_SENTENCES.baySlow),
        say(over ? ALERT_SENTENCES.bayOver : ALERT_SENTENCES.baySoon));
      translated.body = typeof data.place_name === 'string' ? `${data.place_name}: ${rule}` : rule;
    }
  } else if (alert.type === WARRANTY_ALERT_TYPE) {
    const { kind, fault, days, ends_on: endsOn } = data;
    if (kind === 'REPEAT' && typeof fault === 'string' && typeof days === 'number') {
      translated.title = say(ALERT_SENTENCES.warrantyRepeat, { days: number(days) });
      translated.body = say(ALERT_SENTENCES.warrantyRepeatBody, { fault: say(fault) });
    } else if (kind === 'ENDING' && typeof endsOn === 'string') {
      const date = new Intl.DateTimeFormat(language, { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(endsOn));
      translated.body = say(ALERT_SENTENCES.warrantyEndingBody, { date });
    } else if (kind === 'LONG_REPAIR' && typeof fault === 'string') {
      // The owner named the fault.
      translated.body = say(ALERT_SENTENCES.warrantyRepairBody, { fault });
    }
  } else if (alert.type === INSURANCE_ALERT_TYPE) {
    const { kind, km, days, body, place } = data;
    if (kind === 'GUIDE' && typeof km === 'number') {
      translated.body = say(INSURANCE_SENTENCES.guideBody, { km: number(km), place: typeof place === 'string' ? place : say(INSURANCE_SENTENCES.place) });
    } else if (kind === 'RENEW' && typeof km === 'number' && typeof days === 'number') {
      const sentence = Object.entries(INSURANCE_SENTENCES).find(([name]) => name === body)?.[1];
      translated.title = say(INSURANCE_SENTENCES.renewTitle, { days: number(days) });
      if (sentence) translated.body = say(sentence, { km: number(km) });
    }
  }
  return translated;
}

/** Chinese and Japanese sentences follow each other without a space. */
function join(language: Language, ...sentences: string[]): string {
  return sentences.join(language === 'ja' || language.startsWith('zh') ? '' : ' ');
}

/** The car stands in Korea, so its clock is Korean in every language. */
function koreanClock(ms: number, language: Language): string {
  return new Intl.DateTimeFormat(language, {
    timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(ms);
}
