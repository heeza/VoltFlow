import { createHash } from 'crypto';
import { HttpException, type OnModuleDestroy } from '@nestjs/common';
import { createClient } from 'redis';

const WINDOW_MS = 60_000;
const LIMITS = { token: 10, ip: 30 } as const;
const INCREMENT_WITH_EXPIRY = `
local requests = redis.call('INCR', KEYS[1])
if requests == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return requests
`;

type Window = { used: number; expiresAt: number };

export class TempKeyRateLimiter implements OnModuleDestroy {
  private readonly redis?: ReturnType<typeof createClient>;
  private connecting?: Promise<unknown>;
  // shortcut: counters are local to one process, set REDIS_URL for multiple API instances.
  private readonly windows = new Map<string, Window>();
  private nextCleanupAt = 0;

  constructor(redisUrl?: string | null) {
    if (!redisUrl) return;
    this.redis = createClient({
      url: redisUrl,
      disableOfflineQueue: true,
      socket: { connectTimeout: 2_000, reconnectStrategy: false },
    });
    this.redis.on('error', () => undefined);
  }

  async allow(bucket: keyof typeof LIMITS, identity: string): Promise<boolean> {
    const hash = bucket === 'ip' ? createHash('sha256').update(identity).digest('hex') : identity;
    const key = `voltflow:temp-keys:rate:${bucket}:${hash}`;
    const used = this.redis ? await this.incrementRedis(key, this.redis) : this.incrementMemory(key);
    return used <= LIMITS[bucket];
  }

  onModuleDestroy(): void {
    if (this.redis?.isOpen) this.redis.destroy();
  }

  private async incrementRedis(key: string, client: ReturnType<typeof createClient>): Promise<number> {
    try {
      if (!client.isReady) {
        this.connecting ??= client.connect().finally(() => { this.connecting = undefined; });
        await this.connecting;
      }
      const count = await client.withCommandOptions({ timeout: 2_000, rejectInFlight: true })
        .eval(INCREMENT_WITH_EXPIRY, { keys: [key], arguments: [String(WINDOW_MS)] });
      return Number(count);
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
