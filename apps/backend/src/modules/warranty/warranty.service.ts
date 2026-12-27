import { HttpException, Inject, Injectable } from '@nestjs/common';
import { invalid, record } from '../alerts/alert-input';
import { inLanguage } from '../alerts/alert-language';
import { errorCode } from '../common/log-error';
import type { Language } from '../common/language';
import { faultDocument, type DocumentKind } from './warranty-document';
import { warrantyAlerts } from './warranty-alerts';
import { coverages, faultProgress, isDay, kmPerDay, koreanDay, type FaultInput, type Repair } from './warranty';
import { WARRANTY_STORE, type Sign, type WarrantyStore } from './warranty.store';

const MAX_TITLE = 80;
const MAX_REPAIRS = 20;
const MAX_FAULTS = 100;
/** Tesla has sold cars since 2008. */
const FIRST_DAY = '2008-01-01';

@Injectable()
export class WarrantyService {
  constructor(@Inject(WARRANTY_STORE) private readonly store: WarrantyStore) {}

  async view(vehicleId: string, language: Language, nowIso = new Date().toISOString()) {
    const [car, signs, faults] = await Promise.all([this.car(vehicleId), this.store.signs(vehicleId), this.store.faults(vehicleId)]);
    const today = koreanDay(nowIso);
    const pace = kmPerDay(car, today);
    return {
      today,
      deliveredOn: car.deliveredOn,
      odometerKm: car.odometerKm,
      kmPerDay: pace == null ? null : Math.round(pace * 10) / 10,
      coverages: coverages(car, today),
      signs: groupSigns(signs, language),
      faults: faults.map((fault) => ({ ...fault, ...faultProgress(fault, car, today) })),
    };
  }

  async setDelivered(vehicleId: string, body: unknown, nowIso = new Date().toISOString()) {
    const day = record(body) ? body.deliveredOn : undefined;
    if (!isDay(day) || day < FIRST_DAY || day > koreanDay(nowIso)) invalid('delivered_on');
    await this.store.setDelivered(vehicleId, day);
  }

  async create(vehicleId: string, body: unknown, nowIso = new Date().toISOString()) {
    const fault = parseFault(body, koreanDay(nowIso));
    if ((await this.store.faults(vehicleId)).length >= MAX_FAULTS) throw new HttpException({ error: 'too_many_faults' }, 409);
    return { id: await this.store.createFault(vehicleId, fault) };
  }

  async update(vehicleId: string, id: string, body: unknown, nowIso = new Date().toISOString()) {
    if (!(await this.store.updateFault(vehicleId, id, parseFault(body, koreanDay(nowIso))))) throw notFound();
  }

  async remove(vehicleId: string, id: string) {
    if (!(await this.store.deleteFault(vehicleId, id))) throw notFound();
  }

  async document(vehicleId: string, id: string, kind: unknown, nowIso = new Date().toISOString()) {
    if (kind !== 'service' && kind !== 'notice') invalid('kind');
    const fault = (await this.store.faults(vehicleId)).find((f) => f.id === id);
    if (!fault) throw notFound();
    return { text: faultDocument(kind as DocumentKind, await this.car(vehicleId), fault, await this.store.signs(vehicleId), nowIso) };
  }

  /** One car's failure must not stop the others. */
  async sweep(nowIso: string): Promise<number> {
    let saved = 0;
    for (const id of await this.store.carsToWatch()) {
      try {
        const [car, signs, faults, sent] = await Promise.all([this.car(id), this.store.signs(id), this.store.faults(id), this.store.sentAlerts(id)]);
        for (const alert of warrantyAlerts(car, signs, faults, sent, nowIso)) {
          await this.store.saveAlert(id, alert);
          saved += 1;
        }
      } catch (error) {
        console.error('warranty_sweep_failed', { vehicleId: id, error: errorCode(error) });
      }
    }
    return saved;
  }

  private async car(vehicleId: string) {
    const car = await this.store.car(vehicleId);
    if (!car) throw new HttpException({ error: 'vehicle_not_found' }, 404);
    return car;
  }
}

const notFound = () => new HttpException({ error: 'fault_not_found' }, 404);

/** One entry per code, the latest first. */
function groupSigns(signs: Sign[], language: Language) {
  const groups = new Map<string, Sign[]>();
  for (const sign of signs) groups.set(sign.code, [...(groups.get(sign.code) ?? []), sign]);
  return [...groups].map(([code, all]) => ({
    code,
    title: inLanguage({ type: 'VEHICLE_ALERT_CODE', title: all[0].title, body: '', metadata: null }, language).title,
    titleKo: all[0].title,
    times: all.length,
    days: new Set(all.map((s) => koreanDay(s.at))).size,
    firstAt: all.at(-1)!.at,
    lastAt: all[0].at,
    lastOdometerKm: all[0].odometerKm,
  }));
}

function day(value: unknown, field: string, from: string, today: string): string {
  if (!isDay(value) || value < from || value > today) invalid(field);
  return value;
}
const dayOrNull = (value: unknown, field: string, from: string, today: string) =>
  value == null ? null : day(value, field, from, today);

/** The repairs of one fault follow each other, so each date is no earlier than the one before it. */
export function parseFault(body: unknown, today: string): FaultInput {
  if (!record(body)) invalid('fault');
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > MAX_TITLE || /[\u0000-\u001f]/.test(title)) invalid('title');
  const code = body.alertCode ?? null;
  if (code !== null && (typeof code !== 'string' || !/^[A-Za-z0-9_]{1,64}$/.test(code))) invalid('alert_code');
  if (typeof body.serious !== 'boolean') invalid('serious');
  const startedOn = day(body.startedOn, 'started_on', FIRST_DAY, today);
  const raw = body.repairs ?? [];
  if (!Array.isArray(raw) || raw.length > MAX_REPAIRS) invalid('repairs');
  let earliest = startedOn;
  const repairs = raw.map((item, i): Repair => {
    if (!record(item)) invalid('repairs');
    const requestedOn = earliest = day(item.requestedOn, 'repairs', earliest, today);
    const finishedOn = dayOrNull(item.finishedOn, 'repairs', earliest, today);
    // Only the last repair can still be going on, and a fault comes back only after one.
    if (finishedOn == null && (i < raw.length - 1 || item.recurredOn != null)) invalid('repairs');
    earliest = finishedOn ?? earliest;
    const recurredOn = dayOrNull(item.recurredOn, 'repairs', earliest, today);
    earliest = recurredOn ?? earliest;
    return { requestedOn, finishedOn, recurredOn };
  });
  return {
    title, alertCode: code as string | null, serious: body.serious, startedOn, repairs,
    notifiedOn: dayOrNull(body.notifiedOn, 'notified_on', startedOn, today),
    closed: body.closed === true,
  };
}
