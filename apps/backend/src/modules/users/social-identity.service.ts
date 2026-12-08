import { HttpException, Inject, Injectable } from '@nestjs/common';
import { createHash, verify } from 'node:crypto';
import { parseCompactJws } from './compact-jws';
import { OidcJwks } from './oidc-jwks';
import { bearerGet, PROVIDER_HTTP, record, requestJson, type ProviderHttpTransport } from './provider-http';
import { SOCIAL_CONFIG, type SocialConfig, type SocialProvider } from './social.config';

const CLOCK_SKEW = 30;
const ISSUERS = {
  apple: ['https://appleid.apple.com'],
  google: ['https://accounts.google.com', 'accounts.google.com'],
};

export interface SocialIdentity {
  provider: SocialProvider;
  subject: string;
  email: string | null;
}

export function invalidCredentials(): HttpException {
  return new HttpException({ error: 'invalid_credentials' }, 401);
}

@Injectable()
export class SocialIdentityService {
  private readonly keys: Record<'apple' | 'google', OidcJwks>;

  constructor(
    @Inject(SOCIAL_CONFIG) private readonly config: SocialConfig,
    @Inject(PROVIDER_HTTP) private readonly http: ProviderHttpTransport,
  ) {
    this.keys = {
      apple: new OidcJwks('https://appleid.apple.com/auth/keys', http),
      google: new OidcJwks('https://www.googleapis.com/oauth2/v3/certs', http),
    };
  }

  assertEnabled(provider: SocialProvider): void {
    if (!this.config.enabled[provider]) throw new HttpException({ error: 'provider_disabled' }, 503);
  }

  async verify(provider: SocialProvider, token: string, nonce?: string): Promise<SocialIdentity> {
    this.assertEnabled(provider);
    try {
      if (provider === 'kakao') return await this.kakao(token);
      return await this.oidc(provider, token, nonce);
    } catch {
      throw invalidCredentials();
    }
  }

  private async oidc(provider: 'apple' | 'google', token: string, nonce?: string): Promise<SocialIdentity> {
    const ids = provider === 'apple' ? this.config.appleClientIds : this.config.googleClientIds;
    const { header, claims, signed, signature } = parseCompactJws(token);
    if (ids.length === 0 || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      throw invalidCredentials();
    }
    const key = await this.keys[provider].keyFor(header.kid);
    if (!key || !verify('RSA-SHA256', signed, key, signature)) throw invalidCredentials();
    if (!validClaims(claims, ISSUERS[provider], ids)) throw invalidCredentials();
    if (nonce !== undefined && claims.nonce !== createHash('sha256').update(nonce).digest('hex')) {
      throw invalidCredentials();
    }
    return { provider, subject: claims.sub, email: optionalEmail(claims.email) };
  }

  private async kakao(token: string): Promise<SocialIdentity> {
    if (!this.config.kakaoAppId) throw invalidCredentials();
    const info = await requestJson(
      this.http, bearerGet('https://kapi.kakao.com/v1/user/access_token_info', token), preserveKakaoIds,
    );
    const subject = kakaoId(info.data.id);
    if (!subject || kakaoId(info.data.app_id) !== this.config.kakaoAppId) throw invalidCredentials();
    const { data } = await requestJson(
      this.http, bearerGet('https://kapi.kakao.com/v2/user/me', token), preserveKakaoIds,
    );
    if (kakaoId(data.id) !== subject) throw invalidCredentials();
    const account = data.kakao_account ? record(data.kakao_account) : {};
    return { provider: 'kakao', subject, email: optionalEmail(account.email) };
  }
}

function validClaims(
  claims: Record<string, unknown>, issuers: string[], clientIds: string[],
): claims is Record<string, unknown> & { sub: string } {
  const { iss, aud, azp, exp, iat, nbf, sub } = claims;
  const now = Math.floor(Date.now() / 1_000);
  if (typeof iss !== 'string' || !issuers.includes(iss) || typeof sub !== 'string' || sub.length === 0
    || sub.length > 255 || /[\u0000-\u001f\u007f]/.test(sub)) return false;
  const audiences = Array.isArray(aud) ? aud : [aud];
  if (!audiences.length || !audiences.every((id) => typeof id === 'string' && clientIds.includes(id))) return false;
  if (audiences.length > 1 || azp !== undefined) {
    if (typeof azp !== 'string' || !clientIds.includes(azp)) return false;
  }
  return typeof exp === 'number' && Number.isSafeInteger(exp) && exp > now - CLOCK_SKEW
    && typeof iat === 'number' && Number.isSafeInteger(iat) && iat >= 0 && iat < exp && iat <= now + CLOCK_SKEW
    && (nbf === undefined || (typeof nbf === 'number' && Number.isSafeInteger(nbf) && nbf <= now + CLOCK_SKEW));
}

function optionalEmail(email: unknown): string | null {
  return typeof email === 'string' && email.length > 0 && email.length <= 320 && !/[\u0000-\u001f\u007f]/.test(email)
    ? email : null;
}

function kakaoId(id: unknown): string | null {
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return String(id);
  return typeof id === 'string' && /^[1-9][0-9]{0,18}$/.test(id) ? id : null;
}

function preserveKakaoIds(key: string, value: unknown, context?: { source: string }): unknown {
  if ((key === 'id' || key === 'app_id') && typeof value === 'number' && context) return context.source;
  return value;
}
