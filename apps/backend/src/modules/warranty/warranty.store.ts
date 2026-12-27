import { randomUUID } from 'crypto';
import type { Pool } from 'pg';
import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';
import { buildAlertUpsert } from '../tesla/telemetry/telemetry-sql';
import {
  CAR_FACTS_SQL, CARS_TO_WATCH_SQL, CREATE_FAULT_SQL, DELETE_FAULT_SQL, LIST_FAULTS_SQL, SENT_ALERTS_SQL, SET_DELIVERED_SQL,
  SIGNS_SQL, UPDATE_FAULT_SQL,
} from './warranty-sql';
import type { CarFacts, Fault, FaultInput } from './warranty';

export const WARRANTY_STORE = Symbol('WARRANTY_STORE');
export const WARRANTY_ALERT_TYPE = 'WARRANTY_GUARD';

/** One time the car itself reported a fault. */
export interface Sign {
  code: string;
  title: string;
  at: string;
  odometerKm: number | null;
}

export interface WarrantyStore {
  car(vehicleId: string): Promise<CarFacts | null>;
  setDelivered(vehicleId: string, day: string): Promise<void>;
  /** The last two years, newest first. */
  signs(vehicleId: string): Promise<Sign[]>;
  faults(vehicleId: string): Promise<Fault[]>;
  createFault(vehicleId: string, fault: FaultInput): Promise<string>;
  /** False when this car has no such fault. */
  updateFault(vehicleId: string, id: string, fault: FaultInput): Promise<boolean>;
  deleteFault(vehicleId: string, id: string): Promise<boolean>;
  carsToWatch(): Promise<string[]>;
  sentAlerts(vehicleId: string): Promise<Array<{ key: string; at: string }>>;
  saveAlert(vehicleId: string, alert: AlertEventInput): Promise<void>;
}

const numberOrNull = (value: unknown) => (value == null ? null : Number(value));
const params = (f: FaultInput) =>
  [f.title, f.alertCode, f.serious, f.startedOn, f.notifiedOn, f.closed, JSON.stringify(f.repairs)];

export class PostgresWarrantyStore implements WarrantyStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async car(vehicleId: string): Promise<CarFacts | null> {
    const row = (await this.pool.query(CAR_FACTS_SQL, [vehicleId])).rows[0];
    if (!row) return null;
    return {
      vin: row.vin, modelCode: row.model_code, deliveredOn: row.delivered_on, odometerKm: numberOrNull(row.odometer_km),
      recent: row.recent_on == null ? null : { on: row.recent_on, km: Number(row.recent_km) },
      passedExchangeKmOn: row.passed_on,
    };
  }
  async setDelivered(vehicleId: string, day: string) {
    await this.pool.query(SET_DELIVERED_SQL, [vehicleId, day]);
  }
  async signs(vehicleId: string): Promise<Sign[]> {
    return (await this.pool.query(SIGNS_SQL, [vehicleId])).rows.map((row) => ({ ...row, odometerKm: numberOrNull(row.odometerKm) }));
  }
  async faults(vehicleId: string): Promise<Fault[]> {
    return (await this.pool.query<Fault>(LIST_FAULTS_SQL, [vehicleId])).rows;
  }
  async createFault(vehicleId: string, fault: FaultInput): Promise<string> {
    return (await this.pool.query(CREATE_FAULT_SQL, [vehicleId, ...params(fault)])).rows[0].id;
  }
  async updateFault(vehicleId: string, id: string, fault: FaultInput) {
    return (await this.pool.query(UPDATE_FAULT_SQL, [vehicleId, ...params(fault), id])).rowCount === 1;
  }
  async deleteFault(vehicleId: string, id: string) {
    return (await this.pool.query(DELETE_FAULT_SQL, [vehicleId, id])).rowCount === 1;
  }
  async carsToWatch(): Promise<string[]> {
    return (await this.pool.query(CARS_TO_WATCH_SQL)).rows.map((row) => row.id);
  }
  async sentAlerts(vehicleId: string) {
    return (await this.pool.query<{ key: string; at: string }>(SENT_ALERTS_SQL, [vehicleId, WARRANTY_ALERT_TYPE])).rows;
  }
  async saveAlert(vehicleId: string, alert: AlertEventInput) {
    const statement = buildAlertUpsert(vehicleId, alert);
    await this.pool.query(statement.text, statement.values);
  }
}

/** Without a database, and in tests. Seed it directly. */
export class InMemoryWarrantyStore implements WarrantyStore {
  readonly cars = new Map<string, CarFacts>();
  readonly seen = new Map<string, Sign[]>();
  readonly alerts: Array<{ vehicleId: string; alert: AlertEventInput }> = [];
  private readonly kept = new Map<string, Fault[]>();

  async car(id: string) { return this.cars.get(id) ?? null; }
  async setDelivered(id: string, day: string) {
    const car = this.cars.get(id);
    if (car) this.cars.set(id, { ...car, deliveredOn: day });
  }
  async signs(id: string) { return this.seen.get(id) ?? []; }
  async faults(id: string) { return this.kept.get(id) ?? []; }
  async createFault(vehicle: string, fault: FaultInput) {
    const id = randomUUID();
    this.kept.set(vehicle, [{ ...fault, id }, ...(await this.faults(vehicle))]);
    return id;
  }
  async updateFault(vehicle: string, id: string, fault: FaultInput) {
    const all = await this.faults(vehicle);
    this.kept.set(vehicle, all.map((f) => (f.id === id ? { ...fault, id } : f)));
    return all.some((f) => f.id === id);
  }
  async deleteFault(vehicle: string, id: string) {
    const all = await this.faults(vehicle);
    this.kept.set(vehicle, all.filter((f) => f.id !== id));
    return all.some((f) => f.id === id);
  }
  async carsToWatch() { return [...this.cars.keys()]; }
  async sentAlerts(id: string) {
    return this.alerts.filter((a) => a.vehicleId === id).map(({ alert }) => ({ key: alert.dedupeKey, at: alert.createdAt }));
  }
  async saveAlert(vehicleId: string, alert: AlertEventInput) { this.alerts.push({ vehicleId, alert }); }
}
