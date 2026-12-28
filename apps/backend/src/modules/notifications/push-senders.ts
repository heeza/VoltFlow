import { sign } from 'node:crypto';
import { postApns } from './apns-http2';

export interface PushMessage { id: string; vehicleId: string; title: string; body: string; /** Opened on the phone itself, such as a route in a navigation app. Worth nothing minutes later. */ openUrl?: string }
export type Delivery = 'sent' | 'invalid' | 'failed' | 'disabled';
export interface PushSender { send(token: string, message: PushMessage): Promise<Delivery> }

const OAUTH_URL = 'https://oauth2.googleapis.com/token';
const STS_URL = 'https://sts.googleapis.com/v1/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
/** The identity this server presents to Google when no service account key exists (apps/mobile/README.md, 푸시 알림). */
export const FCM_WORKLOAD = { issuer: 'https://voltflow.co.kr', subject: 'voltflow-server', keyId: 'voltflow-push' };
const OPEN_WITHIN_S = 180;
const now = () => Math.floor(Date.now() / 1000);

export function jwt(alg: 'ES256' | 'RS256', key: string, claims: object, kid?: string): string {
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
    const provider = this.env.FCM_WORKLOAD_PROVIDER;
    const token = provider ? await this.federatedToken(provider, email, key, time) : await this.serviceAccountToken(email, key, time);
    if (!token.value || !Number.isFinite(token.expires)) throw new Error('fcm_invalid_auth_response');
    this.cached = { value: token.value, expires: Math.min(time + 3600, token.expires) };
    return this.cached.value;
  }

  private async serviceAccountToken(email: string, key: string, time: number) {
    const assertion = jwt('RS256', key, { iss: email, scope: FCM_SCOPE, aud: OAUTH_URL, iat: time, exp: time + 3600 });
    const data = await this.authPost(OAUTH_URL, new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }));
    return { value: data.access_token, expires: time + data.expires_in };
  }

  /**
   * Workload identity federation, for Google organizations that forbid service account keys. FCM_PRIVATE_KEY is this
   * server's own key; Google holds only its public half and lets it act as the push-only service account.
   */
  private async federatedToken(provider: string, email: string, key: string, time: number) {
    const audience = '//iam.googleapis.com/' + provider;
    const subjectToken = jwt('RS256', key, { iss: FCM_WORKLOAD.issuer, sub: FCM_WORKLOAD.subject, aud: audience,
      iat: time, exp: time + 600 }, FCM_WORKLOAD.keyId);
    const federated = await this.authPost(STS_URL, JSON.stringify({ audience, subjectToken,
      grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
      requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
      subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
      scope: 'https://www.googleapis.com/auth/cloud-platform' }));
    if (typeof federated.access_token !== 'string') throw new Error('fcm_invalid_auth_response');
    const data = await this.authPost('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'
      + encodeURIComponent(email) + ':generateAccessToken', JSON.stringify({ scope: [FCM_SCOPE], lifetime: '3600s' }),
    federated.access_token);
    return { value: data.accessToken, expires: Math.floor(Date.parse(data.expireTime) / 1000) };
  }

  private async authPost(url: string, body: string | URLSearchParams, bearer?: string) {
    const response = await this.post(url, { method: 'POST', signal: AbortSignal.timeout(10_000), redirect: 'error', body,
      headers: { ...(typeof body === 'string' && { 'content-type': 'application/json' }), ...(bearer && { authorization: 'Bearer ' + bearer }) } });
    if (!response.ok) throw new Error('fcm_auth_failed');
    return response.json();
  }

  async send(token: string, m: PushMessage): Promise<Delivery> {
    if (this.env.PUSH_ENABLED !== 'true') return 'disabled';
    const { FCM_PROJECT_ID: project, FCM_CLIENT_EMAIL: email, FCM_PRIVATE_KEY: key } = this.env;
    if (!project || !email || !key) return 'failed';
    const bearer = await this.accessToken(email, key);
    const response = await this.post('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(project) + '/messages:send', {
      method: 'POST', signal: AbortSignal.timeout(10_000), redirect: 'error',
      headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' },
      // With `notification` Android shows it without waking the app, which then could not open anything.
      body: JSON.stringify({ message: m.openUrl
        ? { token, android: { priority: 'HIGH', ttl: `${OPEN_WITHIN_S}s` },
          data: { alertId: m.id, vehicleId: m.vehicleId, title: m.title, body: m.body, openUrl: m.openUrl } }
        : { token, notification: { title: m.title, body: m.body }, data: { alertId: m.id, vehicleId: m.vehicleId } } }),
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
      ...(m.openUrl && { 'apns-expiration': String(now() + OPEN_WITHIN_S) }),
    }, JSON.stringify({ aps: { alert: { title: m.title, body: m.body }, sound: 'default' }, alertId: m.id, vehicleId: m.vehicleId, ...(m.openUrl && { openUrl: m.openUrl }) }));
    if (result.status === 200) return 'sent';
    if (result.reason === 'ExpiredProviderToken') this.cached = undefined;
    return result.status === 410 || result.reason === 'BadDeviceToken' ? 'invalid' : 'failed';
  }
}
