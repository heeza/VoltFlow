export type TelemetryRecordType = 'V' | 'alerts';

export interface StreamEntry {
  id: string;
  payload: string;
  /** Missing on entries written before the bridge carried the record type. */
  recordType?: TelemetryRecordType;
}

export interface TelemetryStream {
  ensureGroup(): Promise<void>;
  read(count: number): Promise<StreamEntry[]>;
  ack(ids: string[]): Promise<void>;
}

export type IngestOutcome = 'stored' | 'alerts' | 'unmapped' | 'invalid';

/** `failed` means the entry was not written and must stay pending. */
export type BatchOutcome = IngestOutcome | 'failed';

export interface BatchIngestor {
  ingestBatch(entries: StreamEntry[]): Promise<BatchOutcome[]>;
}

export interface PollStats {
  read: number;
  stored: number;
  alerts: number;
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

  async add(payload: string, recordType?: TelemetryRecordType): Promise<string> {
    this.seq += 1;
    const id = `${this.seq}-0`;
    this.incoming.push({ id, payload, recordType });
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
    private readonly ingest: (payload: string, recordType?: TelemetryRecordType) => Promise<IngestOutcome>,
    private readonly batchIngest?: BatchIngestor,
  ) {}

  async pollOnce(count = 200): Promise<PollStats> {
    const entries = await this.stream.read(count);
    const ack: string[] = [];
    const stats: PollStats = { read: entries.length, stored: 0, alerts: 0, unmapped: 0, invalid: 0, failed: 0 };
    if (this.batchIngest && entries.length > 0) {
      const outcomes = await this.pollBatch(entries);
      if (outcomes === null) {
        // Nothing in this poll was written, so nothing may be acked.
        stats.failed = entries.length;
        return stats;
      }
      for (let index = 0; index < entries.length; index += 1) {
        const outcome = outcomes[index] ?? 'failed';
        // Everything after a failure was never written, so it stays pending and
        // is read again by the next poll.
        if (outcome === 'failed') {
          stats.failed += 1;
          break;
        }
        stats[outcome] += 1;
        ack.push(entries[index].id);
      }
    } else {
      for (const entry of entries) {
        try {
          const status = await this.ingest(entry.payload, entry.recordType);
          stats[status] += 1;
          ack.push(entry.id);
        } catch {
          stats.failed += 1;
          break;
        }
      }
    }
    if (ack.length > 0) await this.stream.ack(ack);
    return stats;
  }

  private async pollBatch(entries: StreamEntry[]): Promise<BatchOutcome[] | null> {
    try {
      return await this.batchIngest!.ingestBatch(entries);
    } catch {
      return null;
    }
  }
}

const BRIDGED_RECORD_TYPES: readonly TelemetryRecordType[] = ['V', 'alerts'];

/**
 * upstream publishes only `<namespace>_<recordType>_{<VIN>}` (the braces are
 * literal) when `publish_vin_topics` is on, and the member channels of
 * `subscriber_set_prefix` otherwise. The base topic is never published, so a
 * channel without a VIN suffix is not ours. `errors` and `connectivity` are
 * dropped until something consumes them.
 */
export function fleetTelemetryChannelRecordType(channel: string, namespace: string): TelemetryRecordType | null {
  const prefix = `${namespace}_`;
  if (!channel.startsWith(prefix)) return null;
  const rest = channel.slice(prefix.length);
  const separator = rest.indexOf('_{');
  if (separator <= 0 || !rest.endsWith('}')) return null;
  const recordType = rest.slice(0, separator);
  return BRIDGED_RECORD_TYPES.includes(recordType as TelemetryRecordType) ? (recordType as TelemetryRecordType) : null;
}

export function pubSubMessageToStreamFields(
  channel: string,
  message: string,
  namespace: string,
): { payload: string; recordType: TelemetryRecordType } | null {
  const recordType = fleetTelemetryChannelRecordType(channel, namespace);
  if (!recordType) return null;
  if (!message) return null;
  return { payload: message, recordType };
}
