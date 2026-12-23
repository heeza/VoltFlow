import { sign } from 'node:crypto';
import { postApns } from './apns-http2';

export interface PushMessage { id: string; vehicleId: string; title: string; body: string }
export type Delivery = 'sent' | 'invalid' | 'failed' | 'disabled';
export interface PushSender { send(token: string, message: PushMessage): Promise<Delivery> }

const OAUTH_URL = 'https://oauth2.googleapis.com/token';
const now = () => Math.floor(Date.now() / 1000);

function jwt(alg: 'ES256' | 'RS256', key: string, claims: object, kid?: string): string {
  const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const unsigned = encode({ alg, typ: 'JWT', kid }) + '.' + encode(claims);
  const signature = sign('sha256', Buffer.from(unsigned), {
    key: key.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363',
  });
  return unsigned + '.' + signature.toString('base64url');
}

export class FcmSender implements PushSender {
  private cached?: { value: string; expires: number };
  constructor(private readonly env: NodeJS.ProcessEnv = process.env, private readonly post = fetch) {}

  private async accessToken(email: string, key: string): Promise<string> {
    const time = now();
    if (this.cached && this.cached.expires > time + 60) return this.cached.value;
    const assertion = jwt('RS256', key, { iss: email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: OAUTH_URL, iat: time, exp: time + 3600 });
    const response = await this.post(OAUTH_URL, { method: 'POST', signal: AbortSignal.timeout(10_000), redirect: 'error',
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
    if (!response.ok) throw new Error('fcm_auth_failed');
    const data = await response.json();
    if (typeof data.access_token !== 'string' || !data.access_token || !Number.isFinite(data.expires_in)) {
      throw new Error('fcm_invalid_auth_response');
    }
    this.cached = { value: data.access_token, expires: time + Math.min(3600, data.expires_in) };
    return this.cached.value;
  }

  async send(token: string, m: PushMessage): Promise<Delivery> {
    if (this.env.PUSH_ENABLED !== 'true') return 'disabled';
    const { FCM_PROJECT_ID: project, FCM_CLIENT_EMAIL: email, FCM_PRIVATE_KEY: key } = this.env;
    if (!project || !email || !key) return 'failed';
    const bearer = await this.accessToken(email, key);
    const response = await this.post('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(project) + '/messages:send', {
      method: 'POST', signal: AbortSignal.timeout(10_000), redirect: 'error',
      headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token, notification: { title: m.title, body: m.body },
        data: { alertId: m.id, vehicleId: m.vehicleId } } }),
    });
    if (response.ok) return 'sent';
    if (response.status === 404) return 'invalid';
    const data = await response.json().catch(() => null);
    if (response.status === 401) this.cached = undefined;
    return data?.error?.details?.some((detail: { errorCode?: string }) => detail?.errorCode === 'UNREGISTERED') ? 'invalid' : 'failed';
  }
}

export class ApnsSender implements PushSender {
  private cached?: { value: string; issued: number };
  constructor(private readonly env: NodeJS.ProcessEnv = process.env, private readonly post = postApns) {}

  private bearer(team: string, kid: string, key: string): string {
    const time = now();
    if (!this.cached || this.cached.issued + 50 * 60 <= time) {
      this.cached = { value: jwt('ES256', key, { iss: team, iat: time }, kid), issued: time };
    }
    return this.cached.value;
  }

  async send(token: string, m: PushMessage): Promise<Delivery> {
    if (this.env.PUSH_ENABLED !== 'true') return 'disabled';
    const { APNS_TEAM_ID: team, APNS_KEY_ID: kid, APNS_PRIVATE_KEY: key, APNS_BUNDLE_ID: topic } = this.env;
    if (!team || !kid || !key || !topic) return 'failed';
    const origin = this.env.APNS_PRODUCTION === 'true' ? 'https://api.push.apple.com' : 'https://api.sandbox.push.apple.com';
    const result = await this.post(origin, {
      ':method': 'POST', ':path': '/3/device/' + encodeURIComponent(token), authorization: 'bearer ' + this.bearer(team, kid, key),
      'apns-topic': topic, 'apns-push-type': 'alert', 'content-type': 'application/json',
    }, JSON.stringify({ aps: { alert: { title: m.title, body: m.body }, sound: 'default' }, alertId: m.id, vehicleId: m.vehicleId }));
    if (result.status === 200) return 'sent';
    if (result.reason === 'ExpiredProviderToken') this.cached = undefined;
    return result.status === 410 || result.reason === 'BadDeviceToken' ? 'invalid' : 'failed';
  }
}
