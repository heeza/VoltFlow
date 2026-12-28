import { generateKeyPairSync, verify, type KeyObject } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { ApnsSender, FCM_WORKLOAD, FcmSender } from '../src/modules/notifications/push-senders';

const message = { id: 'alert', vehicleId: 'car', title: '차량 알림', body: '내용' };
function verified(token: string, key: KeyObject, alg: 'RS256' | 'ES256') {
  const [header, payload, signature] = token.split('.');
  expect(JSON.parse(Buffer.from(header, 'base64url').toString()).alg).toBe(alg);
  const options = alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' as const } : key;
  expect(verify('sha256', Buffer.from(header + '.' + payload), options, Buffer.from(signature, 'base64url'))).toBe(true);
  return JSON.parse(Buffer.from(payload, 'base64url').toString());
}

it('exchanges a signed RS256 assertion, caches the access token and recognizes unregistered devices', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const post = vi.fn(async (url: string, request: RequestInit) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      const jwt = new URLSearchParams(String(request.body)).get('assertion')!;
      expect(verified(jwt, publicKey, 'RS256')).toMatchObject({ iss: 'test@example.invalid', aud: url,
        scope: 'https://www.googleapis.com/auth/firebase.messaging' });
      return Response.json({ access_token: 'access', expires_in: 3600 });
    }
    expect(url).toBe('https://fcm.googleapis.com/v1/projects/example/messages:send');
    expect(request.headers).toMatchObject({ authorization: 'Bearer access' });
    expect(JSON.parse(String(request.body)).message.token).toBe('device');
    return Response.json({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 });
  });
  const sender = new FcmSender({ PUSH_ENABLED: 'true', FCM_PROJECT_ID: 'example', FCM_CLIENT_EMAIL: 'test@example.invalid',
    FCM_PRIVATE_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString() }, post);
  expect(await sender.send('device', message)).toBe('invalid');
  expect(await sender.send('device', message)).toBe('invalid');
  expect(post).toHaveBeenCalledTimes(3);
});

it('sends without a service account key through workload identity federation and caches the token', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const provider = 'projects/1/locations/global/workloadIdentityPools/pool/providers/server';
  const urls: string[] = [];
  const sender = new FcmSender({ PUSH_ENABLED: 'true', FCM_PROJECT_ID: 'example', FCM_CLIENT_EMAIL: 'push@example.invalid',
    FCM_WORKLOAD_PROVIDER: provider, FCM_PRIVATE_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString() },
  async (input, request) => {
    const url = String(input); urls.push(url);
    const headers = request!.headers as Record<string, string>;
    if (url === 'https://sts.googleapis.com/v1/token') {
      const body = JSON.parse(String(request!.body));
      expect(body.audience).toBe('//iam.googleapis.com/' + provider);
      expect(verified(body.subjectToken, publicKey, 'RS256')).toMatchObject({ iss: FCM_WORKLOAD.issuer,
        sub: FCM_WORKLOAD.subject, aud: body.audience });
      return Response.json({ access_token: 'federated', expires_in: 3600 });
    }
    if (url.startsWith('https://iamcredentials.')) {
      expect(url).toContain('/serviceAccounts/push%40example.invalid:generateAccessToken');
      expect(headers.authorization).toBe('Bearer federated');
      expect(JSON.parse(String(request!.body)).scope).toEqual(['https://www.googleapis.com/auth/firebase.messaging']);
      return Response.json({ accessToken: 'access', expireTime: new Date(Date.now() + 3600_000).toISOString() });
    }
    expect(headers.authorization).toBe('Bearer access');
    return Response.json({ name: 'sent' });
  });
  expect(await sender.send('device', message)).toBe('sent');
  expect(await sender.send('device', message)).toBe('sent');
  expect(urls).toHaveLength(4);
});

it('fails when the federation step is refused', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sender = new FcmSender({ PUSH_ENABLED: 'true', FCM_PROJECT_ID: 'p', FCM_CLIENT_EMAIL: 'e', FCM_WORKLOAD_PROVIDER: 'x',
    FCM_PRIVATE_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString() }, async () => new Response('{}', { status: 403 }));
  await expect(sender.send('device', message)).rejects.toThrow('fcm_auth_failed');
});

it('sends raw ES256 signatures to the sandbox, reuses the JWT and distinguishes invalid tokens from server errors', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  let previous = '';
  const post = vi.fn(async (origin, headers, payload) => {
    expect(origin).toBe('https://api.sandbox.push.apple.com');
    expect(headers[':path']).toBe('/3/device/device');
    expect(headers['apns-topic']).toBe('kr.example');
    const token = headers.authorization.slice(7);
    expect(verified(token, publicKey, 'ES256').iss).toBe('team');
    expect(JSON.parse(payload).aps).toEqual({ alert: { title: message.title, body: message.body }, sound: 'default' });
    if (previous) { expect(token).toBe(previous); return { status: 500, reason: 'InternalServerError' }; }
    previous = token;
    return { status: 400, reason: 'BadDeviceToken' };
  });
  const sender = new ApnsSender({ PUSH_ENABLED: 'true', APNS_TEAM_ID: 'team', APNS_KEY_ID: 'kid', APNS_BUNDLE_ID: 'kr.example',
    APNS_PRIVATE_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString() }, post);
  expect(await sender.send('device', message)).toBe('invalid');
  expect(await sender.send('device', message)).toBe('failed');
});

it('keeps both transports offline by default', async () => {
  const transport = vi.fn();
  expect(await new FcmSender({}, transport).send('device', message)).toBe('disabled');
  expect(await new ApnsSender({}, transport).send('device', message)).toBe('disabled');
  expect(transport).not.toHaveBeenCalled();
});

it('refreshes cached provider credentials before expiry', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-02-01T12:00:00Z'));
  try {
    const fcmKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    const apnsKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
    const credentials = { PUSH_ENABLED: 'true', FCM_PROJECT_ID: 'p', FCM_CLIENT_EMAIL: 'issuer',
      FCM_PRIVATE_KEY: fcmKey.export({ format: 'pem', type: 'pkcs8' }).toString(), APNS_KEY_ID: 'k',
      APNS_TEAM_ID: 't', APNS_BUNDLE_ID: 'b', APNS_PRODUCTION: 'true',
      APNS_PRIVATE_KEY: apnsKey.export({ format: 'pem', type: 'pkcs8' }).toString() };
    let exchanges = 0;
    const fcm = new FcmSender(credentials, async url => {
      if (String(url).startsWith('https://oauth2.')) {
        exchanges++;
        return Response.json({ access_token: 'access', expires_in: 3600 });
      }
      return Response.json({ name: 'sent' });
    });
    const tokens: string[] = [];
    const apns = new ApnsSender(credentials, async (origin, headers) => {
      expect(origin).toBe('https://api.push.apple.com');
      tokens.push(headers.authorization);
      return { status: 410 };
    });
    for (const minute of [0, 10, 59.5]) {
      vi.setSystemTime(Date.parse('2026-02-01T12:00:00Z') + minute * 60_000);
      expect(await fcm.send('token', message)).toBe('sent');
      expect(await apns.send('token', message)).toBe('invalid');
    }
    expect(exchanges).toBe(2);
    expect(tokens[0]).toBe(tokens[1]);
    expect(tokens[2]).not.toBe(tokens[0]);
  } finally { vi.useRealTimers(); }
});

it('sends a route so that the phone can open it, and not later than it is useful', async () => {
  const route = { ...message, openUrl: 'tmap://route?goalx=127&goaly=37' };
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey, ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
  const pem = (key: KeyObject) => key.export({ format: 'pem', type: 'pkcs8' }).toString();
  let sent: any;
  const fcm = new FcmSender({ PUSH_ENABLED: 'true', FCM_PROJECT_ID: 'p', FCM_CLIENT_EMAIL: 'e', FCM_PRIVATE_KEY: pem(rsa) }, async (url, request) => {
    if (String(url).includes('oauth2')) return Response.json({ access_token: 'access', expires_in: 3600 });
    sent = JSON.parse(String(request!.body)).message;
    return Response.json({ name: 'sent' });
  });
  expect(await fcm.send('device', route)).toBe('sent');
  // A notification part would keep Android from waking the app.
  expect(sent).toEqual({ token: 'device', android: { priority: 'HIGH', ttl: '180s' },
    data: { alertId: 'alert', vehicleId: 'car', title: message.title, body: message.body, openUrl: route.openUrl } });

  const post = vi.fn(async (_origin: string, _headers: Record<string, string>, _payload: string) => ({ status: 200 }));
  const apns = new ApnsSender({ PUSH_ENABLED: 'true', APNS_TEAM_ID: 't', APNS_KEY_ID: 'k', APNS_BUNDLE_ID: 'b', APNS_PRIVATE_KEY: pem(ec) }, post as never);
  expect(await apns.send('device', route)).toBe('sent');
  const [, headers, payload] = post.mock.calls[0];
  expect(Number(headers['apns-expiration']) - Date.now() / 1000).toBeLessThanOrEqual(180);
  expect(JSON.parse(payload)).toMatchObject({ openUrl: route.openUrl, aps: { alert: { title: message.title } } });
});
