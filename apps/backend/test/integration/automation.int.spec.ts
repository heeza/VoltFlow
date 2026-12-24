import { randomBytes, randomUUID } from 'crypto';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../../src/modules/auth/access-token';
import { AuthModule } from '../../src/modules/auth/auth.module';
import { AutomationEngine } from '../../src/modules/automation/automation-engine.service';
import { AutomationEvaluatorService } from '../../src/modules/automation/automation-evaluator.service';
import { AutomationModule } from '../../src/modules/automation/automation.module';
import { PostgresAutomationStore } from '../../src/modules/automation/automation.repository';
import { TeslaCommandService } from '../../src/modules/tesla/commands/tesla-command.service';
import type { HttpTransport } from '../../src/modules/tesla/http/http-transport';
import { loadTeslaConfig } from '../../src/modules/tesla/tesla.config';
import { grantPro, probePostgres, requireOrSkip, testId } from './helpers';

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(databaseUrl);
requireOrSkip('Postgres', reachable);

@Module({ imports: [AuthModule, AutomationModule] })
class TestModule {}

const schedule = {
  name: 'Routine',
  trigger_type: 'SCHEDULE',
  trigger_config: { cron: '* * * * *' },
  actions: [{ type: 'PUSH_NOTIFY', message: 'First' }, { type: 'PUSH_NOTIFY', message: 'Second' }],
};

class TestAutomationStore extends PostgresAutomationStore {
  constructor(pool: Pool, private readonly ids: string[]) { super(pool); }
  override async enabledRuleIds(): Promise<string[]> { return this.ids; }
}

describe.skipIf(!reachable)('automation against Nest and Postgres/PostGIS', () => {
  const user = randomUUID();
  const otherUser = randomUUID();
  const freeUser = randomUUID();
  const secret = randomBytes(32).toString('hex');
  let vehicleId: string;
  let otherVehicleId: string;
  let app: INestApplication;
  let pool: Pool;
  let baseUrl: string;

  async function createAccount(userId: string): Promise<string> {
    await pool.query("INSERT INTO users (id, email, auth_provider, location_consent) VALUES ($1, $2, $3, 'AGREED')", [
      userId, `${testId('automation-')}@example.invalid`, 'itest',
    ]);
    return (await pool.query(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, $3, $3, now() + interval '1 hour') RETURNING id`,
      [userId, testId('sub-'), Buffer.from('itest-ciphertext')],
    )).rows[0].id;
  }

  async function createVehicle(accountId: string, state = 'ASLEEP'): Promise<string> {
    return (await pool.query(
      'INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id, current_state) VALUES ($1, $2, $3, $4) RETURNING id',
      [accountId, testId('AUTOMATION'), 42, state],
    )).rows[0].id;
  }

  async function createLocation(userId: string): Promise<string> {
    return (await pool.query(
      `INSERT INTO user_saved_locations (user_id, name, location_type, location)
       VALUES ($1, 'Home', 'HOME', ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) RETURNING id`,
      [userId, 127, 37.5],
    )).rows[0].id;
  }

  async function request(
    method: string, path = '', body?: unknown, userId: string | null = user, vehicle = vehicleId,
  ): Promise<Response> {
    const headers: Record<string, string> = {};
    if (userId) headers.Authorization = `Bearer ${signAccessToken({ userId }, secret)}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(`${baseUrl}/api/v1/vehicles/${vehicle}/automations${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function createRule(body: unknown): Promise<string> {
    const res = await request('POST', '', body);
    const rule = await res.json();
    expect(res.status, JSON.stringify(rule)).toBe(201);
    return rule.id;
  }

  async function runPage(ruleId: string, suffix = '') {
    const res = await request('GET', `/${ruleId}/runs${suffix}`);
    expect(res.status).toBe(200);
    return res.json();
  }

  function engine(ids: string[], transport?: HttpTransport) {
    const tesla = new TeslaCommandService(
      loadTeslaConfig(transport ? { TESLA_FLEET_API_ENABLED: 'true' } : {}),
      transport ?? { request: async () => { throw new Error('unexpected_live_http'); } },
      { findForDispatch: async () => ({ vehicleRef: 'itest', accessToken: 'itest', expiresAt: new Date(Date.now() + 60_000) }) },
    );
    return new AutomationEngine(new TestAutomationStore(pool, ids), new AutomationEvaluatorService(),
      { temperature: async () => null }, tesla);
  }

  beforeAll(async () => {
    vi.stubEnv('TESLA_PERSISTENCE', 'postgres');
    vi.stubEnv('DATABASE_URL', databaseUrl);
    vi.stubEnv('VOLTFLOW_AUTH_SECRET', secret);
    vi.stubEnv('VOLTFLOW_AUTH_ISSUER', '');
    vi.stubEnv('AUTOMATION_WORKER_ENABLED', 'false');
    vi.stubEnv('TESLA_FLEET_API_ENABLED', 'false');
    pool = new Pool({ connectionString: databaseUrl });
    vehicleId = await createVehicle(await createAccount(user));
    otherVehicleId = await createVehicle(await createAccount(otherUser));
    await grantPro(pool, user);
    await grantPro(pool, otherUser);
    app = await NestFactory.create(TestModule, { logger: false, abortOnError: false });
    app.setGlobalPrefix('api/v1');
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    try {
      await app?.close();
      if (pool) await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[user, otherUser, freeUser]]);
    } finally {
      await pool?.end();
      vi.unstubAllEnvs();
    }
  });

  it('protects CRUD and history with JWT, vehicle ownership and rule ownership', async () => {
    const rule = await createRule(schedule);
    expect((await request('GET', '', undefined, null)).status).toBe(401);
    expect((await request('GET', '', undefined, otherUser)).status).toBe(404);
    expect((await request('GET', `/${rule}`, undefined, otherUser, otherVehicleId)).status).toBe(404);
    expect((await request('GET', `/${rule}/runs`, undefined, otherUser, otherVehicleId)).status).toBe(404);
    expect((await request('DELETE', `/${rule}`, undefined, otherUser, otherVehicleId)).status).toBe(404);
    expect((await request('GET', '/bad-uuid')).status).toBe(404);
    const updated = await request('PATCH', `/${rule}`, { is_enabled: false, name: 'Renamed' });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ id: rule, name: 'Renamed', is_enabled: false });
    expect((await request('DELETE', `/${rule}`)).status).toBe(204);
    expect((await request('GET', `/${rule}`)).status).toBe(404);
  });

  it('caps rules under concurrent Postgres creates', async () => {
    const responses = await Promise.all(Array.from({ length: 21 }, () =>
      request('POST', '', schedule, otherUser, otherVehicleId),
    ));
    expect(responses.map(({ status }) => status).sort()).toEqual([...Array(20).fill(201), 409]);
  });

  it('limits a Free account to one rule across its vehicles, even under concurrent creates', async () => {
    const account = await createAccount(freeUser);
    const [first, second] = [await createVehicle(account), await createVehicle(account)];
    const responses = await Promise.all([first, second].map((vehicle) =>
      request('POST', '', schedule, freeUser, vehicle),
    ));
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 402]);
    const blocked = responses.find(({ status }) => status === 402)!;
    expect(await blocked.json()).toEqual({ error: 'plan_limit', feature: 'automationRules', limit: 1 });
    expect((await request('POST', '', schedule, freeUser, first)).status).toBe(402);
    const { rows: [{ count }] } = await pool.query(
      'SELECT count(*)::int AS count FROM automation_rules WHERE vehicle_id = ANY($1::uuid[])', [[first, second]],
    );
    expect(count).toBe(1);
  });

  it('evaluates GPS transitions across partial samples and successive worker instances', async () => {
    const ownLocation = await createLocation(user);
    const foreignLocation = await createLocation(otherUser);
    const fence = { ...schedule, trigger_type: 'GEOFENCE_ENTER', trigger_config: { location_id: foreignLocation } };
    expect((await request('POST', '', fence)).status).toBe(404);
    const enter = await createRule({
      ...fence, trigger_config: { location_id: ownLocation },
      conditions: [
        { field: 'soc', op: '<=', value: 50 }, { field: 'locationType', op: '==', value: 'HOME' },
        { field: 'outsideTempC', op: '<', value: 5 }, { field: 'sentryMode', op: '==', value: false },
      ],
    });
    const exit = await createRule({ ...fence, trigger_type: 'GEOFENCE_EXIT', trigger_config: { location_id: ownLocation } });
    const start = Date.now() + 5;
    await pool.query(`
      INSERT INTO telemetry_samples (vehicle_id, ts, location, battery_level, outside_temp_c, sentry_mode)
      VALUES ($1, $2, ST_SetSRID(ST_MakePoint(127.02, 37.5), 4326)::geography, 40, 2.5, NULL),
             ($1, $3, NULL, NULL, NULL, false),
             ($1, $4, ST_SetSRID(ST_MakePoint(127, 37.5), 4326)::geography, NULL, NULL, NULL)
    `, [vehicleId, new Date(start), new Date(start + 10), new Date(start + 20)]);
    await engine([enter, exit]).evaluate(new Date(start + 30));
    expect((await runPage(enter)).items).toMatchObject([{ outcomes: [{ status: 'succeeded' }, { status: 'succeeded' }] }]);
    expect((await runPage(exit)).items).toEqual([]);
    await pool.query(`
      INSERT INTO telemetry_samples (vehicle_id, ts, location)
      VALUES ($1, $2, ST_SetSRID(ST_MakePoint(127.02, 37.5), 4326)::geography)
    `, [vehicleId, new Date(start + 60)]);
    await engine([enter, exit]).evaluate(new Date(start + 75));
    await engine([enter, exit]).evaluate(new Date(start + 90));
    expect((await runPage(enter)).items).toHaveLength(1);
    expect((await runPage(exit)).items).toHaveLength(1);
    const alerts = await pool.query(`
      SELECT body, metadata->>'dedupe_key' AS dedupe_key FROM alert_events
      WHERE vehicle_id = $1 AND alert_type = 'AUTOMATION' AND metadata->>'rule_id' = $2 ORDER BY body
    `, [vehicleId, enter]);
    expect(alerts.rows.map(({ body }) => body)).toEqual(['First', 'Second']);
    expect(new Set(alerts.rows.map(({ dedupe_key }) => dedupe_key)).size).toBe(2);
  });

  it('finds all four recorded session events after the previous evaluation', async () => {
    const events = ['CHARGE_STARTED', 'CHARGE_COMPLETED', 'DRIVE_STARTED', 'PARKED'];
    const ids = await Promise.all(events.map((event) => createRule({
      ...schedule, trigger_type: 'VEHICLE_EVENT', trigger_config: { event },
    })));
    const start = Date.now() + 10;
    await engine(ids).evaluate(new Date(start));
    const times = [vehicleId, new Date(start + 10), new Date(start + 20)];
    await pool.query("INSERT INTO charges (vehicle_id, started_at, ended_at, status) VALUES ($1, $2, $3, 'COMPLETED')", times);
    await pool.query("INSERT INTO drives (vehicle_id, started_at, ended_at, status) VALUES ($1, $2, $3, 'COMPLETED')", times);
    await Promise.all([engine(ids).evaluate(new Date(start + 25)), engine(ids).evaluate(new Date(start + 26))]);
    await engine(ids).evaluate(new Date(start + 30));
    const pages = await Promise.all(ids.map((id) => runPage(id)));
    expect(pages.map(({ items }) => items.map(({ fired_at }) => fired_at))).toEqual([
      [times[1].toISOString()], [times[2].toISOString()], [times[1].toISOString()], [times[2].toISOString()],
    ]);
  });

  it('resumes a durable run after restart without repeating its unfinished Tesla dispatch', async () => {
    const actions = [{ type: 'TESLA_COMMAND', command: 'climate_on', params: {} }, schedule.actions[0]];
    const id = await createRule({ ...schedule, actions });
    const store = new PostgresAutomationStore(pool);
    const rule = (await store.find(id))!;
    const start = new Date(Date.now() + 10);
    const interrupted = (await store.recordEvaluation(rule, start, start))!;
    interrupted.outcomes[0] = { status: 'dispatching' };
    await store.saveRun(interrupted);

    await engine([id]).evaluate(new Date(+start + 60_000));
    const page = await runPage(id, '?limit=1&offset=0');
    expect(page.items).toMatchObject([{
      id: interrupted.id, finished_at: expect.any(String),
      outcomes: [{ status: 'uncertain', reason: 'interrupted_command' }, { status: 'succeeded' }],
    }]);
    expect((await runPage(id, '?limit=1&offset=1')).items).toEqual([]);
  });

  it('wakes only for matching commands on an asleep vehicle and records Tesla rejection', async () => {
    const calls: string[] = [];
    const transport: HttpTransport = {
      async request({ url }) {
        calls.push(new URL(url).pathname.split('/').at(-1)!);
        return url.endsWith('/wake_up')
          ? { status: 200, body: '{"response":{"state":"online"}}' }
          : { status: 400, body: '{}' };
      },
    };
    const actions = [{ type: 'TESLA_COMMAND', command: 'climate_on', params: {} }, schedule.actions[0]];
    const denied = await createRule({ ...schedule, actions, conditions: [{ field: 'weatherTempC', op: '<', value: 5 }] });
    const matched = await createRule({ ...schedule, actions });
    const awake = await createRule({ ...schedule, actions });
    const time = new Date(Date.now() + 30);
    await engine([denied], transport).evaluate(time);
    expect(calls).toEqual([]);
    await engine([matched], transport).evaluate(time);
    expect(calls).toEqual(['wake_up', 'auto_conditioning_start']);
    expect((await runPage(matched)).items).toMatchObject([{
      outcomes: [
        { status: 'failed', dispatched: true, wake: { accepted: true, dispatched: true } },
        { status: 'succeeded' },
      ],
    }]);
    await pool.query("UPDATE vehicles SET current_state = 'ONLINE_IDLE' WHERE id = $1", [vehicleId]);
    await engine([awake], transport).evaluate(time);
    expect(calls).toEqual(['wake_up', 'auto_conditioning_start', 'auto_conditioning_start']);
  });
});
