import { PHANTOM_DRAIN_ALERT_TYPE, UNPLUGGED_REMINDER_ALERT_TYPE } from '../alerts/safety-alerts';
import type { Preferences } from './notification.store';

/** The two safety alerts of the product plan; Free users get pushes for exactly one of them. */
export const SAFETY_ALERT_TYPES: readonly string[] = [PHANTOM_DRAIN_ALERT_TYPE, UNPLUGGED_REMINDER_ALERT_TYPE];

/** PHANTOM_DRAIN by default; UNPLUGGED_REMINDER when the user switched PHANTOM_DRAIN off. */
export function freeSafetyAlertType(prefs: Preferences): string {
  return prefs.types[PHANTOM_DRAIN_ALERT_TYPE] === false ? UNPLUGGED_REMINDER_ALERT_TYPE : PHANTOM_DRAIN_ALERT_TYPE;
}

/** True when a Free user may receive this push. Non-safety types are not limited here. */
export function withinFreeSafetyLimit(prefs: Preferences, type: string): boolean {
  return !SAFETY_ALERT_TYPES.includes(type) || type === freeSafetyAlertType(prefs);
}

/** A Free user may not explicitly enable both safety types. */
export function enablesEverySafetyType(types: Record<string, boolean>): boolean {
  return SAFETY_ALERT_TYPES.every((type) => types[type] === true);
}
