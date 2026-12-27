import { randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { MAX_DEVICES_PER_USER } from './notifications-sql';
import type { Language } from '../common/language';
import type { PushMessage } from './push-senders';

export const NOTIFICATIONS = Symbol('NOTIFICATIONS');
export const PUSH_SENDERS = Symbol('PUSH_SENDERS');
export type Platform = 'ios' | 'android';
/** `language` is the app's language on that phone. App versions from before the languages send none and get Korean. */
export interface DeviceInput { platform: Platform; pushToken: string; appVersion?: string; language?: Language | null }
export interface RegisteredDevice extends DeviceInput { id: string; userId: string; registration: string }
export interface Preferences { types: Record<string, boolean>; quietHours: { start: string; end: string } | null }
export interface PendingAlert extends PushMessage { userId: string; type: string; severity: string; metadata: Record<string, unknown> | null }
export type Outcome = 'sent' | 'suppressed' | 'no_devices' | 'failed' | 'partial';
export interface NotificationStore {
  register(user: string, device: DeviceInput): Promise<{ id: string }>;
  remove(user: string, id: string, registration?: string): Promise<boolean>;
  preferences(user: string): Promise<Preferences>;
  put(user: string, prefs: Preferences): Promise<Preferences>;
  devices(user: string): Promise<RegisteredDevice[]>;
  claim(): Promise<PendingAlert | undefined>;
  finish(id: string, outcome: Outcome): Promise<void>;
}

export function pushTokenInUse(): HttpException {
  return new HttpException({ error: 'push_token_in_use' }, 409);
}

export class InMemoryNotificationStore implements NotificationStore {
  private readonly registrations = new Map<string, RegisteredDevice>();
  private readonly settings = new Map<string, Preferences>();
  readonly pending: PendingAlert[] = [];
  readonly outcomes = new Map<string, Outcome>();

  async register(user: string, device: DeviceInput) {
    const held = this.registrations.get(device.pushToken);
    // No session store here, so another account's token is always refused.
    if (held && held.userId !== user) throw pushTokenInUse();
    const id = held?.id ?? randomUUID();
    this.registrations.delete(device.pushToken); // re-insert as the newest
    const mine = [...this.registrations.values()].filter(d => d.userId === user);
    if (mine.length >= MAX_DEVICES_PER_USER) this.registrations.delete(mine[0].pushToken);
    this.registrations.set(device.pushToken, { ...device, id, userId: user, registration: randomUUID() });
    return { id };
  }
  async remove(user: string, id: string, registration?: string) {
    for (const d of this.registrations.values()) {
      if (d.userId === user && d.id === id && (!registration || d.registration === registration)) {
        return this.registrations.delete(d.pushToken);
      }
    }
    return false;
  }
  async preferences(user: string) { return this.settings.get(user) ?? { types: {}, quietHours: null }; }
  async put(user: string, prefs: Preferences) {
    this.settings.set(user, prefs);
    return prefs;
  }
  async devices(user: string) { return [...this.registrations.values()].filter(d => d.userId === user); }
  async claim() { return this.pending.shift(); }
  async finish(id: string, outcome: Outcome) { this.outcomes.set(id, outcome); }
}
