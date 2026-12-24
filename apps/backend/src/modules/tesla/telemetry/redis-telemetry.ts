import { createClient, type RedisClientType } from 'redis';
import type { TeslaConfig } from '../tesla.config';
import { TelemetryIngestionService } from './telemetry-ingestion.service';
import {
  pubSubMessageToStreamFields,
  TelemetryStreamWorker,
  type PollStats,
  type StreamEntry,
  type TelemetryRecordType,
  type TelemetryStream,
} from './telemetry-stream';

/** Entries per poll. A short read means the stream is drained. */
const BATCH_SIZE = 200;

/**
 * Wall-clock park-hold expiry is only safe once the queue is drained. During a
 * backlog a queued D/R sample can still cancel a hold that already looks two
 * minutes old, which would split one trip into two.
 */
export function shouldSweepParkHolds(stats: PollStats, batchSize: number): boolean {
  return stats.failed === 0 && stats.read < batchSize;
}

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
    // Own pending entries first, then fill the rest of the batch with new ones.
    // Returning fewer than `count` therefore means the queue is drained, which
    // the park-hold sweep relies on.
    const entries = await this.readGroup('0', count, undefined);
    if (entries.length < count) {
      entries.push(...(await this.readGroup('>', count - entries.length, this.blockMs)));
    }
    return entries;
  }

  async ack(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.client.xAck(this.streamKey, this.group, ids);
    // An acked entry still holds the raw record, location included, whatever the owner agreed to.
    await this.client.xDel(this.streamKey, ids);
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
        entries.push({
          id: message.id,
          payload: typeof payload === 'string' ? payload : '',
          recordType: readRecordType(message.message.recordType),
        });
      }
    }
    return entries.filter((entry) => entry.id !== '0-0');
  }
}

/** Entries written before the bridge carried a type fall back to shape detection. */
function readRecordType(value: unknown): TelemetryRecordType | undefined {
  return value === 'V' || value === 'alerts' ? value : undefined;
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
  const worker = new TelemetryStreamWorker(
    stream,
    async (payload, recordType) => {
      const result = await options.ingestion.ingestPayload(payload, recordType);
      if (result.status === 'stored') return 'stored';
      if (result.status === 'alerts') return 'alerts';
      return result.status === 'unmapped' ? 'unmapped' : 'invalid';
    },
    options.ingestion,
  );
  try {
    await stream.ensureGroup();
    await subscriber.pSubscribe(config.telemetryPubSubPattern, (message, channel) => {
      const fields = pubSubMessageToStreamFields(String(channel), String(message), config.telemetryNamespace);
      if (!fields) return;
      // A rejected XADD would otherwise become an unhandled rejection and take
      // the whole worker down, so the bridge swallows and reports it instead.
      client
        .xAdd(config.telemetryStreamKey, '*', fields, {
          TRIM: { strategy: 'MAXLEN', strategyModifier: '~', threshold: config.telemetryStreamMaxLen },
        })
        .catch(() => console.error('telemetry_stream_bridge_failed'));
    });
    while (!options.stopped()) {
      const stats = await worker.pollOnce(BATCH_SIZE);
      if (shouldSweepParkHolds(stats, BATCH_SIZE)) {
        try {
          await options.ingestion.expireParkHolds(new Date());
        } catch {
          console.error('telemetry_park_hold_sweep_failed');
        }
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
