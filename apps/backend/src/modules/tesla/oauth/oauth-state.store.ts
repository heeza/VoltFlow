import { Inject, Injectable } from '@nestjs/common';
import { createClient, type RedisClientType } from 'redis';
import { OAUTH_STATE_TTL_SECONDS } from '../tesla.constants';
import { TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';

export interface OAuthLoginState {
  state: string;
  codeVerifier: string;
  userId: string;
  createdAtMs: number;
}

export interface KvStore {
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  getDel(key: string): Promise<string | null>;
}

const STATE_PREFIX = 'oauth:tesla:state:';

export class OAuthStateDirectory {
  constructor(private readonly kv: KvStore) {}

  async save(record: OAuthLoginState, ttlSeconds = OAUTH_STATE_TTL_SECONDS): Promise<void> {
    await this.kv.set(
      STATE_PREFIX + record.state,
      JSON.stringify({
        codeVerifier: record.codeVerifier,
        userId: record.userId,
        createdAtMs: record.createdAtMs,
      }),
      ttlSeconds,
    );
  }

  async consume(state: string, nowMs: number, ttlMs = OAUTH_STATE_TTL_SECONDS * 1000): Promise<OAuthLoginState | null> {
    const raw = await this.kv.getDel(STATE_PREFIX + state);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<OAuthLoginState>;
      if (
        typeof parsed.codeVerifier !== 'string' ||
        typeof parsed.userId !== 'string' ||
        typeof parsed.createdAtMs !== 'number'
      ) {
        return null;
      }
      if (nowMs - parsed.createdAtMs > ttlMs) return null;
      return {
        state,
        codeVerifier: parsed.codeVerifier,
        userId: parsed.userId,
        createdAtMs: parsed.createdAtMs,
      };
    } catch {
      return null;
    }
  }
}

export class InMemoryKvStore implements KvStore {
  readonly values = new Map<string, { value: string; expiresAtMs: number }>();

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.values.set(key, { value, expiresAtMs: Date.now() + ttlSeconds * 1000 });
    if (this.values.size > 1000) {
      const oldest = this.values.keys().next().value;
      if (oldest) this.values.delete(oldest);
    }
  }

  async getDel(key: string): Promise<string | null> {
    const found = this.values.get(key);
    this.values.delete(key);
    if (!found) return null;
    if (found.expiresAtMs <= Date.now()) return null;
    return found.value;
  }
}

@Injectable()
export class RedisKvStore implements KvStore {
  private client: RedisClientType | null = null;

  constructor(@Inject(TESLA_CONFIG) private readonly config: TeslaConfig) {}

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const client = await this.connect();
    await client.set(key, value, { EX: ttlSeconds });
  }

  async getDel(key: string): Promise<string | null> {
    const client = await this.connect();
    const value = await client.getDel(key);
    return value ?? null;
  }

  private async connect(): Promise<RedisClientType> {
    if (this.client?.isOpen) return this.client;
    if (!this.config.redisUrl) throw new Error('redis_url_missing');
    const client = createClient({ url: this.config.redisUrl });
    client.on('error', () => undefined);
    await client.connect();
    this.client = client;
    return client;
  }
}
