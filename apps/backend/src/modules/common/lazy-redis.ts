import { createClient } from 'redis';

type Client = ReturnType<typeof createClient>;

/** One Redis connection opened on first use. Every failure surfaces to the caller within a few seconds. */
export class LazyRedis {
  private readonly client: Client;
  private connecting?: Promise<unknown>;

  constructor(url: string) {
    this.client = createClient({
      url,
      disableOfflineQueue: true,
      socket: { connectTimeout: 2_000, reconnectStrategy: false },
    });
    this.client.on('error', () => undefined);
  }

  /** Counts one hit in a fixed window that starts with the first hit. */
  async increment(key: string, windowMs: number): Promise<number> {
    return Number(await (await this.ready()).eval(INCREMENT_WITH_EXPIRY, { keys: [key], arguments: [String(windowMs)] }));
  }

  /** False when the key is already set. */
  async claim(key: string, ttlMs: number): Promise<boolean> {
    return await (await this.ready()).set(key, '1', { NX: true, PX: ttlMs }) === 'OK';
  }

  async release(key: string): Promise<void> {
    await (await this.ready()).del(key);
  }

  close(): void {
    if (this.client.isOpen) this.client.destroy();
  }

  private async ready() {
    if (!this.client.isReady) {
      this.connecting ??= this.client.connect().finally(() => { this.connecting = undefined; });
      await this.connecting;
    }
    return this.client.withCommandOptions({ timeout: 2_000, rejectInFlight: true });
  }
}

const INCREMENT_WITH_EXPIRY = `
local requests = redis.call('INCR', KEYS[1])
if requests == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return requests
`;
