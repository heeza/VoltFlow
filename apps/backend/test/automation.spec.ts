import { entitlementsFor } from './entitlement.fixture';
import { randomUUID } from 'crypto';
import { describe, expect, it } from 'vitest';
import { AutomationController } from '../src/modules/automation/automation.controller';
import { InMemoryAutomationStore } from '../src/modules/automation/automation.repository';
import { matchesCron, parseCron } from '../src/modules/automation/cron';
import { AutomationEngine } from '../src/modules/automation/automation-engine.service';
import { AutomationEvaluatorService } from '../src/modules/automation/automation-evaluator.service';
import { MetNorwayWeatherProvider } from '../src/modules/automation/weather-provider';
import { TeslaCommandService } from '../src/modules/tesla/commands/tesla-command.service';
import type { HttpTransport } from '../src/modules/tesla/http/http-transport';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import { unmetered } from './tesla-usage.fixture';

const schedule = {
  name: 'Commute',
  trigger_type: 'SCHEDULE',
  trigger_config: { cron: '50 7 * * 1-5' },
  actions: [{ type: 'PUSH_NOTIFY', message: 'Ready' }],
};

describe('KST cron', () => {
  it('matches lists, ranges and steps in the local calendar', () => {
    const cron = parseCron('0,40-55/5 7 * 12 1-5')!;
    expect(matchesCron(cron, new Date('2026-12-07T22:50:30Z'))).toBe(true);
    expect(matchesCron(cron, new Date('2026-12-07T22:51:00Z'))).toBe(false);
    expect(matchesCron(cron, new Date('2026-12-11T22:50:00Z'))).toBe(false);
  });

  it('honors cron day-of-month or weekday and accepts 7 as Sunday', () => {
    const cron = parseCron('*/15 7 8 * 7')!;
    expect(matchesCron(cron, new Date('2026-12-07T22:15:00Z'))).toBe(true);
    expect(matchesCron(cron, new Date('2026-12-05T22:15:00Z'))).toBe(true);
    expect(matchesCron(cron, new Date('2026-12-08T22:15:00Z'))).toBe(false);
  });

  it.each(['* * * *', '60 * * * *', '*/0 * * * *', '1-0 * * * *', '* * * 0 *', '*, * * * *'])(
    'rejects invalid expression %s',
    (cron) => expect(parseCron(cron)).toBeNull(),
  );
});

describe('automation API', () => {
  const userId = randomUUID();
  const vehicleId = randomUUID();

  it('creates, patches, lists and deletes only within a vehicle', async () => {
    const api = new AutomationController(new InMemoryAutomationStore(), entitlementsFor('PRO'));
    const rule = await api.create(userId, vehicleId, schedule);
    await expect(api.get(randomUUID(), rule.id)).rejects.toMatchObject({ status: 404 });
    await expect(api.patch(userId, vehicleId, rule.id, { is_enabled: false })).resolves.toMatchObject({ is_enabled: false });
    await expect(api.list(vehicleId)).resolves.toHaveLength(1);
    await api.remove(vehicleId, rule.id);
    await expect(api.runs(vehicleId, rule.id, {})).rejects.toMatchObject({ status: 404 });
  });

  it.each([
    { ...schedule, trigger_config: { cron: '0 0 * * *', timezone: 'UTC' } },
    { ...schedule, trigger_type: 'VEHICLE_EVENT', trigger_config: { event: 'UNLOCKED' } },
    { ...schedule, cooldown_mins: 0 },
    { ...schedule, actions: Array(6).fill(schedule.actions[0]) },
    { ...schedule, actions: [{ type: 'TESLA_COMMAND', command: 'wake_up', params: {} }] },
    { ...schedule, actions: [{ type: 'TESLA_COMMAND', command: 'charge_limit', params: { percent: 110 } }] },
    { ...schedule, conditions: [{ field: 'soc', op: '<=', value: '50' }] },
    { ...schedule, conditions: [{ field: 'sentryMode', op: '>', value: true }] },
  ])('rejects invalid rule input %#', async (input) => {
    const api = new AutomationController(new InMemoryAutomationStore(), entitlementsFor('PRO'));
    await expect(api.create(userId, vehicleId, input)).rejects.toMatchObject({ status: 400 });
  });

  it('needs a plan to create a rule and half an hour between runs that send a command', async () => {
    const free = new AutomationController(new InMemoryAutomationStore(), entitlementsFor('FREE'));
    await expect(free.create(userId, vehicleId, schedule)).rejects.toMatchObject({
      status: 402, response: { error: 'plan_limit', feature: 'automationRules', limit: 0 },
    });
    const pro = new AutomationController(new InMemoryAutomationStore(), entitlementsFor('PRO'));
    const command = { ...schedule, actions: [{ type: 'TESLA_COMMAND', command: 'lock' }] };
    await expect(pro.create(userId, vehicleId, { ...command, cooldown_mins: 29 })).rejects.toMatchObject({
      status: 400, response: { error: 'invalid_automation_cooldown' },
    });
    await expect(pro.create(userId, vehicleId, { ...command, cooldown_mins: 30 })).resolves.toHaveProperty('id');
    const push = { ...schedule, actions: [{ type: 'PUSH_NOTIFY', message: '알림' }], cooldown_mins: 1 };
    await expect(pro.create(userId, vehicleId, push)).resolves.toHaveProperty('id');
  });

  it('limits concurrent creates to 20 rules', async () => {
    const api = new AutomationController(new InMemoryAutomationStore(), entitlementsFor('PRO'));
    const results = await Promise.allSettled(Array.from({ length: 21 }, () => api.create(userId, vehicleId, schedule)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(20);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({ reason: { status: 409 } });
  });
});

describe('automation weather and schedule evaluation', () => {
  const vehicle = randomUUID();

  it('leaves weather unknown when disabled or unavailable and shares a grid-cell cache until expiry', async () => {
    const calls: Array<{ url: string; headers: Record<string, string> }> = [];
    const transport: HttpTransport = {
      async request({ url, headers }) {
        calls.push({ url, headers });
        return {
          status: calls.length === 1 ? 200 : 503,
          body: JSON.stringify({
            properties: {
              timeseries: [
                { time: '2026-12-29T05:00:00Z', data: { instant: { details: { air_temperature: 4.5 } } } },
                { time: '2026-12-29T06:00:00Z', data: { instant: { details: { air_temperature: 6.0 } } } },
              ],
            },
          }),
        };
      },
    };
    const disabled = new MetNorwayWeatherProvider(transport, false);
    await expect(disabled.temperature(37.561, 126.981)).resolves.toBeNull();
    expect(calls).toHaveLength(0);
    const weather = new MetNorwayWeatherProvider(transport, true);
    const now = Date.parse('2026-12-29T05:10:00Z');
    weather.clock = () => now;
    await expect(weather.temperature(37.561, 126.981)).resolves.toBe(4.5);
    await expect(weather.temperature(37.562, 126.982)).resolves.toBe(4.5);
    const firstUrl = new URL(calls[0].url);
    expect(firstUrl.hostname).toBe('api.met.no');
    expect(firstUrl.pathname).toBe('/weatherapi/locationforecast/2.0/compact');
    expect(firstUrl.searchParams.get('lat')).toBe('37.56');
    expect(firstUrl.searchParams.get('lon')).toBe('126.98');
    expect(calls[0].headers['User-Agent']).toContain('VoltFlow');
    expect(calls).toHaveLength(1);
    weather.clock = () => now + 600_000;
    await expect(weather.temperature(37.562, 126.982)).resolves.toBeNull();
    expect(calls).toHaveLength(2);
    expect(new AutomationEvaluatorService().evaluateAll(
      [{ field: 'weatherTempC', op: '!=', value: 5 }], { weatherTempC: null },
    )).toBe(false);
  });

  it('fires once per matched minute and applies cooldown between minutes', async () => {
    const store = new InMemoryAutomationStore();
    const api = new AutomationController(store, entitlementsFor('PRO'));
    const rule = await api.create(randomUUID(), vehicle, {
      ...schedule, trigger_config: { cron: '* * * * *' }, cooldown_mins: 2,
    });
    const engine = memoryEngine(store);
    const current = new Date(Math.ceil(Date.now() / 60_000) * 60_000);
    await Promise.all([engine.evaluate(current), memoryEngine(store).evaluate(current)]);
    await engine.evaluate(new Date(+current + 60_000));
    await engine.evaluate(new Date(+current + 120_000));
    const page = await api.runs(vehicle, rule.id, { limit: '1', offset: '1' });
    expect(page.items).toMatchObject([{ fired_at: current, outcomes: [{ status: 'succeeded' }] }]);
    expect(store.notifications.size).toBe(2);
    await expect(api.runs(vehicle, rule.id, { limit: '51' })).rejects.toMatchObject({ status: 400 });
  });

  it('resumes pending alerts and records an interrupted command without dispatching it again', async () => {
    const store = new InMemoryAutomationStore();
    const api = new AutomationController(store, entitlementsFor('PRO'));
    const rule = await api.create(randomUUID(), vehicle, {
      ...schedule, trigger_config: { cron: '* * * * *' },
      actions: [{ type: 'TESLA_COMMAND', command: 'climate_on', params: {} }, schedule.actions[0]],
    });
    const current = new Date(Math.ceil(Date.now() / 60_000) * 60_000);
    const interrupted = (await store.recordEvaluation(rule, current, current))!;
    interrupted.outcomes[0] = { status: 'dispatching' };
    await store.saveRun(interrupted);
    await memoryEngine(store).evaluate(new Date(+current + 60_000));
    expect((await api.runs(vehicle, rule.id, {})).items).toMatchObject([
      { outcomes: [{ status: 'uncertain' }, { status: 'succeeded' }] },
    ]);
    expect(store.notifications.size).toBe(1);
  });
});

function memoryEngine(store: InMemoryAutomationStore) {
  const transport: HttpTransport = { request: async () => { throw new Error('unexpected_live_http'); } };
  const tesla = new TeslaCommandService(loadTeslaConfig({}), transport, { findForDispatch: async () => null }, unmetered);
  return new AutomationEngine(store, new AutomationEvaluatorService(), { temperature: async () => null }, tesla);
}
