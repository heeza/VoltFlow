import { randomUUID } from 'crypto';
import type { Pool, PoolClient } from 'pg';
import { LOG_LOCATION_USE_SQL } from '../location-consent/location-use-sql';
import { LOAD_VEHICLE_STATE_SQL } from '../tesla/telemetry/telemetry-sql';
import {
  geofenceTransitionSql, insertRuleSql, lockRuleOwnerSql, lockRuleVehicleSql, notifySql, recordEvaluationSql,
  ruleOwnerCapReachedSql, updateRuleSql, vehicleContextSql, vehicleEventSql,
} from './automation-sql';
import type { ActionOutcome, AutomationRule, AutomationRun, RuleSpec, StoredVehicleContext } from './automation.types';

export const AUTOMATION_STORE = Symbol('AUTOMATION_STORE');

export interface AutomationStore {
  list(vehicleId: string): Promise<AutomationRule[]>;
  find(ruleId: string, vehicleId?: string): Promise<AutomationRule | undefined>;
  create(userId: string, vehicleId: string, spec: RuleSpec, limit: number): Promise<AutomationRule | 'plan_limit' | undefined>;
  update(rule: AutomationRule, spec: RuleSpec): Promise<AutomationRule | undefined>;
  remove(vehicleId: string, ruleId: string): Promise<boolean>;
  ownsLocation(userId: string, locationId: string): Promise<boolean>;
  listRuns(ruleId: string, limit: number, offset: number): Promise<AutomationRun[]>;
  withRuleLock<T>(ruleId: string, work: (store: AutomationStore) => Promise<T>): Promise<T | undefined>;
  enabledRuleIds(): Promise<string[]>;
  transition(rule: AutomationRule, after: Date, through: Date): Promise<Date | null>;
  context(vehicleId: string, through: Date): Promise<StoredVehicleContext>;
  logLocationUse(vehicleId: string, kind: 'AUTOMATION' | 'WEATHER'): Promise<void>;
  vehicleState(vehicleId: string): Promise<string | null>;
  recordEvaluation(rule: AutomationRule, now: Date, fireAt: Date | null): Promise<AutomationRun | undefined>;
  unfinishedRun(ruleId: string): Promise<AutomationRun | undefined>;
  saveRun(run: AutomationRun): Promise<void>;
  notify(rule: AutomationRule, run: AutomationRun, index: number, message: string): Promise<void>;
}

function ruleValues(spec: RuleSpec): unknown[] {
  return [
    spec.name, spec.is_enabled, spec.trigger_type, JSON.stringify(spec.trigger_config),
    JSON.stringify(spec.conditions), JSON.stringify(spec.actions), spec.cooldown_mins,
  ];
}

function pendingOutcomes(spec: RuleSpec): ActionOutcome[] {
  return spec.actions.map(() => ({ status: 'pending' }));
}

const lockKey = "hashtextextended('automation-rule:' || $1::text, 0)";

export class PostgresAutomationStore implements AutomationStore {
  constructor(private readonly pool: Pool, private readonly db: Pool | PoolClient = pool) {}

  async list(vehicleId: string): Promise<AutomationRule[]> {
    return (await this.db.query<AutomationRule>(
      'SELECT * FROM automation_rules WHERE vehicle_id = $1 ORDER BY created_at, id', [vehicleId],
    )).rows;
  }

  async find(ruleId: string, vehicleId?: string): Promise<AutomationRule | undefined> {
    return (await this.db.query<AutomationRule>(
      'SELECT * FROM automation_rules WHERE id = $1 AND ($2::uuid IS NULL OR vehicle_id = $2)', [ruleId, vehicleId],
    )).rows[0];
  }

  async create(userId: string, vehicleId: string, spec: RuleSpec, limit: number): Promise<AutomationRule | 'plan_limit' | undefined> {
    const client = await this.pool.connect();
    let discard = false;
    try {
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      await client.query(lockRuleOwnerSql, [userId]);
      await client.query(lockRuleVehicleSql, [vehicleId]);
      if (Number.isFinite(limit)) {
        const { rows: [quota] } = await client.query<{ reached: boolean }>(ruleOwnerCapReachedSql, [userId, limit]);
        if (quota.reached) {
          await client.query('COMMIT');
          return 'plan_limit';
        }
      }
      const result = await client.query<AutomationRule>(insertRuleSql, [vehicleId, ...ruleValues(spec)]);
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK').catch(() => { discard = true; });
      throw error;
    } finally {
      client.release(discard);
    }
  }

  async update(rule: AutomationRule, spec: RuleSpec): Promise<AutomationRule | undefined> {
    return (await this.db.query<AutomationRule>(
      updateRuleSql, [rule.vehicle_id, rule.id, ...ruleValues(spec)],
    )).rows[0];
  }

  async remove(vehicleId: string, ruleId: string): Promise<boolean> {
    const result = await this.db.query('DELETE FROM automation_rules WHERE vehicle_id = $1 AND id = $2', [vehicleId, ruleId]);
    return result.rowCount === 1;
  }

  async ownsLocation(userId: string, locationId: string): Promise<boolean> {
    return (await this.db.query('SELECT 1 FROM user_saved_locations WHERE id = $1 AND user_id = $2', [locationId, userId])).rows.length > 0;
  }

  async listRuns(ruleId: string, limit: number, offset: number): Promise<AutomationRun[]> {
    return (await this.db.query<AutomationRun>(
      'SELECT * FROM automation_runs WHERE rule_id = $1 ORDER BY fired_at DESC LIMIT $2 OFFSET $3',
      [ruleId, limit, offset],
    )).rows;
  }

  async withRuleLock<T>(ruleId: string, work: (store: AutomationStore) => Promise<T>): Promise<T | undefined> {
    const client = await this.pool.connect();
    let locked = false;
    let discard = false;
    try {
      const result = await client.query(`SELECT pg_try_advisory_lock(${lockKey}) AS acquired`, [ruleId]);
      locked = result.rows[0].acquired;
      if (locked) return await work(new PostgresAutomationStore(this.pool, client));
    } catch (error) {
      discard = !locked;
      throw error;
    } finally {
      if (locked) {
        await client.query(`SELECT pg_advisory_unlock(${lockKey})`, [ruleId]).catch(() => { discard = true; });
      }
      client.release(discard);
    }
  }

  async enabledRuleIds(): Promise<string[]> {
    const result = await this.db.query<{ id: string }>('SELECT id FROM automation_rules WHERE is_enabled ORDER BY id');
    return result.rows.map(({ id }) => id);
  }

  async transition(rule: AutomationRule, after: Date, through: Date): Promise<Date | null> {
    const args: unknown[] = [rule.vehicle_id, after, through];
    if (rule.trigger_type === 'VEHICLE_EVENT') {
      return (await this.db.query(vehicleEventSql(rule.trigger_config.event), args)).rows[0].ts;
    }
    if (rule.trigger_type === 'SCHEDULE') return null;
    await this.logLocationUse(rule.vehicle_id, 'AUTOMATION');
    args.push(rule.trigger_config.location_id, rule.trigger_type === 'GEOFENCE_ENTER');
    return (await this.db.query(geofenceTransitionSql, args)).rows[0].ts;
  }

  async context(vehicleId: string, through: Date): Promise<StoredVehicleContext> {
    return (await this.db.query<StoredVehicleContext>(vehicleContextSql, [vehicleId, through])).rows[0];
  }

  async logLocationUse(vehicleId: string, kind: 'AUTOMATION' | 'WEATHER'): Promise<void> {
    await this.db.query(LOG_LOCATION_USE_SQL, [[vehicleId], kind]);
  }

  async vehicleState(vehicleId: string): Promise<string | null> {
    return (await this.db.query(LOAD_VEHICLE_STATE_SQL, [vehicleId])).rows[0]?.current_state ?? null;
  }

  async recordEvaluation(rule: AutomationRule, now: Date, fireAt: Date | null): Promise<AutomationRun | undefined> {
    return (await this.db.query<AutomationRun>(
      recordEvaluationSql, [rule.id, now, fireAt, JSON.stringify(rule.actions), JSON.stringify(pendingOutcomes(rule))],
    )).rows[0];
  }

  async unfinishedRun(ruleId: string): Promise<AutomationRun | undefined> {
    return (await this.db.query<AutomationRun>(
      'SELECT * FROM automation_runs WHERE rule_id = $1 AND finished_at IS NULL ORDER BY fired_at LIMIT 1', [ruleId],
    )).rows[0];
  }

  async saveRun(run: AutomationRun): Promise<void> {
    await this.db.query('UPDATE automation_runs SET outcomes = $2, finished_at = $3 WHERE id = $1', [
      run.id, JSON.stringify(run.outcomes), run.finished_at,
    ]);
  }

  async notify(rule: AutomationRule, run: AutomationRun, index: number, message: string): Promise<void> {
    const dedupe_key = `automation:${rule.id}:${run.fired_at.toISOString()}:${index}`;
    await this.db.query(notifySql, [
      rule.vehicle_id, rule.name, message, JSON.stringify({ dedupe_key, rule_id: rule.id, run_id: run.id }), run.started_at,
    ]);
  }
}

export class InMemoryAutomationStore implements AutomationStore {
  private readonly rules = new Map<string, AutomationRule>();
  private readonly owners = new Map<string, string>();
  private readonly runs = new Map<string, AutomationRun>();
  private readonly locks = new Set<string>();
  readonly notifications = new Map<string, string>();
  readonly locationUses: string[] = [];

  async logLocationUse(_vehicleId: string, kind: 'AUTOMATION' | 'WEATHER'): Promise<void> {
    this.locationUses.push(kind);
  }

  async list(vehicleId: string): Promise<AutomationRule[]> {
    return [...this.rules.values()].filter((rule) => rule.vehicle_id === vehicleId);
  }

  async find(ruleId: string, vehicleId?: string): Promise<AutomationRule | undefined> {
    const rule = this.rules.get(ruleId);
    if (vehicleId === undefined || rule?.vehicle_id === vehicleId) return rule;
  }

  async create(userId: string, vehicleId: string, spec: RuleSpec, limit: number): Promise<AutomationRule | 'plan_limit' | undefined> {
    const rules = [...this.rules.values()];
    if (Number.isFinite(limit) && rules.filter((rule) => this.owners.get(rule.id) === userId).length >= limit) {
      return 'plan_limit';
    }
    if (rules.filter((rule) => rule.vehicle_id === vehicleId).length >= 20) return;
    const rule = {
      ...spec, id: randomUUID(), vehicle_id: vehicleId, created_at: new Date(),
      last_evaluated_at: null, last_triggered_at: null,
    };
    this.rules.set(rule.id, rule);
    this.owners.set(rule.id, userId);
    return rule;
  }

  async update(rule: AutomationRule, spec: RuleSpec): Promise<AutomationRule> {
    const changedTrigger = rule.trigger_type !== spec.trigger_type ||
      JSON.stringify(rule.trigger_config) !== JSON.stringify(spec.trigger_config);
    const now = new Date();
    const updated = {
      ...rule, ...spec,
      last_evaluated_at: changedTrigger || (!rule.is_enabled && spec.is_enabled) ? now : rule.last_evaluated_at,
    };
    this.rules.set(rule.id, updated);
    const pending = await this.unfinishedRun(rule.id);
    if (pending) {
      pending.finished_at = now;
      pending.outcomes = pending.outcomes.map((outcome) =>
        outcome.status === 'pending' ? { status: 'canceled' } :
          outcome.status === 'dispatching' ? { status: 'uncertain' } : outcome,
      );
      await this.saveRun(pending);
    }
    return updated;
  }

  async remove(vehicleId: string, ruleId: string): Promise<boolean> {
    if (!(await this.find(ruleId, vehicleId))) return false;
    for (const [id, run] of this.runs) {
      if (run.rule_id === ruleId) this.runs.delete(id);
    }
    this.owners.delete(ruleId);
    return this.rules.delete(ruleId);
  }

  // shortcut: memory mode has no saved locations or telemetry, use Postgres for stored-state triggers.
  async ownsLocation(): Promise<boolean> { return false; }
  async transition(): Promise<null> { return null; }
  async context(): Promise<StoredVehicleContext> { return {}; }
  async vehicleState(): Promise<null> { return null; }

  async listRuns(ruleId: string, limit: number, offset: number): Promise<AutomationRun[]> {
    return [...this.runs.values()].filter((run) => run.rule_id === ruleId)
      .sort((a, b) => b.fired_at.getTime() - a.fired_at.getTime()).slice(offset, offset + limit);
  }

  async withRuleLock<T>(ruleId: string, work: (store: AutomationStore) => Promise<T>): Promise<T | undefined> {
    if (this.locks.has(ruleId)) return;
    this.locks.add(ruleId);
    try {
      return await work(this);
    } finally {
      this.locks.delete(ruleId);
    }
  }

  async enabledRuleIds(): Promise<string[]> {
    return [...this.rules.values()].filter((rule) => rule.is_enabled).map((rule) => rule.id);
  }

  async recordEvaluation(rule: AutomationRule, now: Date, fireAt: Date | null): Promise<AutomationRun | undefined> {
    rule.last_evaluated_at = now;
    if (!fireAt || [...this.runs.values()].some((run) => run.rule_id === rule.id && +run.fired_at === +fireAt)) return;
    rule.last_triggered_at = now;
    const run = {
      id: randomUUID(), rule_id: rule.id, fired_at: fireAt, started_at: now, finished_at: null,
      actions: rule.actions, outcomes: pendingOutcomes(rule),
    };
    this.runs.set(run.id, structuredClone(run));
    return run;
  }

  async unfinishedRun(ruleId: string): Promise<AutomationRun | undefined> {
    return structuredClone([...this.runs.values()].find((run) => run.rule_id === ruleId && !run.finished_at));
  }

  async saveRun(run: AutomationRun): Promise<void> {
    this.runs.set(run.id, structuredClone(run));
  }

  async notify(rule: AutomationRule, run: AutomationRun, index: number, message: string): Promise<void> {
    this.notifications.set(`${rule.id}:${run.fired_at.toISOString()}:${index}`, message);
  }
}
