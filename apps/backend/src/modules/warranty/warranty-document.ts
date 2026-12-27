import { daysBetween, faultProgress, koreanDay, type CarFacts, type Fault } from './warranty';
import { koreanDate } from './warranty-alerts';
import type { Sign } from './warranty.store';

export type DocumentKind = 'service' | 'notice';
/** A service message is read by a person; the rest is summed up in the count. */
const LISTED_SIGNS = 10;
const MODEL_NAMES: Record<string, string> = { S: 'Model S', X: 'Model X', '3': 'Model 3', Y: 'Model Y', 'Y L': 'Model Y L' };

/**
 * The record of one fault as Korean text, in whatever language the app is: Tesla Korea and the arbitration board read it.
 * It states only what the car sent and what the owner entered, and says which is which.
 */
export function faultDocument(kind: DocumentKind, car: CarFacts, fault: Fault, signs: Sign[], nowIso: string): string {
  const today = koreanDay(nowIso);
  const own = fault.alertCode ? signs.filter((s) => s.code === fault.alertCode) : [];
  const days = new Set(own.map((s) => koreanDay(s.at))).size;
  const km = (value: number | null) => (value == null ? '' : `, ${Math.floor(value).toLocaleString('ko-KR')} km`);
  const progress = faultProgress(fault, car, today);
  const totalDays = fault.repairs.reduce((sum, r) => sum + daysBetween(r.requestedOn, r.finishedOn ?? today), 0);

  const lines = [
    kind === 'notice' ? '[하자재발통보서에 옮겨 적을 내용]' : '[보증 수리 요청]',
    '',
    `차종: ${(car.modelCode && MODEL_NAMES[car.modelCode]) ?? '테슬라'}`,
    `차대번호: ${car.vin}`,
    ...(car.deliveredOn ? [`인도일: ${koreanDate(car.deliveredOn)}`] : []),
    ...(car.odometerKm == null ? [] : [`주행거리: ${Math.floor(car.odometerKm).toLocaleString('ko-KR')} km (${koreanDate(today)} 기준)`]),
    '',
    `증상: ${fault.title}`,
    `처음 나타난 날: ${koreanDate(fault.startedOn)}`,
  ];
  if (own.length > 0) {
    lines.push('', `차가 보낸 기록 (코드 ${fault.alertCode}): 모두 ${own.length}번, ${days}일`);
    for (const sign of own.slice(0, LISTED_SIGNS)) lines.push(`- ${koreanDate(koreanDay(sign.at))} ${koreanClock(sign.at)}${km(sign.odometerKm)}`);
    if (own.length > LISTED_SIGNS) lines.push(`- 이전 기록 ${own.length - LISTED_SIGNS}번`);
  }
  if (fault.repairs.length > 0) {
    lines.push('', '수리 내역');
    fault.repairs.forEach((repair, i) => {
      lines.push(`${i + 1}차: ${koreanDate(repair.requestedOn)} 접수, `
        + (repair.finishedOn ? `${koreanDate(repair.finishedOn)} 완료 (${daysBetween(repair.requestedOn, repair.finishedOn)}일)` : '수리 중'));
      if (repair.recurredOn) lines.push(`   ${koreanDate(repair.recurredOn)} 같은 증상 재발`);
    });
    lines.push(`누적 수리 기간: ${totalDays}일`);
  }
  lines.push('');
  if (kind === 'notice') {
    lines.push(`위와 같이 ${progress.repairCount}번 수리한 뒤 같은 증상이 다시 나타나 이를 알립니다.`);
  } else {
    lines.push(fault.repairs.length > 0
      ? '수리한 뒤에도 같은 증상이 있어 원인 확인과 보증 수리를 요청합니다.'
      : '원인 확인과 보증 수리를 요청합니다.');
    lines.push('정비 내역서에 증상, 접수일, 완료일을 적어 주세요.');
  }
  return lines.join('\n');
}

function koreanClock(iso: string): string {
  return new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(11, 16);
}
