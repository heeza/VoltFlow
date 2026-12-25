import { randomBytes, randomUUID } from 'crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ruleOwnerCapReachedSql } from '../../src/modules/automation/automation-sql';
import { encryptToken } from '../../src/modules/tesla/crypto/token-cipher';
import { PostgresTeslaAccountRepository } from '../../src/modules/tesla/oauth/tesla-account.repository';
import { loadTeslaConfig } from '../../src/modules/tesla/tesla.config';
import { TeslaVehicleSyncService } from '../../src/modules/tesla/vehicles/tesla-vehicle-sync.service';
import { unmetered } from '../tesla-usage.fixture';
import { probePostgres, requireOrSkip, testId } from './helpers';

const DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
const reachable = await probePostgres(DATABASE_URL);
requireOrSkip('Postgres', reachable);

const KEY = randomBytes(32);

describe.skipIf(!reachable)('Vehicle sync on resale', () => {
  let pool: Pool;
  const sellerId = randomUUID();
  const buyerId = randomUUID();
  const vin = `5YJ3E1EA${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
  let sellerVehicle: string;

  async function insertUser(id: string): Promise<string> {
    await pool.query('INSERT INTO users (id, email, auth_provider) VALUES ($1, $2, $3)', [id, `${testId('itest-')}@example.invalid`, 'itest']);
    const token = encryptToken('tesla-access', KEY);
    const account = await pool.query(
      `INSERT INTO tesla_accounts (user_id, tesla_user_sub, region, access_token_enc, refresh_token_enc, token_expires_at)
       VALUES ($1, $2, 'na', $3, $3, NOW() + INTERVAL '1 hour') RETURNING id`,
      [id, testId('sub-'), token],
    );
    return account.rows[0].id as string;
  }

  function syncService(accessType?: string): TeslaVehicleSyncService {
    const config = loadTeslaConfig({ NODE_ENV: 'test', TESLA_FLEET_API_ENABLED: 'true', TESLA_CLIENT_ID: 'client', TOKEN_ENCRYPTION_KEY: KEY.toString('hex') });
    const body = JSON.stringify({ response: [{ vin, id: 4242, display_name: '새 차', ...(accessType ? { access_type: accessType } : {}) }] });
    return new TeslaVehicleSyncService(config, { request: async () => ({ status: 200, body, headers: {} }) }, new PostgresTeslaAccountRepository(pool), pool, unmetered);
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL, max: 2, application_name: 'voltflow-itest' });
    const sellerAccount = await insertUser(sellerId);
    await insertUser(buyerId);
    const vehicle = await pool.query(
      'INSERT INTO vehicles (tesla_account_id, vin, tesla_vehicle_id) VALUES ($1, $2, 4242) RETURNING id',
      [sellerAccount, vin],
    );
    sellerVehicle = vehicle.rows[0].id as string;
    await pool.query(
      `INSERT INTO automation_rules (vehicle_id, name, trigger_type, trigger_config, conditions, actions)
       VALUES ($1, 'unlock at home', 'SCHEDULE', '{"cron":"0 7 * * *"}', '[]', '[{"type":"TESLA_COMMAND","command":"unlock","params":{}}]')`,
      [sellerVehicle],
    );
    await pool.query(
      `INSERT INTO temporary_keys (vehicle_id, created_by, access_token, allowed_scopes, expires_at)
       VALUES ($1, $2, $3, '{unlock}', NOW() + INTERVAL '1 day')`,
      [sellerVehicle, sellerId, testId('hash-')],
    );
  });

  afterAll(async () => {
    if (pool) {
      await pool.query('DELETE FROM users WHERE id = ANY($1)', [[sellerId, buyerId]]).catch(() => undefined);
      await pool.end();
    }
  });

  it('never lets a shared driver take the owner\'s car', async () => {
    const buyerAccounts = await pool.query('SELECT id FROM tesla_accounts WHERE user_id = $1', [buyerId]);
    const result = await syncService('DRIVER').syncAccount(buyerAccounts.rows[0].id as string);
    expect(result).toMatchObject({ attempted: true, synced: 0, vehicleIds: [] });
    const owner = await pool.query('SELECT vin FROM vehicles WHERE id = $1', [sellerVehicle]);
    expect(owner.rows[0].vin).toBe(vin);
    const rules = await pool.query('SELECT is_enabled FROM automation_rules WHERE vehicle_id = $1', [sellerVehicle]);
    expect(rules.rows).toEqual([{ is_enabled: true }]);
  });

  it('gives the buyer a fresh vehicle and leaves the seller history, rules and keys behind', async () => {
    const buyerAccounts = await pool.query('SELECT id FROM tesla_accounts WHERE user_id = $1', [buyerId]);
    const result = await syncService().syncAccount(buyerAccounts.rows[0].id as string);

    expect(result).toMatchObject({ attempted: true, synced: 1 });
    const buyerVehicle = (result as { vehicleIds: string[] }).vehicleIds[0];
    expect(buyerVehicle).not.toBe(sellerVehicle);

    const retired = await pool.query('SELECT vin FROM vehicles WHERE id = $1', [sellerVehicle]);
    expect(retired.rows[0].vin).toBe(`${vin}#retired:${sellerVehicle}`);
    const rules = await pool.query('SELECT is_enabled FROM automation_rules WHERE vehicle_id = $1', [sellerVehicle]);
    expect(rules.rows).toEqual([{ is_enabled: false }]);
    const keys = await pool.query('SELECT revoked_at FROM temporary_keys WHERE vehicle_id = $1', [sellerVehicle]);
    expect(keys.rows[0].revoked_at).not.toBeNull();
  });

  it('does not count the sold car\'s disabled rules against the seller\'s Free rule quota', async () => {
    const reached = await pool.query(ruleOwnerCapReachedSql, [sellerId, 1]);
    expect(reached.rows[0].reached).toBe(false);
  });

  it('keeps the same row when the same user syncs again', async () => {
    const buyerAccounts = await pool.query('SELECT id FROM tesla_accounts WHERE user_id = $1', [buyerId]);
    const first = await syncService().syncAccount(buyerAccounts.rows[0].id as string);
    const second = await syncService().syncAccount(buyerAccounts.rows[0].id as string);
    expect((second as { vehicleIds: string[] }).vehicleIds).toEqual((first as { vehicleIds: string[] }).vehicleIds);
  });

  it('lets the seller delete their account although their keys sit on a retired vehicle', async () => {
    await expect(pool.query('DELETE FROM users WHERE id = $1', [sellerId])).resolves.toBeDefined();
  });
});
