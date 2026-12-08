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
    startSoc: 80,
    readings: [{ ts: hoursAfterPark(4), soc: 78 }],
    sentryMode: false,
    ...overrides,
  };
}

function home(overrides: Partial<HomeParkedSnapshot> = {}): HomeParkedSnapshot {
  return { vehicleId: 'vehicle-1', homeName: '집', soc: 45, chargeState: 'Disconnected', ...overrides };
}

describe('Phantom drain', () => {
  it('flags 2% lost over 4 hours with sentry off', () => {
    expect(evaluatePhantomDrain(parked())).toMatchObject({ dropPct: 2, hours: 4, ratePctPerHour: 0.5 });
  });

  it('ignores the same 2% spread over a two-day park', () => {
    expect(evaluatePhantomDrain(parked({ readings: [{ ts: hoursAfterPark(48), soc: 78 }] }))).toBeNull();
  });

  it('ignores 1% lost with sentry off', () => {
    expect(evaluatePhantomDrain(parked({ readings: [{ ts: hoursAfterPark(1), soc: 79 }] }))).toBeNull();
  });

  it('waits for an hour of observation before judging', () => {
    expect(evaluatePhantomDrain(parked({ readings: [{ ts: hoursAfterPark(0.5), soc: 70 }] }))).toBeNull();
  });

  it('uses the sentry-on limit: 4%/4h is normal, 7%/4h is drain', () => {
    expect(evaluatePhantomDrain(parked({ sentryMode: true, readings: [{ ts: hoursAfterPark(4), soc: 76 }] }))).toBeNull();
    expect(
      evaluatePhantomDrain(parked({ sentryMode: true, readings: [{ ts: hoursAfterPark(4), soc: 73 }] })),
    ).toMatchObject({ dropPct: 7, sentryMode: true });
  });

  it('treats unknown sentry like sentry on', () => {
    expect(evaluatePhantomDrain(parked({ sentryMode: null }))).toBeNull();
  });

  it('never fires without a starting SOC or a reading', () => {
    expect(evaluatePhantomDrain(parked({ startSoc: null }))).toBeNull();
    expect(evaluatePhantomDrain(parked({ readings: [] }))).toBeNull();
  });

  it('measures against the latest reading', () => {
    const readings = [
      { ts: hoursAfterPark(2), soc: 79 },
      { ts: hoursAfterPark(4), soc: 77 },
    ];
    expect(evaluatePhantomDrain(parked({ readings }))?.dropPct).toBe(3);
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
    store.parked.push(parked(), parked({ vehicleId: 'vehicle-2', readings: [{ ts: hoursAfterPark(4), soc: 80 }] }));
    store.home.push(home(), home({ vehicleId: 'vehicle-3', soc: 90 }));

    const result = await new SafetyAlertService(store).sweep(REMINDER_NOW, 21);

    expect(result).toEqual({ phantomDrain: 1, unpluggedReminder: 1 });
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

  it('skips the unplugged check outside the reminder hour', async () => {
    const store = new InMemorySafetyAlertStore();
    store.home.push(home());

    const result = await new SafetyAlertService(store).sweep('2026-12-01T05:00:00.000Z', 21);

    expect(result.unpluggedReminder).toBe(0);
    expect(store.alerts.size).toBe(0);
  });
});
