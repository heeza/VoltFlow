import type { Pool } from 'pg';
import type { AlertEventInput } from '../tesla/telemetry/alerts-record.mapper';
import { buildAlertUpsert } from '../tesla/telemetry/telemetry-sql';
import { LOG_LOCATION_USE_SQL } from '../location-consent/location-use-sql';
import { koreanDay } from '../warranty/warranty';
import { kmSince, type InsurancePlan } from './insurance';

export const INSURANCE_STORE = Symbol('INSURANCE_STORE');
export const INSURANCE_ALERT_TYPE = 'INSURANCE_GUARD';

export interface InsuranceStore {
  plan(vehicleId: string): Promise<InsurancePlan | null>;
  save(vehicleId: string, plan: InsurancePlan): Promise<void>;
  remove(vehicleId: string): Promise<void>;
  /** Distance of the drives on which the phone was asked to open its navigation. */
  guidedKm(vehicleId: string, plan: InsurancePlan, today: string): Promise<number>;
  owner(vehicleId: string): Promise<string | null>;
  /** Also writes the location-use record the law asks for. */
  logGuide(vehicleId: string): Promise<void>;
  carsWithPlan(): Promise<string[]>;
  sentAlerts(vehicleId: string): Promise<string[]>;
  saveAlert(vehicleId: string, alert: AlertEventInput): Promise<void>;
}

const DAY = (column: string) => `to_char(${column}, 'YYYY-MM-DD')`;
const PLAN_SQL = `
SELECT ${DAY('renews_on')} AS renews_on, nav_app, insurer, premium_krw, guide, ${DAY('applied_on')} AS applied_on,
       checked_at, checked_km, checked_score
FROM insurance_plans WHERE vehicle_id = $1`;

const SAVE_SQL = `
INSERT INTO insurance_plans (vehicle_id, renews_on, nav_app, insurer, premium_krw, guide, applied_on, checked_at, checked_km, checked_score)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
ON CONFLICT (vehicle_id) DO UPDATE SET renews_on = EXCLUDED.renews_on, nav_app = EXCLUDED.nav_app, insurer = EXCLUDED.insurer,
  premium_krw = EXCLUDED.premium_krw, guide = EXCLUDED.guide, applied_on = EXCLUDED.applied_on,
  checked_at = EXCLUDED.checked_at, checked_km = EXCLUDED.checked_km, checked_score = EXCLUDED.checked_score`;

/** A destination is often set a few minutes before the car moves off. */
const GUIDED_KM_SQL = `
SELECT COALESCE(sum(COALESCE(d.distance_km, d.end_odometer_km - d.start_odometer_km)), 0) AS km
FROM drives d
WHERE d.vehicle_id = $1 AND d.ended_at > $2 AND EXISTS (
  SELECT 1 FROM insurance_guides g
  WHERE g.vehicle_id = d.vehicle_id AND g.sent_at BETWEEN d.started_at - INTERVAL '15 minutes' AND d.ended_at)`;

export class PostgresInsuranceStore implements InsuranceStore {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async plan(vehicleId: string): Promise<InsurancePlan | null> {
    const row = (await this.pool.query(PLAN_SQL, [vehicleId])).rows[0];
    return row ? {
      renewsOn: row.renews_on, navApp: row.nav_app, insurer: row.insurer, premiumKrw: row.premium_krw, guide: row.guide,
      appliedOn: row.applied_on,
      checked: row.checked_at && { at: new Date(row.checked_at).toISOString(), km: row.checked_km, score: row.checked_score },
    } : null;
  }
  async save(vehicleId: string, p: InsurancePlan) {
    await this.pool.query(SAVE_SQL, [vehicleId, p.renewsOn, p.navApp, p.insurer, p.premiumKrw, p.guide, p.appliedOn,
      p.checked?.at ?? null, p.checked?.km ?? null, p.checked?.score ?? null]);
  }
  async remove(vehicleId: string) {
    await this.pool.query(`WITH guides AS (DELETE FROM insurance_guides WHERE vehicle_id = $1)
      DELETE FROM insurance_plans WHERE vehicle_id = $1`, [vehicleId]);
  }
  async guidedKm(vehicleId: string, plan: InsurancePlan, today: string) {
    return Number((await this.pool.query(GUIDED_KM_SQL, [vehicleId, kmSince(plan, today)])).rows[0].km);
  }
  async owner(vehicleId: string) {
    return (await this.pool.query(
      'SELECT a.user_id FROM vehicles v JOIN tesla_accounts a ON a.id = v.tesla_account_id WHERE v.id = $1', [vehicleId],
    )).rows[0]?.user_id ?? null;
  }
  async logGuide(vehicleId: string) {
    await this.pool.query('INSERT INTO insurance_guides (vehicle_id) VALUES ($1) ON CONFLICT DO NOTHING', [vehicleId]);
    await this.pool.query(LOG_LOCATION_USE_SQL, [[vehicleId], 'ALERT']);
  }
  async carsWithPlan() {
    return (await this.pool.query(
      "SELECT v.id FROM insurance_plans p JOIN vehicles v ON v.id = p.vehicle_id WHERE v.vin NOT LIKE '%#retired:%' ORDER BY v.id",
    )).rows.map((row) => row.id);
  }
  async sentAlerts(vehicleId: string) {
    return (await this.pool.query("SELECT metadata->>'dedupe_key' AS key FROM alert_events WHERE vehicle_id = $1 AND alert_type = $2",
      [vehicleId, INSURANCE_ALERT_TYPE])).rows.map((row) => row.key);
  }
  async saveAlert(vehicleId: string, alert: AlertEventInput) {
    const statement = buildAlertUpsert(vehicleId, alert);
    await this.pool.query(statement.text, statement.values);
  }
}

/** Without a database, and in tests. */
export class InMemoryInsuranceStore implements InsuranceStore {
  readonly plans = new Map<string, InsurancePlan>();
  readonly guides: Array<{ vehicleId: string; day: string }> = [];
  readonly alerts: AlertEventInput[] = [];
  km = 0;

  async plan(id: string) { return this.plans.get(id) ?? null; }
  async save(id: string, plan: InsurancePlan) { this.plans.set(id, plan); }
  async remove(id: string) { this.plans.delete(id); }
  async guidedKm() { return this.km; }
  async owner() { return 'owner'; }
  async logGuide(vehicleId: string) { this.guides.push({ vehicleId, day: koreanDay(new Date().toISOString()) }); }
  async carsWithPlan() { return [...this.plans.keys()]; }
  async sentAlerts() { return this.alerts.map((alert) => alert.dedupeKey); }
  async saveAlert(_: string, alert: AlertEventInput) { this.alerts.push(alert); }
}
