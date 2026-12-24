import { createPrivateKey, sign } from 'node:crypto';
import { bearerGet, record, requestJson, type ProviderHttpTransport } from '../users/provider-http';
import type { PurchaseConfig } from './purchase.config';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_PLAY_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

/** Null when Google no longer knows the purchase, which happens 60 days after it expired. */
export async function googlePlayPurchase(
  config: PurchaseConfig['google'], http: ProviderHttpTransport, purchaseToken: string,
): Promise<Record<string, unknown> | null> {
  if (!config.serviceAccountEmail || !config.privateKey || !config.packageName) {
    throw new Error('google_play_not_configured');
  }
  const { data: credential } = await requestJson(http, {
    url: GOOGLE_TOKEN_URL,
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: oauthAssertion(config),
    }).toString(),
  });
  if (typeof credential.access_token !== 'string' || !credential.access_token) throw new Error('invalid_google_access_token');
  const path = `applications/${encodeURIComponent(config.packageName)}/purchases/subscriptionsv2/tokens/`;
  const response = await http.request(bearerGet(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/${path}${encodeURIComponent(purchaseToken)}`,
    credential.access_token,
  ));
  if (response.status === 404 || response.status === 410) return null;
  if (response.status !== 200) throw new Error('google_play_request_failed');
  return record(JSON.parse(response.body));
}

function oauthAssertion(config: PurchaseConfig['google']): string {
  const key = createPrivateKey(config.privateKey);
  if (key.asymmetricKeyType !== 'rsa') throw new Error('invalid_google_service_key');
  const iat = Math.floor(Date.now() / 1_000);
  const claims = { iss: config.serviceAccountEmail, scope: GOOGLE_PLAY_SCOPE, aud: GOOGLE_TOKEN_URL, iat, exp: iat + 3600 };
  const input = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}`;
  return `${input}.${sign('RSA-SHA256', Buffer.from(input), key).toString('base64url')}`;
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}
