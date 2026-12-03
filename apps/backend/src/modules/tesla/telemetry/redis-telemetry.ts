import { createClient, type RedisClientType } from 'redis';
import type { TeslaConfig } from '../tesla.config';
import { TelemetryIngestionService } from './telemetry-ingestion.service';
import { pubSubMessageToStreamFields, TelemetryStreamWorker, type StreamEntry, type TelemetryStream } from './telemetry-stream';

export class RedisTelemetryStream implements TelemetryStream {
  constructor(
    private readonly client: RedisClientType,
    private readonly streamKey: string,
    private readonly group: string,
    private readonly consumer: string,
    private readonly blockMs: number,
  ) {}

  async ensureGroup(): Promise<void> {
    try {
      await this.client.xGroupCreate(this.streamKey, this.group, '$', { MKSTREAM: true });
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes('BUSYGROUP')) throw error;
    }
  }

  async read(count: number): Promise<StreamEntry[]> {
    const pending = await this.readGroup('0', count, undefined);
    if (pending.length > 0) return pending;
    return this.readGroup('>', count, this.blockMs);
  }

  async ack(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.client.xAck(this.streamKey, this.group, ids);
  }

  private async readGroup(id: string, count: number, blockMs: number | undefined): Promise<StreamEntry[]> {
    const reply = await this.client.xReadGroup(
      this.group,
      this.consumer,
      [{ key: this.streamKey, id }],
      blockMs === undefined ? { COUNT: count } : { COUNT: count, BLOCK: blockMs },
    );
    if (!reply) return [];
    const entries: StreamEntry[] = [];
    for (const stream of reply) {
      for (const message of stream.messages) {
        const payload = message.message.payload;
        entries.push({ id: message.id, payload: typeof payload === 'string' ? payload : '' });
      }
    }
    return entries.filter((entry) => entry.id !== '0-0');
  }
}

export async function runRedisTelemetryLoop(options: {
  config: TeslaConfig;
  ingestion: TelemetryIngestionService;
  stopped: () => boolean;
}): Promise<void> {
  const config = options.config;
  if (!config.redisUrl) throw new Error('redis_url_missing');
  const client = createClient({ url: config.redisUrl });
  const subscriber = client.duplicate();
  client.on('error', () => undefined);
  subscriber.on('error', () => undefined);
  await client.connect();
  await subscriber.connect();
  const stream = new RedisTelemetryStream(
    client,
    config.telemetryStreamKey,
    config.telemetryConsumerGroup,
    config.telemetryConsumerName,
    config.telemetryRedisBlockMs,
  );
  const worker = new TelemetryStreamWorker(stream, async (payload) => {
    const result = await options.ingestion.ingestPayload(payload);
    return result.status === 'stored' ? 'stored' : result.status === 'unmapped' ? 'unmapped' : 'invalid';
  });
  try {
    await stream.ensureGroup();
    await subscriber.pSubscribe(config.telemetryPubSubPattern, (message, channel) => {
      const fields = pubSubMessageToStreamFields(String(channel), String(message), config.telemetryNamespace);
      if (!fields) return;
      void client.xAdd(
        config.telemetryStreamKey,
        '*',
        fields,
        { TRIM: { strategy: 'MAXLEN', strategyModifier: '~', threshold: config.telemetryStreamMaxLen } },
      );
    });
    while (!options.stopped()) {
      const stats = await worker.pollOnce(200);
      try {
        await options.ingestion.expireParkHolds(new Date());
      } catch {
        console.error('telemetry_park_hold_sweep_failed');
      }
      if (stats.failed > 0) await sleep(1000);
    }
  } finally {
    await subscriber.quit().catch(() => undefined);
    await client.quit().catch(() => undefined);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
