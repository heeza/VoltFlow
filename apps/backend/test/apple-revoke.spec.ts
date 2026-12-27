import { generateKeyPairSync, verify } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppleRevokeService } from '../src/modules/users/apple-revoke.service';
import type { ProviderHttpTransport } from '../src/modules/users/provider-http';
import { loadSocialConfig } from '../src/modules/users/social.config';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const config = loadSocialConfig({
  APPLE_CLIENT_IDS: 'kr.voltflow.app', APPLE_SIGN_IN_KEY_ID: 'KEY', APPLE_SIGN_IN_TEAM_ID: 'TEAM',
  // One line, as an .env file holds it.
  APPLE_SIGN_IN_PRIVATE_KEY: pem.replace(/\n/g, '\\n'),
});
type Sent = { url: string; fields: URLSearchParams };

function apple(answers: Array<{ status: number; body: string }>) {
  const sent: Sent[] = [];
  const http: ProviderHttpTransport = {
    request: async (input) => {
      sent.push({ url: input.url, fields: new URLSearchParams(input.body) });
      return answers[sent.length - 1];
    },
  };
  return { sent, http };
}

afterEach(() => vi.restoreAllMocks());

describe('ending an Apple sign-in', () => {
  it('turns the code into a token and revokes it, signed with the Apple key', async () => {
    const { sent, http } = apple([{ status: 200, body: '{"refresh_token":"r1"}' }, { status: 200, body: '' }]);
    await new AppleRevokeService(config, http).revoke('c1.code');
    expect(sent.map((s) => s.url)).toEqual(['https://appleid.apple.com/auth/token', 'https://appleid.apple.com/auth/revoke']);
    expect(sent[0].fields.get('code')).toBe('c1.code');
    expect(sent[1].fields.get('token')).toBe('r1');
    const [head, claims, signature] = sent[1].fields.get('client_secret')!.split('.');
    expect(JSON.parse(Buffer.from(head, 'base64url').toString())).toMatchObject({ alg: 'ES256', kid: 'KEY' });
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toMatchObject({ iss: 'TEAM', sub: 'kr.voltflow.app', aud: 'https://appleid.apple.com' });
    expect(verify('sha256', Buffer.from(`${head}.${claims}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true);
  });

  it('never stands in the way of deleting the account, and logs no code or token', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const refused = apple([{ status: 400, body: '{"error":"invalid_grant"}' }]);
    await new AppleRevokeService(config, refused.http).revoke('secret-code');
    const unset = apple([]);
    await new AppleRevokeService(loadSocialConfig({}), unset.http).revoke('secret-code');
    const junk = apple([]);
    await new AppleRevokeService(config, junk.http).revoke({ code: 1 });
    expect(refused.sent).toHaveLength(1);
    expect(unset.sent).toHaveLength(0);
    expect(junk.sent).toHaveLength(0);
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-code');
  });
});
