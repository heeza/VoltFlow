import { createHash } from 'crypto';
import { spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { executePartnerRegistration } from '../src/modules/tesla/partner/partner-registration';
import { TESLA_PARTNER_SCOPE_STRING, TESLA_USER_SCOPE_STRING } from '../src/modules/tesla/tesla.constants';

const SECRET = 'super-secret-do-not-print';

function partnerEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'test',
    TESLA_CLIENT_ID: 'test-client-id',
    TESLA_CLIENT_SECRET: SECRET,
    TESLA_DOMAIN: 'api.voltflow.kr',
  };
}

describe('Tesla partner registration runbook', () => {
  it('dry-runs the partner_accounts request and redacts the client secret', async () => {
    let fetched = false;
    const result = await executePartnerRegistration({
      env: partnerEnv(),
      fetchImpl: async () => {
        fetched = true;
        throw new Error('should_not_fetch');
      },
      execute: false,
      confirm: undefined,
      ci: false,
    });
    expect(fetched).toBe(false);
    expect(result.status).toBe('dry_run');
    if (result.status !== 'dry_run') return;
    expect(result.plan.registerUrl).toBe('https://fleet-api.prd.na.vn.cloud.tesla.com/api/1/partner_accounts');
    expect(result.plan.registerBody).toEqual({ domain: 'api.voltflow.kr' });
    expect(result.plan.tokenRequest.scope).toBe(TESLA_PARTNER_SCOPE_STRING);
    expect(result.plan.tokenRequest.client_secret).toBe(`set(len=${SECRET.length})`);
    expect(JSON.stringify(result).includes(SECRET)).toBe(false);
    expect(TESLA_USER_SCOPE_STRING).toContain('vehicle_location');
    expect(TESLA_PARTNER_SCOPE_STRING).not.toContain('offline_access');
  });

  it('refuses execute in CI and without an explicit confirmation', async () => {
    const fetchImpl = (async () => {
      throw new Error('should_not_fetch');
    }) as typeof fetch;
    await expect(
      executePartnerRegistration({ env: partnerEnv(), fetchImpl, execute: true, confirm: 'yes', ci: true }),
    ).rejects.toThrowError('refusing_tesla_call_in_ci');
    await expect(
      executePartnerRegistration({ env: partnerEnv(), fetchImpl, execute: true, confirm: undefined, ci: false }),
    ).rejects.toThrowError('set_TESLA_PARTNER_REGISTER_CONFIRM=yes');
  });

  it('execute returns status codes only', async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? init.body : '';
      calls.push({ url: String(url), body });
      if (String(url).includes('/oauth2/v3/token')) {
        return new Response(JSON.stringify({ access_token: 'partner-access-token' }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const result = await executePartnerRegistration({
      env: partnerEnv(),
      fetchImpl,
      execute: true,
      confirm: 'yes',
      ci: false,
    });
    expect(result).toEqual({
      status: 'registered',
      tokenHttpStatus: 200,
      registerHttpStatus: 200,
      publicKeyHttpStatus: 200,
    });
    expect(JSON.stringify(result).includes(SECRET)).toBe(false);
    expect(JSON.stringify(result).includes('partner-access-token')).toBe(false);
    expect(calls[0].body.includes(SECRET)).toBe(true);
    expect(calls[1].url.endsWith('/api/1/partner_accounts')).toBe(true);
    expect(calls[2].url).toContain('/api/1/partner_accounts/public_key?domain=');
  });

  it('writes a local key pair without printing the private key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'voltflow-key-'));
    try {
      const script = join(__dirname, '../../../scripts/tesla/generate-dev-keypair.sh');
      const result = spawnSync('bash', [script, dir], {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, HOME: process.env.HOME ?? '/tmp' },
      });
      expect(result.status).toBe(0);
      const publicPem = readFileSync(join(dir, 'tesla-public-key.pem'), 'utf8');
      expect(publicPem).toContain('BEGIN PUBLIC KEY');
      expect(publicPem).not.toContain('PRIVATE KEY');
      const privatePem = readFileSync(join(dir, 'tesla-private-key.pem'));
      expect((statSync(join(dir, 'tesla-private-key.pem')).mode & 0o777) === 0o600).toBe(true);
      const privateText = privatePem.toString('utf8');
      expect(result.stdout.includes(privateText)).toBe(false);
      expect((result.stderr ?? '').includes(privateText)).toBe(false);
      expect(result.stdout.includes(createHash('sha256').update(privatePem).digest('hex'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
