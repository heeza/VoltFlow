import { createHash } from 'crypto';
import { HttpException, type OnModuleDestroy } from '@nestjs/common';
import { LazyRedis } from '../common/lazy-redis';
import { invalidCredentials } from './social-identity.service';

const WINDOW_MS = 60_000;
const REQUESTS_PER_WINDOW = 30;
const MAX_TRACKED_IPS = 50_000;
/** Apple and Google ID tokens live at most an hour, so a used one is remembered that long. */
const ID_TOKEN_REPLAY_MS = 3_600_000;
const MAX_TRACKED_ID_TOKENS = 100_000;
const PREFIX = 'voltflow:social-auth';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** Sign-in limits: shared through Redis when a URL is given, otherwise kept in this process. */
export class SocialRateLimiter implements OnModuleDestroy {
  private readonly redis?: LazyRedis;
  // shortcut: without REDIS_URL both maps are local to one process, set it for multiple API instances.
  private readonly counts = new Map<string, number>();
  private readonly usedIdTokens = new Map<string, number>();
  private window = -1;

  constructor(redisUrl?: string | null) {
    if (redisUrl) this.redis = new LazyRedis(redisUrl);
  }

  onModuleDestroy(): void {
    this.redis?.close();
  }

  async check(ip: string): Promise<void> {
    const count = this.redis
      ? await this.shared((redis) => redis.increment(`${PREFIX}:ip:${sha256(ip)}`, WINDOW_MS))
      : this.countInMemory(ip);
    if (count > REQUESTS_PER_WINDOW) throw new HttpException({ error: 'rate_limited' }, 429);
  }

  /** An Apple or Google ID token is exchanged for a session once; a captured token cannot be replayed. */
  async claimIdToken(token: string, now = Date.now()): Promise<void> {
    const key = sha256(token);
    const claimed = this.redis
      ? await this.shared((redis) => redis.claim(`${PREFIX}:id-token:${key}`, ID_TOKEN_REPLAY_MS))
      : this.claimInMemory(key, now);
    if (!claimed) throw invalidCredentials();
  }

  /** A sign-in that failed (bad token, provider outage) must not burn a valid token. */
  async releaseIdToken(token: string): Promise<void> {
    const key = sha256(token);
    if (!this.redis) {
      this.usedIdTokens.delete(key);
      return;
    }
    // The caller is already reporting why sign-in failed; a Redis error must not replace that.
    await this.redis.release(`${PREFIX}:id-token:${key}`).catch(() => undefined);
  }

  /** An outage must not open sign-in to unlimited guesses or replayed tokens, so it answers 503. */
  private async shared<T>(run: (redis: LazyRedis) => Promise<T>): Promise<T> {
    try {
      return await run(this.redis!);
    } catch {
      throw new HttpException({ error: 'sign_in_limiter_unavailable' }, 503);
    }
  }

  private countInMemory(ip: string): number {
    const window = Math.floor(Date.now() / WINDOW_MS);
    if (window !== this.window) {
      this.counts.clear();
      this.window = window;
    }
    const count = (this.counts.get(ip) ?? 0) + 1;
    // Bound memory by forgetting the oldest IP, never by refusing new ones: a flood of
    // addresses must not lock every other user out of sign-in.
    if (count === 1 && this.counts.size >= MAX_TRACKED_IPS) this.counts.delete(this.counts.keys().next().value!);
    this.counts.set(ip, count);
    return count;
  }

  private claimInMemory(key: string, now: number): boolean {
    const seenUntil = this.usedIdTokens.get(key);
    if (seenUntil !== undefined && seenUntil > now) return false;
    if (this.usedIdTokens.size >= MAX_TRACKED_ID_TOKENS) this.usedIdTokens.delete(this.usedIdTokens.keys().next().value!);
    this.usedIdTokens.set(key, now + ID_TOKEN_REPLAY_MS);
    return true;
  }
}
