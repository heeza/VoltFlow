import { createHash } from 'crypto';
import { HttpException, type OnModuleDestroy } from '@nestjs/common';
import { LazyRedis } from '../common/lazy-redis';

const WINDOW_MS = 60_000;
const LIMITS = { token: 10, ip: 30 } as const;

type Window = { used: number; expiresAt: number };

export class TempKeyRateLimiter implements OnModuleDestroy {
  private readonly redis?: LazyRedis;
  // shortcut: counters are local to one process, set REDIS_URL for multiple API instances.
  private readonly windows = new Map<string, Window>();
  private nextCleanupAt = 0;

  constructor(redisUrl?: string | null) {
    if (redisUrl) this.redis = new LazyRedis(redisUrl);
  }

  async allow(bucket: keyof typeof LIMITS, identity: string): Promise<boolean> {
    const hash = bucket === 'ip' ? createHash('sha256').update(identity).digest('hex') : identity;
    const key = `voltflow:temp-keys:rate:${bucket}:${hash}`;
    const used = this.redis ? await this.incrementRedis(key, this.redis) : this.incrementMemory(key);
    return used <= LIMITS[bucket];
  }

  onModuleDestroy(): void {
    this.redis?.close();
  }

  private async incrementRedis(key: string, redis: LazyRedis): Promise<number> {
    try {
      return await redis.increment(key, WINDOW_MS);
    } catch {
      // An outage in the shared limiter must not grant a fresh local quota.
      throw new HttpException({ error: 'temp_key_rate_limiter_unavailable' }, 503);
    }
  }

  private incrementMemory(key: string): number {
    const now = Date.now();
    if (now >= this.nextCleanupAt) {
      for (const [identity, window] of this.windows) {
        if (window.expiresAt <= now) this.windows.delete(identity);
      }
      this.nextCleanupAt = now + WINDOW_MS;
    }
    let window = this.windows.get(key);
    if (!window || window.expiresAt <= now) {
      window = { used: 0, expiresAt: now + WINDOW_MS };
      this.windows.set(key, window);
    }
    return ++window.used;
  }
}
