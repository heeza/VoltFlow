import { createHash } from 'crypto';
import { Body, Controller, Header, HttpCode, HttpException, Injectable, Ip, Post } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { invalidCredentials } from './social-identity.service';
import type { SocialProvider } from './social.config';
import { SocialSessionService } from './social-session.service';

const TOKEN_FIELDS = { apple: 'identityToken', google: 'idToken', kakao: 'accessToken' } as const;
const MAX_TRACKED_IPS = 50_000;
/** Apple and Google ID tokens live at most an hour, so a used one is remembered that long. */
const ID_TOKEN_REPLAY_MS = 3_600_000;
const MAX_TRACKED_ID_TOKENS = 100_000;

@Injectable()
export class SocialRateLimiter {
  private readonly counts = new Map<string, number>();
  private window = -1;

  private readonly usedIdTokens = new Map<string, number>();

  check(ip: string): void {
    // shortcut: process-local IP limits, use Redis when requests span API replicas
    const window = Math.floor(Date.now() / 60_000);
    if (window !== this.window) {
      this.counts.clear();
      this.window = window;
    }
    const count = this.counts.get(ip) ?? 0;
    if (count >= 30) throw new HttpException({ error: 'rate_limited' }, 429);
    // Bound memory by forgetting the oldest IP, never by refusing new ones: a flood of
    // addresses must not lock every other user out of sign-in.
    if (count === 0 && this.counts.size >= MAX_TRACKED_IPS) this.counts.delete(this.counts.keys().next().value!);
    this.counts.set(ip, count + 1);
  }

  /**
   * An Apple or Google ID token is exchanged for a session once; a captured token cannot be replayed.
   * shortcut: process-local, move to Redis SET NX when sign-in spans API replicas.
   */
  claimIdToken(token: string, now = Date.now()): void {
    const key = createHash('sha256').update(token).digest('hex');
    const seenUntil = this.usedIdTokens.get(key);
    if (seenUntil !== undefined && seenUntil > now) throw invalidCredentials();
    if (this.usedIdTokens.size >= MAX_TRACKED_ID_TOKENS) this.usedIdTokens.delete(this.usedIdTokens.keys().next().value!);
    this.usedIdTokens.set(key, now + ID_TOKEN_REPLAY_MS);
  }

  /** A sign-in that failed (bad token, provider outage) must not burn a valid token. */
  releaseIdToken(token: string): void {
    this.usedIdTokens.delete(createHash('sha256').update(token).digest('hex'));
  }
}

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
  refresh(@Ip() ip: string, @Body() body: unknown) {
    this.limits.check(ip);
    return this.sessions.refresh(readRefreshToken(body));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUserId() userId: string, @Body() body: unknown): Promise<void> {
    await this.sessions.logout(userId, readRefreshToken(body));
  }

  private async signIn(provider: SocialProvider, ip: string, body: unknown) {
    this.sessions.assertEnabled(provider);
    this.limits.check(ip);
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
    this.limits.claimIdToken(token);
    try {
      return await this.sessions.signIn(provider, token, typeof nonce === 'string' ? nonce : undefined);
    } catch (error) {
      this.limits.releaseIdToken(token);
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
