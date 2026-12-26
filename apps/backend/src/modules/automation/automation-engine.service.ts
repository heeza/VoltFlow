import { Inject, Injectable } from '@nestjs/common';
import { TeslaCommandService } from '../tesla/commands/tesla-command.service';
import { AutomationEvaluatorService } from './automation-evaluator.service';
import { AUTOMATION_STORE, type AutomationStore } from './automation.repository';
import type { ActionOutcome, AutomationAction, AutomationRule, AutomationRun } from './automation.types';
import { minimumCooldown } from './automation-validation';
import { matchesCron, parseCron } from './cron';
import { withRequestDeadline } from './request-deadline';
import { WEATHER_PROVIDER, type WeatherProvider } from './weather-provider';

const MINUTE = 60_000;
const COMMAND_DEADLINE_MS = 15_000;

function logRuleFailure(rule: AutomationRule, error: unknown): void {
  const code = (error as { code?: unknown } | null)?.code;
  console.error('automation_rule_failed', {
    ruleId: rule.id, vehicleId: rule.vehicle_id,
    error: typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? `database_error_${code}` : 'evaluation_failed',
  });
}

@Injectable()
export class AutomationEngine {
  constructor(
    @Inject(AUTOMATION_STORE) private readonly store: AutomationStore,
    private readonly evaluator: AutomationEvaluatorService,
    @Inject(WEATHER_PROVIDER) private readonly weather: WeatherProvider,
    private readonly commands: TeslaCommandService,
  ) {}

  async evaluate(at?: Date): Promise<void> {
    for (const ruleId of await this.store.enabledRuleIds()) {
      try {
        await this.store.withRuleLock(ruleId, async (store) => {
          const rule = await store.find(ruleId);
          if (!rule?.is_enabled) return;
          try {
            await this.evaluateRule(store, rule, at ?? new Date());
          } catch (error) {
            logRuleFailure(rule, error);
          }
        });
      } catch {
        console.error('automation_rule_lock_failed', { ruleId, error: 'rule_lock_failed' });
      }
    }
  }

  private async evaluateRule(store: AutomationStore, rule: AutomationRule, now: Date): Promise<void> {
    const unfinished = await store.unfinishedRun(rule.id);
    if (unfinished) {
      const pendingCommand = unfinished.actions.some((action, index) =>
        action.type === 'TESLA_COMMAND' && unfinished.outcomes[index].status === 'pending',
      );
      const canResumeCommands = pendingCommand && await this.conditionsPass(store, rule, now);
      await this.execute(store, rule, unfinished, canResumeCommands, now);
    }
    const cursor = rule.last_evaluated_at ?? rule.created_at;
    if (+now <= +cursor) return;
    const cooldownElapsed = !rule.last_triggered_at || +now - +rule.last_triggered_at >=
      Math.max(rule.cooldown_mins, minimumCooldown(rule.actions)) * MINUTE;
    const fireAt = cooldownElapsed ? await this.triggerTime(store, rule, cursor, now) : null;
    const matched = fireAt && await this.conditionsPass(store, rule, now);
    const run = await store.recordEvaluation(rule, now, matched ? fireAt : null);
    if (run) await this.execute(store, rule, run, true, now);
  }

  private async triggerTime(store: AutomationStore, rule: AutomationRule, cursor: Date, now: Date): Promise<Date | null> {
    // shortcut: event-time cursors assume ordered writes, use an ingestion cursor if telemetry backfills are enabled.
    if (rule.trigger_type !== 'SCHEDULE') return store.transition(rule, cursor, now);
    const cron = parseCron(rule.trigger_config.cron);
    if (!cron || !matchesCron(cron, now)) return null;
    const minute = new Date(Math.floor(+now / MINUTE) * MINUTE);
    if (rule.last_evaluated_at && minute <= rule.last_evaluated_at) return null;
    return minute;
  }

  private async conditionsPass(store: AutomationStore, rule: AutomationRule, now: Date): Promise<boolean> {
    if (rule.conditions.length === 0) return true;
    const context = await store.context(rule.vehicle_id, now);
    if (context.lat != null && rule.conditions.some(({ field }) => field === 'locationType')) {
      await store.logLocationUse(rule.vehicle_id, 'AUTOMATION');
    }
    const localConditions = rule.conditions.filter(({ field }) => field !== 'weatherTempC');
    if (!this.evaluator.evaluateAll(localConditions, context)) return false;
    if (localConditions.length !== rule.conditions.length && context.lat != null && context.lng != null) {
      await store.logLocationUse(rule.vehicle_id, 'WEATHER');
      context.weatherTempC = await this.weather.temperature(context.lat, context.lng);
    }
    return this.evaluator.evaluateAll(rule.conditions, context);
  }

  private async execute(
    store: AutomationStore, rule: AutomationRule, run: AutomationRun, allowCommands: boolean, now: Date,
  ): Promise<void> {
    let wake = run.outcomes.find((outcome) => outcome.wake)?.wake;
    for (const [index, action] of run.actions.entries()) {
      const previous = run.outcomes[index];
      if (previous.status === 'dispatching') {
        run.outcomes[index] = { ...previous, status: 'uncertain', reason: 'interrupted_command' };
      } else if (previous.status !== 'pending') {
        continue;
      } else if (action.type === 'PUSH_NOTIFY') {
        // An interrupted DB write can safely retry with the same alert dedupe key.
        try {
          await store.notify(rule, run, index, action.message);
          run.outcomes[index] = { status: 'succeeded' };
        } catch (error) {
          logRuleFailure(rule, error);
          run.outcomes[index] = { status: 'failed', reason: 'alert_write_failed' };
        }
      } else if (!allowCommands) {
        run.outcomes[index] = { status: 'canceled', reason: 'conditions_no_longer_met' };
      } else {
        const state = await store.vehicleState(rule.vehicle_id);
        run.outcomes[index] = { status: 'dispatching' };
        await store.saveRun(run);
        const outcome = await this.dispatch(rule.vehicle_id, action, state, wake);
        run.outcomes[index] = outcome;
        wake = outcome.wake ?? wake;
      }
      await store.saveRun(run);
    }
    run.finished_at = new Date(Math.max(+now, Date.now()));
    await store.saveRun(run);
  }

  private async dispatch(
    vehicleId: string,
    action: Extract<AutomationAction, { type: 'TESLA_COMMAND' }>,
    state: string | null,
    wake: ActionOutcome['wake'],
  ): Promise<ActionOutcome> {
    if (!state) return { status: 'failed', reason: 'vehicle_state_unavailable' };
    try {
      if (state === 'ASLEEP') {
        if (!wake) {
          const { accepted, dispatched } = await withRequestDeadline(this.commands.wakeUp(vehicleId), COMMAND_DEADLINE_MS);
          wake = { accepted, dispatched };
        }
        if (!wake.accepted) return { status: 'failed', reason: 'vehicle_wake_failed', wake };
      }
      const result = await withRequestDeadline(this.commands.send(vehicleId, action.command, action.params), COMMAND_DEADLINE_MS);
      if (result.reason === 'tesla_request_failed') {
        return { status: 'uncertain', dispatched: result.dispatched, reason: 'command_outcome_unknown', wake };
      }
      if (result.accepted) return { status: 'succeeded', dispatched: result.dispatched, wake };
      const reason = result.dispatched ? 'command_not_accepted' : 'command_not_dispatched';
      return { status: 'failed', dispatched: result.dispatched, reason, wake };
    } catch {
      return { status: 'uncertain', reason: 'command_outcome_unknown', wake };
    }
  }
}
