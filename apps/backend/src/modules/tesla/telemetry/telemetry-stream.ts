export interface StreamEntry {
  id: string;
  payload: string;
}

export interface TelemetryStream {
  ensureGroup(): Promise<void>;
  read(count: number): Promise<StreamEntry[]>;
  ack(ids: string[]): Promise<void>;
}

export interface PollStats {
  read: number;
  stored: number;
  unmapped: number;
  invalid: number;
  failed: number;
}

export class InMemoryTelemetryStream implements TelemetryStream {
  readonly acked: string[] = [];
  private incoming: StreamEntry[] = [];
  private pending: StreamEntry[] = [];
  private seq = 0;

  async ensureGroup(): Promise<void> {}

  async add(payload: string): Promise<string> {
    this.seq += 1;
    const id = `${this.seq}-0`;
    this.incoming.push({ id, payload });
    return id;
  }

  async read(count: number): Promise<StreamEntry[]> {
    const batch = this.pending.slice(0, count);
    if (batch.length < count) {
      const fresh = this.incoming.splice(0, count - batch.length);
      this.pending.push(...fresh);
      batch.push(...fresh);
    }
    return batch.map((entry) => ({ ...entry }));
  }

  async ack(ids: string[]): Promise<void> {
    const drop = new Set(ids);
    this.pending = this.pending.filter((entry) => !drop.has(entry.id));
    this.acked.push(...ids);
  }
}

export class TelemetryStreamWorker {
  constructor(
    private readonly stream: TelemetryStream,
    private readonly ingest: (payload: string) => Promise<'stored' | 'unmapped' | 'invalid'>,
  ) {}

  async pollOnce(count = 200): Promise<PollStats> {
    const entries = await this.stream.read(count);
    const ack: string[] = [];
    const stats: PollStats = { read: entries.length, stored: 0, unmapped: 0, invalid: 0, failed: 0 };
    for (const entry of entries) {
      try {
        const status = await this.ingest(entry.payload);
        stats[status] += 1;
        ack.push(entry.id);
      } catch {
        stats.failed += 1;
        break;
      }
    }
    if (ack.length > 0) await this.stream.ack(ack);
    return stats;
  }
}

export function shouldBridgeFleetTelemetryChannel(channel: string, namespace: string): boolean {
  const prefix = `${namespace}_V_`;
  return channel.startsWith(prefix) && channel.length > prefix.length;
}

export function pubSubMessageToStreamFields(
  channel: string,
  message: string,
  namespace: string,
): { payload: string } | null {
  if (!shouldBridgeFleetTelemetryChannel(channel, namespace)) return null;
  if (!message) return null;
  return { payload: message };
}
