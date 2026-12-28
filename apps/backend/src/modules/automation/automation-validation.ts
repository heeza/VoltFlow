import { HttpException } from '@nestjs/common';
import { buildCommandBody, isTeslaCommandName, mayAutomate, TESLA_COMMANDS } from '../tesla/commands/tesla-command.catalog';
import type { AutomationCondition, ComparisonOp } from './automation-evaluator.service';
import { VEHICLE_EVENTS, type AutomationAction, type AutomationTrigger, type RuleSpec, type VehicleEvent } from './automation.types';
import { parseCron } from './cron';

const ruleKeys = ['name', 'is_enabled', 'trigger_type', 'trigger_config', 'conditions', 'actions', 'cooldown_mins'];
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const orderedOps = ['<', '<=', '>', '>='];

type JsonObject = Record<string, unknown>;

export function apiError(error: string, status = 400): never {
  throw new HttpException({ error }, status);
}

export function uuid(value: string, error: string, status = 400): string {
  if (!uuidPattern.test(value)) apiError(error, status);
  return value.toLowerCase();
}

function object(value: unknown, keys: readonly string[], error: string): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) apiError(error);
  if (Object.keys(value).some((key) => !keys.includes(key))) apiError(error);
  return value as JsonObject;
}

function string(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max && value.trim().length > 0 && !value.includes('\0');
}

export function ruleBody(value: unknown): JsonObject {
  return object(value, ruleKeys, 'invalid_automation_rule');
}

/** Every command is billed, so a rule that sends one waits at least this long, whatever it was saved with. */
export function minimumCooldown(actions: AutomationAction[]): number {
  return actions.some(({ type }) => type === 'TESLA_COMMAND') ? 30 : 1;
}

export function parseRule(value: JsonObject): RuleSpec {
  const { name, is_enabled = true, conditions = [], actions, cooldown_mins = 60 } = value;
  if (!string(name, 120)) apiError('invalid_automation_name');
  if (typeof is_enabled !== 'boolean') apiError('invalid_automation_enabled');
  if (typeof cooldown_mins !== 'number' || !Number.isInteger(cooldown_mins) ||
      cooldown_mins < 1 || cooldown_mins > 2_147_483_647) apiError('invalid_automation_cooldown');
  if (!Array.isArray(conditions)) apiError('invalid_automation_conditions');
  if (!Array.isArray(actions) || actions.length < 1 || actions.length > 5) apiError('invalid_automation_actions');
  const parsedActions = actions.map(parseAction);
  if (cooldown_mins < minimumCooldown(parsedActions)) apiError('invalid_automation_cooldown');
  return {
    ...parseTrigger(value.trigger_type, value.trigger_config),
    name: name.trim(), is_enabled, cooldown_mins,
    conditions: conditions.map(parseCondition), actions: parsedActions,
  };
}

function parseTrigger(type: unknown, config: unknown): AutomationTrigger {
  if (type === 'SCHEDULE') {
    const { cron } = object(config, ['cron'], 'invalid_automation_trigger_config');
    if (typeof cron !== 'string' || !parseCron(cron)) apiError('invalid_automation_cron');
    return { trigger_type: type, trigger_config: { cron: cron.trim() } };
  }
  if (type === 'GEOFENCE_ENTER' || type === 'GEOFENCE_EXIT') {
    const { location_id } = object(config, ['location_id'], 'invalid_automation_trigger_config');
    if (typeof location_id !== 'string') apiError('invalid_automation_location_id');
    return { trigger_type: type, trigger_config: { location_id: uuid(location_id, 'invalid_automation_location_id') } };
  }
  if (type === 'VEHICLE_EVENT') {
    const { event } = object(config, ['event'], 'invalid_automation_trigger_config');
    if (!VEHICLE_EVENTS.some((candidate) => candidate === event)) apiError('invalid_automation_vehicle_event');
    return { trigger_type: type, trigger_config: { event: event as VehicleEvent } };
  }
  return apiError('invalid_automation_trigger_type');
}

function parseCondition(input: unknown): AutomationCondition {
  const { field, op, value } = object(input, ['field', 'op', 'value'], 'invalid_automation_condition');
  const numeric = field === 'soc' || field === 'outsideTempC' || field === 'weatherTempC';
  const equality = op === '==' || op === '!=';
  if (numeric ? !equality && !(typeof op === 'string' && orderedOps.includes(op)) : !equality) {
    apiError('invalid_automation_condition');
  }
  if (numeric && typeof value === 'number' && Number.isFinite(value) &&
      (field !== 'soc' || (value >= 0 && value <= 100))) {
    return { field, op: op as ComparisonOp, value };
  }
  if ((field === 'chargeState' || field === 'locationType') && string(value, 100) && equality) return { field, op, value };
  if (field === 'sentryMode' && typeof value === 'boolean' && equality) return { field, op, value };
  return apiError('invalid_automation_condition');
}

function parseAction(input: unknown): AutomationAction {
  const action = object(input, ['type', 'message', 'command', 'params'], 'invalid_automation_action');
  if (action.type === 'PUSH_NOTIFY') {
    const { message } = object(input, ['type', 'message'], 'invalid_automation_action');
    if (!string(message, 1000)) apiError('invalid_automation_message');
    return { type: 'PUSH_NOTIFY', message: message.trim() };
  }
  if (action.type !== 'TESLA_COMMAND') apiError('invalid_automation_action');
  const { command, params = {} } = object(input, ['type', 'command', 'params'], 'invalid_automation_action');
  if (typeof command !== 'string' || !isTeslaCommandName(command) || !mayAutomate(command)) apiError('invalid_automation_command');
  const spec = TESLA_COMMANDS[command];
  const parsed = object(params, 'params' in spec ? spec.params : [], 'invalid_automation_command_params');
  if (!buildCommandBody(command, parsed).ok) apiError('invalid_automation_command_params');
  return { type: 'TESLA_COMMAND', command, params: parsed };
}

export function runPage(input: unknown): { limit: number; offset: number } {
  const { limit = '20', offset = '0' } = object(input, ['limit', 'offset'], 'invalid_automation_pagination');
  if (typeof limit !== 'string' || !/^\d{1,2}$/.test(limit) || Number(limit) < 1 || Number(limit) > 50 ||
      typeof offset !== 'string' || !/^\d+$/.test(offset) || Number(offset) > 2_147_483_647) {
    apiError('invalid_automation_pagination');
  }
  return { limit: Number(limit), offset: Number(offset) };
}
