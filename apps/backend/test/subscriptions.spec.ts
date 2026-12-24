import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PurchaseVerificationService } from '../src/modules/subscriptions/purchase-verification.service';
import { loadPurchaseConfig } from '../src/modules/subscriptions/purchase.config';

const userId = 'a37847ca-0b20-4636-a006-91495d1c3f89';
const googleKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const privateKey = googleKey.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const config = {
  STORE_PURCHASE_APPLE_ENABLED: 'true',
  APPLE_BUNDLE_ID: 'kr.voltflow.app',
  APPLE_PRO_PRODUCT_IDS: 'voltflow_monthly',
  STORE_PURCHASE_GOOGLE_ENABLED: 'true',
  GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL: 'billing@example.test',
  GOOGLE_PLAY_PRIVATE_KEY: privateKey,
  GOOGLE_PLAY_PACKAGE_NAME: 'kr.voltflow.app',
  GOOGLE_PLAY_FOUNDERS_PRODUCT_IDS: 'founders',
};
const jsonPart = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

let certificates: ReturnType<typeof generateCertificates>;

beforeAll(() => { certificates = generateCertificates(); });

function generateCertificates() {
  const dir = mkdtempSync(join(tmpdir(), 'voltflow-store-'));
  try {
    const openssl = (...args: string[]) => execFileSync('openssl', args, { cwd: dir, stdio: 'ignore' });
    const extensions = (name: string, values: string) => writeFileSync(join(dir, name), values);
    const read = (name: string) => readFileSync(join(dir, name));
    extensions('root.cnf', '[req]\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\n[ext]\nbasicConstraints=critical,CA:TRUE\n');
    extensions('issuer.ext', 'basicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign\n1.2.840.113635.100.6.2.1=DER:05:00\n');
    extensions('leaf.ext', 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n1.2.840.113635.100.6.11.1=DER:05:00\n');
    extensions('wrong-leaf.ext', 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n');
    openssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', 'root.key');
    openssl('req', '-new', '-x509', '-key', 'root.key', '-subj', '/CN=Test Root', '-out', 'root.pem', '-days', '3', '-config', 'root.cnf');
    const der = (name: string) => {
      openssl('x509', '-in', `${name}.pem`, '-outform', 'DER', '-out', `${name}.der`);
      return read(`${name}.der`).toString('base64');
    };
    const issue = (name: string, issuer: string, serial: string) => {
      openssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', `${name}.key`);
      openssl('req', '-new', '-key', `${name}.key`, '-subj', `/CN=${name}`, '-out', `${name}.csr`, '-config', 'root.cnf');
      openssl('x509', '-req', '-in', `${name}.csr`, '-CA', `${issuer}.pem`, '-CAkey', `${issuer}.key`,
        '-set_serial', serial, '-out', `${name}.pem`, '-days', '2', '-extfile', `${name}.ext`);
      return der(name);
    };
    const issuer = issue('issuer', 'root', '2');
    const leaf = issue('leaf', 'issuer', '3');
    const wrongLeaf = issue('wrong-leaf', 'issuer', '4');
    return {
      root: read('root.pem').toString(), chain: [leaf, issuer, der('root')],
      privateKey: read('leaf.key'), wrongChain: [wrongLeaf, issuer, der('root')], wrongKey: read('wrong-leaf.key'),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function appleToken(claims = {}, header = {}, key = certificates.privateKey): string {
  const now = Date.now();
  const input = `${jsonPart({ alg: 'ES256', x5c: certificates.chain, ...header })}.${jsonPart({
    bundleId: 'kr.voltflow.app', productId: 'voltflow_monthly', environment: 'Production',
    expiresDate: now + 60_000, signedDate: now, appAccountToken: userId,
    originalTransactionId: '10000001', ...claims,
  })}`;
  const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
  return `${input}.${signature.toString('base64url')}`;
}

function verifier(env = {}) {
  const request = vi.fn();
  const service = new PurchaseVerificationService(loadPurchaseConfig({
    ...config, APPLE_ROOT_CA_PEM: certificates.root, ...env,
  }), { request });
  return { service, request };
}

describe('store purchase verification', () => {
  it('accepts a valid Apple JWS chained to the configured root and tied to the account', () => {
    const { service, request } = verifier();
    expect(service.apple(userId, appleToken())).toMatchObject({
      provider: 'apple', plan: 'PRO', purchaseId: '10000001',
    });
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    ['bad signature', () => appleToken({}, {}, certificates.wrongKey)],
    ['untrusted chain', () => appleToken({}, { x5c: [certificates.chain[0], certificates.chain[2]] })],
    ['wrong certificate purpose', () => appleToken({}, { x5c: certificates.wrongChain }, certificates.wrongKey)],
    ['wrong bundle', () => appleToken({ bundleId: 'other.app' })],
    ['expired', () => appleToken({ expiresDate: Date.now() - 1 })],
    ['revoked', () => appleToken({ revocationDate: Date.now() })],
    ['wrong product', () => appleToken({ productId: 'unknown' })],
    ['wrong account', () => appleToken({ appAccountToken: 'another-account' })],
    ['sandbox in production', () => appleToken({ environment: 'Sandbox' })],
    ['wrong algorithm', () => appleToken({}, { alg: 'HS256' })],
  ])('rejects an Apple purchase with %s', (_reason, token) => {
    expect(() => verifier().service.apple(userId, token())).toThrow(expect.objectContaining({
      response: { error: 'invalid_purchase' }, status: 400,
    }));
  });

  it('accepts sandbox and license-tester purchases only when test purchases are on, with every other check in place', async () => {
    const { service, request } = verifier({ STORE_TEST_PURCHASES_ENABLED: 'true' });
    expect(service.apple(userId, appleToken({ environment: 'Sandbox' }))).toMatchObject({ plan: 'PRO' });
    expect(service.apple(userId, appleToken())).toMatchObject({ plan: 'PRO' });
    expect(() => service.apple(userId, appleToken({ environment: 'Xcode' }))).toThrow();
    expect(() => service.apple(userId, appleToken({ environment: 'Sandbox', appAccountToken: 'another-account' }))).toThrow();
    mockPlayPurchase(request, { testPurchase: {} });
    await expect(service.google(userId, 'opaque-google-token', 'founders')).resolves.toMatchObject({ plan: 'FOUNDERS' });
  });

  describe('App Store notifications', () => {
    const notice = (transaction: string | undefined, renewal?: object, claims = {}) => appleToken({
      notificationType: 'DID_RENEW',
      data: { signedTransactionInfo: transaction, ...(renewal ? { signedRenewalInfo: appleToken(renewal) } : {}) },
      ...claims,
    });

    it('reads a renewal for the account in the transaction', () => {
      const expiresDate = Date.now() + 86_400_000;
      expect(verifier().service.appleNotification(notice(appleToken({ expiresDate })))).toEqual({
        userId, purchase: expect.objectContaining({ plan: 'PRO', purchaseId: '10000001', expiresAt: new Date(expiresDate) }),
      });
    });

    it('ends a refunded purchase on the refund date and keeps the paid period it was about', () => {
      const [revocationDate, expiresDate] = [Date.now() - 1_000, Date.now() + 86_400_000];
      expect(verifier().service.appleNotification(notice(appleToken({ revocationDate, expiresDate })))?.purchase).toMatchObject({
        ended: 'revoked', expiresAt: new Date(revocationDate), periodEnd: new Date(expiresDate),
      });
    });

    it('keeps the plan through the billing grace period of the same subscription only', () => {
      const [expiresDate, grace] = [Date.now() - 1_000, Date.now() + 86_400_000];
      const { service } = verifier();
      const read = (renewal: object) => service.appleNotification(notice(appleToken({ expiresDate }), renewal))?.purchase.expiresAt;
      expect(read({ gracePeriodExpiresDate: grace })).toEqual(new Date(grace));
      expect(read({ gracePeriodExpiresDate: grace, originalTransactionId: '2' })).toEqual(new Date(expiresDate));
    });

    it.each([
      ['a test', () => appleToken({ notificationType: 'TEST', data: { bundleId: 'kr.voltflow.app' } })],
      ['a notice without data', () => appleToken({ notificationType: 'RENEWAL_EXTENSION' })],
      ['another app', () => notice(appleToken({ bundleId: 'other.app' }))],
      ['a purchase without an account', () => notice(appleToken({ appAccountToken: undefined }))],
      ['a replaced plan', () => notice(appleToken({ isUpgraded: true }))],
      ['a free test purchase', () => notice(appleToken({ environment: 'Sandbox' }))],
    ])('changes nothing for %s', (_reason, payload) => {
      expect(verifier().service.appleNotification(payload())).toBeNull();
    });

    it.each([
      ['the notice', () => appleToken({ data: {} }, {}, certificates.wrongKey)],
      ['the transaction', () => notice(appleToken({}, {}, certificates.wrongKey))],
      ['the renewal details', () => appleToken({ data: {
        signedTransactionInfo: appleToken(), signedRenewalInfo: appleToken({}, {}, certificates.wrongKey),
      } })],
    ])('refuses a forged signature on %s', (_part, payload) => {
      expect(() => verifier().service.appleNotification(payload())).toThrow(expect.objectContaining({ status: 400 }));
    });
  });

  it('links a subscription bought again in the Play Store through the expired one, then through its owner here', async () => {
    const { service, request } = verifier();
    const obfuscatedExternalAccountId = createHash('sha256').update(userId).digest('hex');
    mockPlayPurchase(request, { externalAccountIdentifiers: undefined, outOfAppPurchaseContext: {
      expiredExternalAccountIdentifiers: { obfuscatedExternalAccountId },
    } });
    const bought = await service.google(userId, 'token-again', 'founders');
    // Google drops that context once the purchase is acknowledged.
    mockPlayPurchase(request, { externalAccountIdentifiers: undefined });
    await expect(service.google(userId, 'token-again', 'founders', async (id) => id === bought.purchaseId)).resolves.toBeTruthy();
    mockPlayPurchase(request, { externalAccountIdentifiers: undefined });
    await expect(service.google(userId, 'token-again', 'founders')).rejects.toMatchObject({ status: 400 });
  });

  it.each(['EXPIRED', 'ON_HOLD', 'PAUSED'])('reports a Google subscription in state %s as ended', async (state) => {
    const { service, request } = verifier();
    mockPlayPurchase(request, { subscriptionState: `SUBSCRIPTION_STATE_${state}` });
    const [status] = await service.googleStatus('opaque-google-token');
    expect(status.ended).toBe('expired');
    expect(status.expiresAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('has nothing to report for a pending or forgotten Google purchase, and throws when Google fails', async () => {
    const { service, request } = verifier();
    mockPlayPurchase(request, { subscriptionState: 'SUBSCRIPTION_STATE_PENDING' });
    await expect(service.googleStatus('token')).resolves.toEqual([]);
    const oauth = { status: 200, body: JSON.stringify({ access_token: 'test-oauth-token' }) };
    request.mockResolvedValueOnce(oauth).mockResolvedValueOnce({ status: 410, body: '{}' });
    await expect(service.googleStatus('token')).resolves.toEqual([]);
    request.mockResolvedValueOnce(oauth).mockResolvedValueOnce({ status: 500, body: '{}' });
    await expect(service.googleStatus('token')).rejects.toThrow();
  });

  it('keeps both store integrations off by default', async () => {
    const request = vi.fn();
    const service = new PurchaseVerificationService(loadPurchaseConfig({}), { request });
    expect(() => service.apple(userId, appleToken())).toThrow(expect.objectContaining({
      response: { error: 'provider_disabled' }, status: 503,
    }));
    await expect(service.google(userId, 'google-token', 'founders')).rejects.toMatchObject({ status: 503 });
    expect(request).not.toHaveBeenCalled();
  });

  it('signs the Google OAuth assertion and verifies the matching subscription line item', async () => {
    const { service, request } = verifier();
    mockPlayPurchase(request);
    await expect(service.google(userId, 'opaque-google-token', 'founders')).resolves.toMatchObject({
      plan: 'FOUNDERS', provider: 'google',
    });
    const [{ url, body }] = request.mock.calls[0];
    expect(url).toBe('https://oauth2.googleapis.com/token');
    const assertion = new URLSearchParams(body).get('assertion')!;
    const [header, claims, signature] = assertion.split('.');
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toMatchObject({ alg: 'RS256' });
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toMatchObject({
      iss: 'billing@example.test',
      aud: url,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
    });
    expect(verify('RSA-SHA256', Buffer.from(`${header}.${claims}`), googleKey.publicKey, Buffer.from(signature, 'base64url'))).toBe(true);
    expect(request.mock.calls[1][0]).toMatchObject({
      url: 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/kr.voltflow.app/purchases/subscriptionsv2/tokens/opaque-google-token',
      headers: { Authorization: 'Bearer test-oauth-token' },
    });
  });

  it.each([
    ['wrong product', { lineItems: [{ productId: 'other', expiryTime: '2099-01-01T00:00:00Z' }] }],
    ['pending payment', { subscriptionState: 'SUBSCRIPTION_STATE_PENDING' }],
    ['expired line item', { lineItems: [{ productId: 'founders', expiryTime: '2000-01-01T00:00:00Z' }] }],
    ['wrong account', { externalAccountIdentifiers: { obfuscatedExternalAccountId: 'other' } }],
    ['test purchase', { testPurchase: {} }],
  ])('rejects a Google purchase with %s', async (_reason, fields) => {
    const { service, request } = verifier();
    mockPlayPurchase(request, fields);
    await expect(service.google(userId, 'opaque-google-token', 'founders')).rejects.toMatchObject({
      response: { error: 'invalid_purchase' }, status: 400,
    });
  });
});

function mockPlayPurchase(request: ReturnType<typeof vi.fn>, fields = {}) {
  request.mockResolvedValueOnce({ status: 200, body: JSON.stringify({ access_token: 'test-oauth-token', expires_in: 3600 }) });
  request.mockResolvedValueOnce({ status: 200, body: JSON.stringify({
    externalAccountIdentifiers: { obfuscatedExternalAccountId: createHash('sha256').update(userId).digest('hex') },
    lineItems: [{ productId: 'founders', expiryTime: '2099-01-01T00:00:00Z' }],
    subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
    ...fields,
  }) });
}
