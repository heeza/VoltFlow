/**
 * Until when a car's faults are repaired for free or the car itself can be exchanged, counted from its delivery.
 * Days are Korean calendar days, 'YYYY-MM-DD'.
 *
 * Warranty: Tesla's Korean New Vehicle Limited Warranty (tesla-new-vehicle-limited-warranty-ko-kr.pdf, checked
 * 2026-12-28). Tesla has to be told of a fault within the period.
 * Exchange or refund: Motor Vehicle Management Act art. 47-2, read in summaries by BMW Korea, GM Korea and
 * cacacar.com (checked 2026-12-28); the act and the arbitration rules themselves could not be opened.
 */
export const EXCHANGE_LIMIT_KM = 20_000;
export const EXCHANGE_REPAIR_DAYS = 30;
/** A request for arbitration must arrive within two years of delivery. */
const APPLY_YEARS = 2;
const DAY_MS = 86_400_000;
const KST_MS = 9 * 3_600_000;
/** Fewer days say little about how far a car goes in a year. */
const RECENT_DAYS = 30;
const LIFETIME_DAYS = 14;

export type CoverageKind = 'EXCHANGE' | 'BASIC' | 'BATTERY';

export interface CarFacts {
  vin: string;
  modelCode: string | null;
  deliveredOn: string | null;
  odometerKm: number | null;
  /** Where the car stood on the first drive of the last 90 days. */
  recent: { on: string; km: number } | null;
  /** The first drive that ended beyond 20,000 km; null when the car had passed them before VoltFlow knew it. */
  passedExchangeKmOn: string | null;
}

export interface Coverage {
  kind: CoverageKind;
  years: number;
  limitKm: number;
  /** The kilometres depend on a version of the car that VoltFlow cannot tell; these are the lowest. */
  limitKmAtLeast: boolean;
  /** The earlier of the anniversary and the day the kilometres run out at the present pace. Null: passed before VoltFlow knew the car. */
  endsOn: string | null;
  endsBy: 'DATE' | 'KM';
  ended: boolean;
}

export interface Repair {
  requestedOn: string;
  finishedOn: string | null;
  /** The same fault came back after this repair. */
  recurredOn: string | null;
}

export interface FaultInput {
  title: string;
  alertCode: string | null;
  serious: boolean;
  startedOn: string;
  notifiedOn: string | null;
  closed: boolean;
  repairs: Repair[];
}
export interface Fault extends FaultInput {
  id: string;
}

export type FaultStep =
  | 'NEED_REPAIR' | 'IN_REPAIR' | 'WATCH' | 'REPAIR_AGAIN'
  /** The maker must be told in writing that the fault is back before arbitration is possible. */
  | 'NOTIFY'
  | 'CAN_APPLY'
  /** No exchange any more, or its period is unknown; the warranty still counts. */
  | 'WARRANTY_ONLY' | 'CLOSED';

export interface FaultProgress {
  step: FaultStep;
  repairCount: number;
  repairDays: number;
  repairsNeeded: number;
  applyBy: string | null;
}

export function koreanDay(iso: string): string {
  return new Date(Date.parse(iso) + KST_MS).toISOString().slice(0, 10);
}

export function isDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** A 29 February ends on 28 February. */
export function addYears(day: string, years: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const last = new Date(Date.UTC(year + years, month, 0)).getUTCDate();
  return new Date(Date.UTC(year + years, month - 1, Math.min(date, last))).toISOString().slice(0, 10);
}

/** Null until there is enough driving to go by. */
export function kmPerDay(car: CarFacts, today: string): number | null {
  if (car.odometerKm == null) return null;
  if (car.recent) {
    const days = daysBetween(car.recent.on, today);
    if (days >= RECENT_DAYS) return Math.max(0, car.odometerKm - car.recent.km) / days;
  }
  const age = car.deliveredOn ? daysBetween(car.deliveredOn, today) : 0;
  return age >= LIFETIME_DAYS ? car.odometerKm / age : null;
}

function batteryLimit(modelCode: string | null): { km: number; atLeast: boolean } {
  if (modelCode === 'S' || modelCode === 'X') return { km: 240_000, atLeast: false };
  // The Y L is a long-range car; the paper itself names only "Long Range or Performance".
  if (modelCode === 'Y L') return { km: 192_000, atLeast: false };
  return { km: 160_000, atLeast: true };
}

export function coverages(car: CarFacts, today: string): Coverage[] {
  const delivered = car.deliveredOn;
  if (!delivered) return [];
  const pace = kmPerDay(car, today);
  const battery = batteryLimit(car.modelCode);
  const of = (kind: CoverageKind, years: number, limitKm: number, limitKmAtLeast = false): Coverage => {
    const lastDay = addYears(delivered, years);
    const odometer = car.odometerKm;
    const passed = odometer != null && odometer >= limitKm;
    let byKm: string | null = null;
    if (passed) byKm = kind === 'EXCHANGE' ? car.passedExchangeKmOn : null;
    else if (odometer != null && pace) byKm = addDays(today, Math.min(Math.ceil((limitKm - odometer) / pace), 36_500));
    const endsBy = (passed && byKm == null && today <= lastDay) || (byKm != null && byKm < lastDay) ? 'KM' : 'DATE';
    return {
      kind, years, limitKm, limitKmAtLeast, endsBy,
      endsOn: endsBy === 'DATE' ? lastDay : byKm,
      ended: passed || today > lastDay,
    };
  };
  return [of('EXCHANGE', 1, EXCHANGE_LIMIT_KM), of('BASIC', 4, 80_000), of('BATTERY', 8, battery.km, battery.atLeast)];
}

/**
 * Where a fault stands on the way to an exchange or refund. Errs towards "not yet": only what happened inside the
 * period counts, and a repair is as long as the days between handing the car in and hearing that it is done.
 */
export function faultProgress(fault: FaultInput, car: CarFacts, today: string): FaultProgress {
  const needed = fault.serious ? 2 : 3;
  const exchange = coverages(car, today).find((c) => c.kind === 'EXCHANGE');
  const applyBy = car.deliveredOn ? addYears(car.deliveredOn, APPLY_YEARS) : null;
  const end = exchange?.endsOn ?? null;
  const counted = fault.repairs.filter((r) => end != null && r.requestedOn <= end);
  const cut = (day: string) => (end != null && day > end ? end : day);
  const repairDays = counted.reduce((sum, r) => sum + daysBetween(r.requestedOn, cut(r.finishedOn ?? today)), 0);
  const repairCount = counted.filter((r) => r.finishedOn != null && r.finishedOn <= end!).length;
  const last = fault.repairs.at(-1);
  const back = last?.recurredOn != null && end != null && last.recurredOn <= end;
  const told = fault.notifiedOn != null;
  const met = repairDays > EXCHANGE_REPAIR_DAYS || (repairCount >= needed && back && told);

  const step = (): FaultStep => {
    if (fault.closed) return 'CLOSED';
    if (met && applyBy != null && today <= applyBy) return 'CAN_APPLY';
    if (!exchange || exchange.ended) return 'WARRANTY_ONLY';
    if (!last) return 'NEED_REPAIR';
    if (last.finishedOn == null) return 'IN_REPAIR';
    if (last.recurredOn == null) return 'WATCH';
    return repairCount >= needed - 1 && !told ? 'NOTIFY' : 'REPAIR_AGAIN';
  };
  return { step: step(), repairCount, repairDays, repairsNeeded: needed, applyBy };
}
