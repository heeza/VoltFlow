import type { TeslaCommandName } from '../tesla/commands/tesla-command.catalog';
import type { AutomationCondition, VehicleEvaluationContext } from './automation-evaluator.service';

export const VEHICLE_EVENTS = ['CHARGE_STARTED', 'CHARGE_COMPLETED', 'DRIVE_STARTED', 'PARKED'] as const;
export type VehicleEvent = typeof VEHICLE_EVENTS[number];

export type AutomationTrigger =
  | { trigger_type: 'SCHEDULE'; trigger_config: { cron: string } }
  | { trigger_type: 'GEOFENCE_ENTER' | 'GEOFENCE_EXIT'; trigger_config: { location_id: string } }
  | { trigger_type: 'VEHICLE_EVENT'; trigger_config: { event: VehicleEvent } };

export type AutomationAction =
  | { type: 'PUSH_NOTIFY'; message: string }
  | { type: 'TESLA_COMMAND'; command: TeslaCommandName; params: Record<string, unknown> };

export type RuleSpec = AutomationTrigger & {
  name: string;
  is_enabled: boolean;
  conditions: AutomationCondition[];
  actions: AutomationAction[];
  cooldown_mins: number;
};

export type AutomationRule = RuleSpec & {
  id: string;
  vehicle_id: string;
  created_at: Date;
  last_evaluated_at: Date | null;
  last_triggered_at: Date | null;
};

export interface StoredVehicleContext extends VehicleEvaluationContext {
  lat?: number | null;
  lng?: number | null;
}

export type ActionOutcome = {
  status: 'pending' | 'dispatching' | 'succeeded' | 'failed' | 'uncertain' | 'canceled';
  reason?: string;
  dispatched?: boolean;
  wake?: { accepted: boolean; dispatched: boolean };
};

export interface AutomationRun {
  id: string;
  rule_id: string;
  fired_at: Date;
  started_at: Date;
  finished_at: Date | null;
  actions: AutomationAction[];
  outcomes: ActionOutcome[];
}
