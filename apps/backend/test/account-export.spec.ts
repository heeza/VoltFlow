import { expect, it } from 'vitest';
import { entitlementsFor, TEST_USER_ID } from './entitlement.fixture';
import type { VirtualKeyService } from '../src/modules/tesla/virtual-key/virtual-key.service';
import { AccountController } from '../src/modules/users/account.controller';
import * as exportSql from '../src/modules/users/account-export-sql';
import { EXPORT_CAPS, readAccountExport, type AccountExportStore } from '../src/modules/users/account-export.store';
import type { UsersStore } from '../src/modules/users/users.store';

const users = {} as UsersStore;

it('never selects a token, secret or guest usage log column', () => {
  const sql = Object.values(exportSql).join('\n');
  for (const forbidden of ['access_token', '_enc', 'push_token', 'fcm_tokens', 'token_hash', 'auth_subject',
    'store_purchase_id', 'user_refresh', 'user_devices', 'tesla_user_sub', 'SELECT *', 'row_to_json']) {
    expect(sql, forbidden).not.toContain(forbidden);
  }
  expect(sql.match(/usage_logs/g)).toEqual(['usage_logs']);
  expect(sql).toContain('jsonb_array_length(k.usage_logs)');
});

it('reads every section, keeps the newest rows under the cap and flags truncation', async () => {
  const backup = await readAccountExport(async (sql, params) => {
    if (sql === exportSql.EXPORT_PROFILE_SQL) return { rows: [{ id: params[0] }] };
    if (sql === exportSql.EXPORT_PREFERENCES_SQL) return { rows: [] };
    const cap = Number(params[1]);
    return { rows: Array.from({ length: sql === exportSql.EXPORT_DRIVES_SQL ? cap : 1 }, (_, i) => ({ i })) };
  }, TEST_USER_ID, new Date('2026-12-08T00:00:00.000Z'));
  expect(backup).toMatchObject({ format: 'voltflow-backup', version: 1, exportedAt: '2026-12-08T00:00:00.000Z',
    profile: { id: TEST_USER_ID }, notificationPreferences: null, truncated: ['drives'] });
  expect(backup!.drives).toHaveLength(EXPORT_CAPS.drives);
  expect(backup!.charges).toHaveLength(1);
  expect(backup!.batteryHealth).toHaveLength(1);
  expect(await readAccountExport(async () => ({ rows: [] }), TEST_USER_ID)).toBeNull();
});

it('answers 402 for Free, the backup for Pro and 404 for a missing account', async () => {
  const store: AccountExportStore = {
    exportAccount: async (id) => id === TEST_USER_ID ? await readAccountExport(async (sql) =>
      ({ rows: sql === exportSql.EXPORT_PROFILE_SQL ? [{ id }] : [] }), id) : null,
  };
  const keys = {} as VirtualKeyService;
  await expect(new AccountController(users, entitlementsFor('FREE'), store, keys, {} as never).export(TEST_USER_ID))
    .rejects.toMatchObject({ status: 402, response: { error: 'plan_limit', feature: 'dataBackup' } });
  const pro = await new AccountController(users, entitlementsFor('PRO'), store, keys, {} as never).export(TEST_USER_ID);
  expect(pro.profile).toEqual({ id: TEST_USER_ID, plan: 'PRO' });
  await expect(new AccountController(users, entitlementsFor('PRO'), store, keys, {} as never).export('22222222-2222-4222-8222-222222222222'))
    .rejects.toMatchObject({ status: 404 });
});
