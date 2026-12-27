import { Inject, Injectable } from '@nestjs/common';
import { errorCode } from '../common/log-error';
import { jwt } from '../notifications/push-senders';
import { PROVIDER_HTTP, requestJson, type ProviderHttpTransport } from './provider-http';
import { SOCIAL_CONFIG, type SocialConfig } from './social.config';

const APPLE = 'https://appleid.apple.com';

/**
 * Takes VoltFlow off the person's list of apps that use their Apple account, which Apple asks for when an account made
 * with Sign in with Apple is deleted. The app gets a fresh code for it, so no Apple token has to be stored here.
 */
@Injectable()
export class AppleRevokeService {
  constructor(
    @Inject(SOCIAL_CONFIG) private readonly config: SocialConfig,
    @Inject(PROVIDER_HTTP) private readonly http: ProviderHttpTransport,
  ) {}

  /** Never throws: deleting the account must not depend on Apple answering. */
  async revoke(code: unknown): Promise<void> {
    if (typeof code !== 'string' || !/^[A-Za-z0-9._-]{1,2048}$/.test(code)) return;
    const { keyId, teamId, privateKey } = this.config.appleKey;
    const clientId = this.config.appleClientIds[0];
    if (!keyId || !teamId || !privateKey || !clientId) {
      console.error('apple_revoke_not_configured');
      return;
    }
    try {
      const time = Math.floor(Date.now() / 1000);
      const secret = jwt('ES256', privateKey, { iss: teamId, iat: time, exp: time + 300, aud: APPLE, sub: clientId }, keyId);
      const { data } = await requestJson(this.http, this.form('/auth/token', {
        client_id: clientId, client_secret: secret, code, grant_type: 'authorization_code',
      }));
      if (typeof data.refresh_token !== 'string') throw new Error('apple_invalid_token_response');
      const response = await this.http.request(this.form('/auth/revoke', {
        client_id: clientId, client_secret: secret, token: data.refresh_token, token_type_hint: 'refresh_token',
      }));
      if (response.status !== 200) throw new Error('apple_revoke_refused');
    } catch (error) {
      console.error('apple_revoke_failed', { error: errorCode(error) });
    }
  }

  private form(path: string, fields: Record<string, string>) {
    return {
      method: 'POST' as const, url: APPLE + path, body: new URLSearchParams(fields).toString(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    };
  }
}
