import { describe, expect, it } from 'vitest';
import { InMemorySafetyAlertStore } from '../src/modules/alerts/safety-alert.repository';
import { SafetyAlertService, unpluggedReminderKstHour } from '../src/modules/alerts/safety-alert.service';
import {
  evaluatePhantomDrain,
  isUnpluggedReminderHour,
  shouldRemindUnplugged,
  type HomeParkedSnapshot,
  type ParkedWindow,
} from '../src/modules/alerts/safety-alerts';

const PARK = '2026-12-01T10:00:00.000Z';
const hoursAfterPark = (hours: number) => new Date(Date.parse(PARK) + hours * 3_600_000).toISOString();
/** 21:30 KST on 2026-12-01. */
const REMINDER_NOW = '2026-12-01T12:30:00.000Z';

function parked(overrides: Partial<ParkedWindow> = {}): ParkedWindow {
  return {
    vehicleId: 'vehicle-1',
    parkStartedAt: PARK,
    latest: { ts: hoursAfterPark(4), soc: 78 },
    base: { ts: hoursAfterPark(-0.5), soc: 80 },
    sentryMode: false,
    ...overrides,
  };
}

function home(overrides: Partial<HomeParkedSnapshot> = {}): HomeParkedSnapshot {
  return { vehicleId: 'vehicle-1', homeName: '집', soc: 45, chargeState: 'Disconnected', ...overrides };
}

const latestAt = (hours: number, soc: number) => ({ latest: { ts: hoursAfterPark(hours), soc } });

describe('Phantom drain', () => {
  it('flags 2% lost over 4 hours with sentry off', () => {
    expect(evaluatePhantomDrain(parked())).toEqual({ dropPct: 2, hours: 4, ratePctPerHour: 0.5, sentryMode: false });
  });

  it('ignores 1% lost over 4 hours with sentry off', () => {
    expect(evaluatePhantomDrain(parked(latestAt(4, 79)))).toBeNull();
  });

  it('waits until the car has been parked for the whole 4-hour window', () => {
    expect(evaluatePhantomDrain(parked(latestAt(3.9, 70)))).toBeNull();
  });

  it('judges the trailing window of a long park when the car kept reporting', () => {
    const window = parked({ ...latestAt(48, 75), base: { ts: hoursAfterPark(44), soc: 80 } });
    expect(evaluatePhantomDrain(window)).toMatchObject({ dropPct: 5, ratePctPerHour: 1.25 });
  });

  it('ignores a normal 2% over a two-day sleep with no readings in between', () => {
    expect(evaluatePhantomDrain(parked(latestAt(48, 78)))).toBeNull();
  });

  it('uses the sentry-on limit: 6% in 4h is normal, 7% is drain', () => {
    expect(evaluatePhantomDrain(parked({ sentryMode: true, ...latestAt(4, 74) }))).toBeNull();
    expect(evaluatePhantomDrain(parked({ sentryMode: true, ...latestAt(4, 73) }))).toMatchObject({
      dropPct: 7,
      sentryMode: true,
    });
  });

  it('treats unknown sentry like sentry on', () => {
    expect(evaluatePhantomDrain(parked({ sentryMode: null }))).toBeNull();
  });

  it('never fires without a base SOC or a latest reading', () => {
    expect(evaluatePhantomDrain(parked({ base: null }))).toBeNull();
    expect(evaluatePhantomDrain(parked({ latest: null }))).toBeNull();
  });
});

describe('Unplugged reminder', () => {
  it('reminds at home with SOC at or below 50% and the cable disconnected', () => {
    expect(shouldRemindUnplugged(home({ soc: 50 }))).toBe(true);
    expect(shouldRemindUnplugged(home({ soc: 51 }))).toBe(false);
    expect(shouldRemindUnplugged(home({ chargeState: 'Complete' }))).toBe(false);
  });

  it('never reminds on unknown SOC or charge state', () => {
    expect(shouldRemindUnplugged(home({ soc: null }))).toBe(false);
    expect(shouldRemindUnplugged(home({ chargeState: null }))).toBe(false);
  });

  it('runs only inside the KST reminder hour', () => {
    expect(isUnpluggedReminderHour('2026-12-01T12:00:00.000Z', 21)).toBe(true);
    expect(isUnpluggedReminderHour('2026-12-01T12:59:59.000Z', 21)).toBe(true);
    expect(isUnpluggedReminderHour('2026-12-01T11:59:59.000Z', 21)).toBe(false);
    expect(isUnpluggedReminderHour('2026-12-01T18:00:00.000Z', 21)).toBe(false);
  });

  it('falls back to 21:00 for a missing or invalid configured hour', () => {
    expect(unpluggedReminderKstHour(undefined)).toBe(21);
    expect(unpluggedReminderKstHour('24')).toBe(21);
    expect(unpluggedReminderKstHour('7.5')).toBe(21);
    expect(unpluggedReminderKstHour('20')).toBe(20);
  });
});

describe('SafetyAlertService.sweep', () => {
  it('records both alert types with stable dedupe keys', async () => {
    const store = new InMemorySafetyAlertStore();
    store.parked.push(parked(), parked({ vehicleId: 'vehicle-2', ...latestAt(4, 80) }));
    store.home.push(home(), home({ vehicleId: 'vehicle-3', soc: 90 }));

    const result = await new SafetyAlertService(store).sweep(REMINDER_NOW, 21);

    expect(result).toEqual({ phantomDrain: 1, unpluggedReminder: 1, chargingBay: 0 });
    const saved = [...store.alerts.values()];
    expect(saved.map(({ alert }) => alert.metadata.dedupe_key).sort()).toEqual([
      `phantom_drain:${PARK}`,
      'unplugged_reminder:2026-12-01',
    ]);
    const unplugged = saved.find(({ alert }) => alert.alertType === 'UNPLUGGED_REMINDER')!;
    expect(unplugged.alert.body).toContain('45%');
  });

  it('keeps one row per park window and per KST day across repeated ticks', async () => {
    const store = new InMemorySafetyAlertStore();
    store.parked.push(parked());
    store.home.push(home());
    const service = new SafetyAlertService(store);

    await service.sweep(REMINDER_NOW, 21);
    await service.sweep('2026-12-01T12:45:00.000Z', 21);

    expect(store.alerts.size).toBe(2);
  });

  it('keeps sweeping after one vehicle fails to save', async () => {
    class FlakyStore extends InMemorySafetyAlertStore {
      override async saveAlert(vehicleId: string, alert: Parameters<InMemorySafetyAlertStore['saveAlert']>[1]) {
        if (vehicleId === 'vehicle-broken') throw new Error('write failed');
        return super.saveAlert(vehicleId, alert);
      }
    }
    const store = new FlakyStore();
    store.parked.push(parked({ vehicleId: 'vehicle-broken' }), parked({ vehicleId: 'vehicle-2' }));

    const result = await new SafetyAlertService(store).sweep(REMINDER_NOW, 3);

    expect(result.phantomDrain).toBe(1);
    expect([...store.alerts.values()].map(({ vehicleId }) => vehicleId)).toEqual(['vehicle-2']);
  });

  it('skips the unplugged check outside the reminder hour', async () => {
    const store = new InMemorySafetyAlertStore();
    store.home.push(home());

    const result = await new SafetyAlertService(store).sweep('2026-12-01T05:00:00.000Z', 21);

    expect(result.unpluggedReminder).toBe(0);
    expect(store.alerts.size).toBe(0);
  });
});
