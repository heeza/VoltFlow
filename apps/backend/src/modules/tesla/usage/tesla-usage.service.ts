import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL } from '../../../database/database.tokens';
import { ENTITLEMENTS } from '../../subscriptions/entitlements';
import { TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';
import type { TelemetryMode } from '../fleet/fleet-telemetry-config';
import {
  ADD_SIGNALS_SQL, COUNT_REQUEST_SQL, OUTDATED_CONFIGS_SQL, OWNER_OF_VEHICLE_SQL, reserveSql, START_TRIAL_SQL, STREAMING_CARS_SQL,
  USAGE_OF_USER_SQL, WANTED_MODE_SQL,
} from './tesla-usage-sql';

export const TRIAL_DAYS = 14;
/** Listing cars and setting up telemetry. Far above normal use; it only stops someone repeating the call. */
const REQUESTS_PER_MONTH = 300;
/** Reading the car for the control screen counts as a request too, and stops earlier so that setting up a car stays possible. */
const READS_PER_MONTH = 200;
/** Commands stop here so that the rest of the budget can carry the data cars keep sending. */
const COMMANDS_STOP_AT = 0.9;
const WARN_AT = 0.8;

const LIMITS = {
  commands: ENTITLEMENTS.PRO.teslaCommandsPerMonth,
  wakes: ENTITLEMENTS.PRO.teslaWakesPerMonth,
  signals: ENTITLEMENTS.PRO.teslaSignalsPerMonth,
  requests: READS_PER_MONTH,
} as const;

export const USAGE_REFUSALS = [
  'plan_required', 'connection_unfinished', 'command_limit_reached', 'wake_limit_reached', 'read_limit_reached', 'service_budget_reached',
] as const;
export type UsageRefusal = typeof USAGE_REFUSALS[number];

export function isUsageRefusal(reason: string | undefined): reason is UsageRefusal {
  return USAGE_REFUSALS.some((refusal) => refusal === reason);
}

/**
 * Everything Tesla bills goes past here first: who may use it, how much of the month is used, and how much
 * the whole service has spent. Without a database there are no stored cars either, so nothing is metered.
 */
@Injectable()
export class TeslaUsageService {
  private warned = false;

  constructor(
    @Inject(POSTGRES_POOL) private readonly pool: Pool | null,
    @Inject(TESLA_CONFIG) private readonly config: Pick<TeslaConfig, 'monthlyBudgetUsd'>,
  ) {}

  /** Null when the call may go out; it is then already counted. */
  async reserve(vehicleId: string, kind: 'commands' | 'wakes' | 'requests'): Promise<UsageRefusal | null> {
    if (!this.pool) return null;
    const budget = this.config.monthlyBudgetUsd;
    const row = (await this.pool.query(reserveSql(kind), [vehicleId, LIMITS[kind], budget * COMMANDS_STOP_AT])).rows[0];
    if (!row) return 'plan_required';
    this.warn(row.spent, budget);
    if (row.granted) return null;
    if (!row.paid) return row.trial_available ? 'connection_unfinished' : 'plan_required';
    if (row.spent >= budget * COMMANDS_STOP_AT) return 'service_budget_reached';
    return ({ commands: 'command_limit_reached', wakes: 'wake_limit_reached', requests: 'read_limit_reached' } as const)[kind];
  }

  /** For a request the person asked for. False when they repeated it too often this month. */
  async reserveRequest(userId: string): Promise<boolean> {
    return this.countFor(userId, REQUESTS_PER_MONTH);
  }

  async reserveRequestFor(vehicleId: string, options: { limited: boolean }): Promise<boolean> {
    if (!this.pool) return true;
    const owner = (await this.pool.query(OWNER_OF_VEHICLE_SQL, [vehicleId])).rows[0];
    return owner ? this.countFor(String(owner.user_id), options.limited ? REQUESTS_PER_MONTH : null) : false;
  }

  async addSignals(counts: ReadonlyMap<string, number>): Promise<void> {
    if (!this.pool || counts.size === 0) return;
    await this.pool.query(ADD_SIGNALS_SQL, [[...counts.keys()], [...counts.values()]]);
  }

  /** The telemetry config this car should have now. */
  async modeFor(vehicleId: string): Promise<TelemetryMode> {
    if (!this.pool) return 'FULL';
    return (await this.pool.query<{ mode: TelemetryMode }>(WANTED_MODE_SQL, [LIMITS.signals, vehicleId])).rows[0]?.mode ?? 'OFF';
  }

  /** Cars whose config is not the wanted one; all of them, or one owner's. */
  async outdatedConfigs(userId: string | null = null): Promise<string[]> {
    if (!this.pool) return [];
    return (await this.pool.query<{ id: string }>(OUTDATED_CONFIGS_SQL, [LIMITS.signals, userId])).rows.map(({ id }) => id);
  }

  async streamingCars(userId: string): Promise<string[]> {
    if (!this.pool) return [];
    return (await this.pool.query<{ id: string }>(STREAMING_CARS_SQL, [userId])).rows.map(({ id }) => id);
  }

  /** Called when Tesla accepted a car's first config, so the 14 days start with the first data. */
  async startTrial(vehicleId: string): Promise<void> {
    await this.pool?.query(START_TRIAL_SQL, [vehicleId, TRIAL_DAYS]);
  }

  async usageOf(userId: string) {
    if (!this.pool) return null;
    const row = (await this.pool.query(USAGE_OF_USER_SQL, [userId])).rows[0];
    return {
      trialAvailable: row.trial_available === true,
      usage: {
        commands: { used: Number(row.commands), limit: LIMITS.commands },
        wakes: { used: Number(row.wakes), limit: LIMITS.wakes },
      },
    };
  }

  private async countFor(userId: string, limit: number | null): Promise<boolean> {
    if (!this.pool) return true;
    return (await this.pool.query(COUNT_REQUEST_SQL, [userId, limit])).rows[0].granted === true;
  }

  private warn(spent: number, budget: number): void {
    const over = spent >= budget * WARN_AT;
    if (over && !this.warned) console.warn('tesla_budget_warning', { spentUsd: Number(spent.toFixed(2)), budgetUsd: budget });
    this.warned = over;
  }
}
