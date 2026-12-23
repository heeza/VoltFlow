import { Body, Controller, Header, HttpCode, Ip, Post } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { invalidCredentials } from './social-identity.service';
import { SocialRateLimiter } from './social-rate-limiter';
import type { SocialProvider } from './social.config';
import { SocialSessionService } from './social-session.service';

const TOKEN_FIELDS = { apple: 'identityToken', google: 'idToken', kakao: 'accessToken' } as const;

@Controller('auth')
export class SocialAuthController {
  constructor(private readonly sessions: SocialSessionService, private readonly limits: SocialRateLimiter) {}

  @Public()
  @Post('apple')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  apple(@Ip() ip: string, @Body() body: unknown) {
    return this.signIn('apple', ip, body);
  }

  @Public()
  @Post('google')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  google(@Ip() ip: string, @Body() body: unknown) {
    return this.signIn('google', ip, body);
  }

  @Public()
  @Post('kakao')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  kakao(@Ip() ip: string, @Body() body: unknown) {
    return this.signIn('kakao', ip, body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async refresh(@Ip() ip: string, @Body() body: unknown) {
    await this.limits.check(ip);
    return this.sessions.refresh(readRefreshToken(body));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUserId() userId: string, @Body() body: unknown): Promise<void> {
    await this.sessions.logout(userId, readRefreshToken(body));
  }

  private async signIn(provider: SocialProvider, ip: string, body: unknown) {
    this.sessions.assertEnabled(provider);
    await this.limits.check(ip);
    const field = TOKEN_FIELDS[provider];
    const fields = readFields(body, provider === 'apple' ? [field, 'nonce'] : [field]);
    const token = fields[field];
    const nonce = fields.nonce;
    if (typeof token !== 'string' || token.length > 16_384 || !/^[A-Za-z0-9._~+\/=-]+$/.test(token)) {
      throw invalidCredentials();
    }
    // Apple always carries the app's nonce (its SHA-256 is inside the token); Google takes none here.
    if (provider === 'apple' && (typeof nonce !== 'string' || nonce.length < 1 || nonce.length > 512)) {
      throw invalidCredentials();
    }
    if (provider === 'kakao') return this.sessions.signIn(provider, token, undefined);
    await this.limits.claimIdToken(token);
    try {
      return await this.sessions.signIn(provider, token, typeof nonce === 'string' ? nonce : undefined);
    } catch (error) {
      await this.limits.releaseIdToken(token);
      throw error;
    }
  }
}

function readFields(body: unknown, keys: string[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !keys.includes(key))) {
    throw invalidCredentials();
  }
  return body as Record<string, unknown>;
}

function readRefreshToken(body: unknown): string {
  const token = readFields(body, ['refreshToken']).refreshToken;
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw invalidCredentials();
  return token;
}
