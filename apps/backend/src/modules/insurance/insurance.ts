/**
 * 안전운전 할인: insurers look at the score of a navigation app over the six months before joining.
 * Checked 2026-12-28 on samsungfire.com (auto_insurance_info_24): 500 km in the prior 6 months, 81 points or more, the
 * named insured's own score, and joining halfway through the policy while 3 months or more are left.
 */
export const TARGET_KM = 500;
/** DB takes 61 points of TMAP (its own page, 2026-12-28). For the others 81 is Samsung's rule or not checked. */
export const minScore = (plan: Pick<InsurancePlan, 'navApp' | 'insurer'>) => (plan.insurer === 'DB' && plan.navApp === 'TMAP' ? 61 : 81);
export const SCORE_MONTHS = 6;
export const MID_TERM_MONTHS = 3;
/** Renewal quotes open about a month before the policy ends. */
export const RENEWAL_LEAD_DAYS = 30;
/** After this the numbers the owner typed say too little about the last six months. */
const CHECK_VALID_DAYS = 90;

export const NAV_APPS = ['TMAP', 'NAVER'] as const;
export type NavApp = (typeof NAV_APPS)[number];
export const INSURERS = ['SAMSUNG', 'HYUNDAI', 'DB', 'KB', 'HANA'] as const;
export type Insurer = (typeof INSURERS)[number];

/**
 * The highest discount in percent. Age, score and cover decide the real one, which can be under 1%.
 * thedrive.co.kr 2026-12-07; Samsung and DB also agree with the insurers' own pages (2026-12-28).
 */
export const RATES_AS_OF = '2026-12-07';
export const MAX_RATES: Record<NavApp, Record<Insurer, number>> = {
  TMAP: { SAMSUNG: 23.1, HYUNDAI: 27.0, DB: 25.4, KB: 27.3, HANA: 22.6 },
  NAVER: { SAMSUNG: 20.3, HYUNDAI: 26.3, DB: 22.4, KB: 20.7, HANA: 6.0 },
};

export interface InsurancePlan {
  /** The day the policy ends. Years already gone by are caught up in `insuranceStatus`. */
  renewsOn: string;
  navApp: NavApp;
  insurer: Insurer | null;
  premiumKrw: number | null;
  guide: boolean;
  appliedOn: string | null;
  checked: { at: string; km: number; score: number } | null;
}

/**
 * COLLECT: distance is missing. CHECK: it should be enough, so the owner looks it up. LOW_SCORE: the score is not.
 * APPLY: ask the insurer. REST: the discount is in, and it is too early for the next one.
 */
export type InsurancePhase = 'COLLECT' | 'CHECK' | 'LOW_SCORE' | 'APPLY' | 'REST';

export interface InsuranceStatus {
  renewsOn: string;
  daysLeft: number;
  phase: InsurancePhase;
  /** True while the insurer still takes the discount into the running policy. */
  midTerm: boolean;
  /** Only in REST. */
  restUntil: string | null;
  km: number;
  minScore: number;
  /** The most the discount can give back on this policy, or on the next one when it is too late for this. */
  maxSavingKrw: number | null;
}

/** `guidedKm`: the distance driven with the navigation on since `kmSince`. */
export function insuranceStatus(plan: InsurancePlan, guidedKm: number, today: string): InsuranceStatus {
  const renewsOn = nextRenewal(plan.renewsOn, today);
  const startedOn = addMonths(renewsOn, -12);
  const midTerm = today <= addMonths(renewsOn, -MID_TERM_MONTHS);
  const daysLeft = days(today, renewsOn);
  const checked = validCheck(plan, today);
  const km = Math.round((checked?.km ?? 0) + guidedKm);

  let phase: InsurancePhase;
  const restUntil = restEnd(plan, renewsOn, startedOn);
  if (restUntil && today < restUntil) phase = 'REST';
  else if (checked && checked.km >= TARGET_KM) phase = checked.score >= minScore(plan) ? 'APPLY' : 'LOW_SCORE';
  else phase = km >= TARGET_KM ? 'CHECK' : 'COLLECT';

  const rate = plan.insurer && MAX_RATES[plan.navApp][plan.insurer];
  const share = midTerm && phase !== 'REST' ? Math.min(1, daysLeft / days(startedOn, renewsOn)) : 1;
  return {
    renewsOn, daysLeft, phase, midTerm, km, minScore: minScore(plan), restUntil: phase === 'REST' ? restUntil : null,
    maxSavingKrw: rate && plan.premiumKrw ? Math.floor((plan.premiumKrw * rate * share) / 100 / 1000) * 1000 : null,
  };
}

export const wantsGuide = (plan: InsurancePlan, phase: InsurancePhase) =>
  plan.guide && (phase === 'COLLECT' || phase === 'CHECK' || phase === 'LOW_SCORE');

/** Distance counts from here: the owner's last look at the real number, or six months back. */
export function kmSince(plan: InsurancePlan, today: string): string {
  return validCheck(plan, today)?.at ?? `${addMonths(today, -SCORE_MONTHS)}T00:00:00+09:00`;
}

/** The owner asked the insurer. In the last three months that can only mean the next policy. */
export function applied(plan: InsurancePlan, today: string): InsurancePlan {
  const { renewsOn, midTerm } = insuranceStatus(plan, 0, today);
  return { ...plan, appliedOn: today, renewsOn: midTerm ? renewsOn : addMonths(renewsOn, 12) };
}

/** For an owner who had the discount before VoltFlow: as if asked on the first day of the policy. */
export const appliedAlready = (plan: InsurancePlan, today: string): InsurancePlan =>
  ({ ...plan, appliedOn: addMonths(nextRenewal(plan.renewsOn, today), -12) });

function restEnd(plan: InsurancePlan, renewsOn: string, startedOn: string): string | null {
  if (!plan.appliedOn || plan.appliedOn <= addMonths(startedOn, -MID_TERM_MONTHS)) return null;
  const windowStart = addMonths(renewsOn, -SCORE_MONTHS);
  // The distance behind a late mid-term discount still counts at renewal, so only the last look is left.
  return plan.appliedOn < windowStart ? windowStart : addDays(renewsOn, -RENEWAL_LEAD_DAYS);
}

function validCheck(plan: InsurancePlan, today: string) {
  return plan.checked && days(koreanDate(plan.checked.at), today) <= CHECK_VALID_DAYS ? plan.checked : null;
}

/** The policy ends on this day of the year; the next one that is not over yet. */
function nextRenewal(day: string, today: string): string {
  let next = day;
  for (let years = 1; next < today; years += 1) next = addMonths(day, 12 * years);
  return next;
}

/** Insurers count a policy to the same day of the month, or to the last one of a shorter month. */
export function addMonths(day: string, months: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(date, last))).toISOString().slice(0, 10);
}
export const addDays = (day: string, count: number) => new Date(Date.parse(day) + count * 86_400_000).toISOString().slice(0, 10);
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const koreanDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);

export interface Destination { lat: number; lng: number; name: string | null }

/** Opens the app with the route set. Naver documents its link; TMAP's is only known from other apps that use it. */
export function navUrl(app: NavApp, to: Destination, name: string): string {
  const label = encodeURIComponent(to.name ?? name);
  return app === 'TMAP'
    ? `tmap://route?goalname=${label}&goalx=${to.lng}&goaly=${to.lat}`
    : `nmap://navigation?dlat=${to.lat}&dlng=${to.lng}&dname=${label}&appname=kr.voltflow.app`;
}
