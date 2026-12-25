import { describe, expect, it } from 'vitest';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import { buildFleetTelemetryConfig } from '../src/modules/tesla/fleet/fleet-telemetry-config';
import { parseFleetAlertsPayload, toAlertEvent } from '../src/modules/tesla/telemetry/alerts-record.mapper';
import {
  InMemoryTelemetryRepository,
  PostgresTelemetryRepository,
} from '../src/modules/tesla/telemetry/telemetry.repository';
import {
  InMemoryVehicleStateCache,
  TelemetryIngestionService,
} from '../src/modules/tesla/telemetry/telemetry-ingestion.service';
import {
  InMemoryTelemetryStream,
  TelemetryStreamWorker,
  pubSubMessageToStreamFields,
} from '../src/modules/tesla/telemetry/telemetry-stream';
import { unmetered } from './tesla-usage.fixture';

const REF = 'vehicle-ref-alpha';

function alertsPayload(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    alerts: [
      {
        name: 'BMS_a066',
        audiences: ['Customer', 'Service'],
        startedAt: '2026-01-01T00:00:00Z',
        endedAt: null,
      },
    ],
    createdAt: '2026-01-01T00:00:05Z',
    vin: REF,
    ...overrides,
  });
}

function ingestionWithVehicle(): { repository: InMemoryTelemetryRepository; ingestion: TelemetryIngestionService } {
  const config = loadTeslaConfig({ NODE_ENV: 'test', TELEMETRY_DISTANCE_UNIT: 'km' });
  const repository = new InMemoryTelemetryRepository();
  repository.seed(REF, 'vehicle-1');
  return { repository, ingestion: new TelemetryIngestionService(config, repository, new InMemoryVehicleStateCache(), unmetered) };
}

describe('Fleet telemetry alert records', () => {
  it('parses protojson alerts and keeps an unfinished alert active', () => {
    const parsed = parseFleetAlertsPayload(alertsPayload());

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.vehicleRef).toBe(REF);
    expect(parsed.createdAt).toBe('2026-01-01T00:00:05.000Z');
    expect(parsed.skipped).toBe(0);
    expect(parsed.alerts).toEqual([
      {
        name: 'BMS_a066',
        audiences: ['Customer', 'Service'],
        startedAt: '2026-01-01T00:00:00.000Z',
        endedAt: null,
      },
    ]);
  });

  it('accepts snake_case keys, numeric audiences and an ended alert', () => {
    const parsed = parseFleetAlertsPayload(
      JSON.stringify({
        alerts: [{ name: 'VCFRONT_a192', audiences: [1, 3, 'Bogus'], started_at: '2026-01-01T00:00:00Z', ended_at: '2026-01-01T01:00:00Z' }],
        created_at: '2026-01-01T01:00:05Z',
        vin: REF,
      }),
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.alerts[0].audiences).toEqual(['Customer', 'ServiceFix']);
    expect(parsed.alerts[0].endedAt).toBe('2026-01-01T01:00:00.000Z');
  });

  it('skips alerts without a usable name or start time', () => {
    const parsed = parseFleetAlertsPayload(
      alertsPayload({
        alerts: [
          { name: '', startedAt: '2026-01-01T00:00:00Z' },
          { name: 'BMS_a066' },
          { name: 'BMS_a067', startedAt: 'not-a-date' },
        ],
      }),
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.alerts).toEqual([]);
    expect(parsed.skipped).toBe(3);
  });

  it('rejects a vehicle-data payload, binary input and a missing vehicle ref', () => {
    expect(
      parseFleetAlertsPayload(JSON.stringify({ vin: REF, createdAt: '2026-01-01T00:00:00Z', data: [] })),
    ).toEqual({ ok: false, reason: 'invalid_payload' });
    expect(parseFleetAlertsPayload('\x00protobuf')).toEqual({ ok: false, reason: 'invalid_payload' });
    expect(parseFleetAlertsPayload(alertsPayload({ vin: undefined }))).toEqual({
      ok: false,
      reason: 'vehicle_ref_missing',
    });
  });

  it('turns an alert into an alert_events row keyed by name and start time', () => {
    const active = toAlertEvent({
      name: 'BMS_a066',
      audiences: ['Customer', 'Service'],
      startedAt: '2026-01-01T00:00:00.000Z',
      endedAt: null,
    });
    expect(active.alertType).toBe('VEHICLE_ALERT_CODE');
    expect(active.severity).toBe('WARNING');
    expect(active.title).toBe('BMS_a066');
    expect(active.body).toContain('BMS_a066');
    expect(active.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(active.dedupeKey).toBe('BMS_a066|2026-01-01T00:00:00.000Z');
    expect(active.metadata).toMatchObject({
      alert_name: 'BMS_a066',
      audiences: ['Customer', 'Service'],
      started_at: '2026-01-01T00:00:00.000Z',
      ended_at: null,
    });

    const ended = toAlertEvent({
      name: 'BMS_a066',
      audiences: ['Customer', 'Service'],
      startedAt: '2026-01-01T00:00:00.000Z',
      endedAt: '2026-01-01T01:00:00.000Z',
    });
    expect(ended.metadata.ended_at).toBe('2026-01-01T01:00:00.000Z');
    expect(ended.body).not.toBe(active.body);
  });

  it('bridges vehicle-data and alert topics with their record type and drops the rest', () => {
    expect(pubSubMessageToStreamFields(`voltflow_V_{${REF}}`, '{"ok":true}', 'voltflow')).toEqual({
      payload: '{"ok":true}',
      recordType: 'V',
    });
    expect(pubSubMessageToStreamFields(`voltflow_alerts_{${REF}}`, '{"ok":true}', 'voltflow')).toEqual({
      payload: '{"ok":true}',
      recordType: 'alerts',
    });
    expect(pubSubMessageToStreamFields(`voltflow_errors_{${REF}}`, '{"ok":true}', 'voltflow')).toBeNull();
    expect(pubSubMessageToStreamFields(`voltflow_connectivity_{${REF}}`, '{"ok":true}', 'voltflow')).toBeNull();
    expect(pubSubMessageToStreamFields('voltflow_alerts', '{"ok":true}', 'voltflow')).toBeNull();
    expect(pubSubMessageToStreamFields(`other_alerts_{${REF}}`, '{"ok":true}', 'voltflow')).toBeNull();
    expect(pubSubMessageToStreamFields(`voltflow_alerts_{${REF}}`, '', 'voltflow')).toBeNull();
  });

  it('stores vehicle alerts without writing a telemetry sample', async () => {
    const { repository, ingestion } = ingestionWithVehicle();

    const result = await ingestion.ingestPayload(alertsPayload());

    expect(result).toEqual({ status: 'alerts', vehicleId: 'vehicle-1', alertCount: 1, skipped: 0 });
    expect(repository.samples).toHaveLength(0);
    expect(repository.alerts).toHaveLength(1);
    expect(repository.alerts[0].vehicleId).toBe('vehicle-1');
    expect(repository.alerts[0].alertType).toBe('VEHICLE_ALERT_CODE');
    expect(repository.alerts[0].metadata.ended_at).toBeNull();
  });

  it('detects an alert record that reaches the stream without a record type', async () => {
    const { repository, ingestion } = ingestionWithVehicle();
    const stream = new InMemoryTelemetryStream();
    await stream.add(alertsPayload());
    const worker = new TelemetryStreamWorker(stream, async (payload, recordType) => {
      const result = await ingestion.ingestPayload(payload, recordType);
      if (result.status === 'alerts') return 'alerts';
      return result.status === 'stored' ? 'stored' : result.status === 'unmapped' ? 'unmapped' : 'invalid';
    });

    const stats = await worker.pollOnce();

    expect(stats).toMatchObject({ read: 1, alerts: 1, stored: 0, invalid: 0, unmapped: 0, failed: 0 });
    expect(repository.samples).toHaveLength(0);
    expect(repository.alerts).toHaveLength(1);
  });

  it('keeps one row per alert occurrence and marks it resolved when it ends', async () => {
    const { repository, ingestion } = ingestionWithVehicle();

    await ingestion.ingestPayload(alertsPayload());
    await ingestion.ingestPayload(alertsPayload());
    expect(repository.alerts).toHaveLength(1);

    await ingestion.ingestPayload(
      alertsPayload({
        alerts: [
          {
            name: 'BMS_a066',
            audiences: ['Customer', 'Service'],
            startedAt: '2026-01-01T00:00:00Z',
            endedAt: '2026-01-01T01:00:00Z',
          },
        ],
      }),
    );

    expect(repository.alerts).toHaveLength(1);
    expect(repository.alerts[0].metadata.ended_at).toBe('2026-01-01T01:00:00.000Z');
  });

  it('reports an alert for an unknown vehicle as unmapped', async () => {
    const { repository, ingestion } = ingestionWithVehicle();

    const result = await ingestion.ingestPayload(alertsPayload({ vin: 'vehicle-ref-unknown' }));

    expect(result).toEqual({ status: 'unmapped' });
    expect(repository.alerts).toHaveLength(0);
  });

  it('upserts alerts in postgres on the dedupe key without embedding the vehicle ref', async () => {
    const calls: Array<{ text: string; values?: unknown[] }> = [];
    const client = {
      query: async (text: string, values?: unknown[]) => {
        calls.push({ text, values });
        return { rows: [] };
      },
      release() {},
    };
    const repository = new PostgresTelemetryRepository({
      query: async () => ({ rows: [] }),
      connect: async () => client,
    } as never);

    await repository.persistAlerts({
      vehicleId: 'vehicle-1',
      events: [
        toAlertEvent({
          name: 'BMS_a066',
          audiences: ['Customer'],
          startedAt: '2026-01-01T00:00:00.000Z',
          endedAt: null,
        }),
      ],
    });

    const insert = calls.find((call) => call.text.includes('INSERT INTO alert_events'));
    expect(insert?.text).toContain('ON CONFLICT');
    expect(insert?.text).toContain("metadata->>'dedupe_key'");
    expect(insert?.values).toContain('vehicle-1');
    const metadata = insert?.values?.find(
      (value): value is string => typeof value === 'string' && value.startsWith('{'),
    );
    expect(JSON.parse(metadata ?? '{}').dedupe_key).toBe('BMS_a066|2026-01-01T00:00:00.000Z');
    expect(JSON.stringify(insert?.values)).not.toContain(REF);
    expect(calls[0].text).toBe('BEGIN');
    expect(calls.at(-1)?.text).toBe('COMMIT');
  });

  it('asks the vehicle for every alert audience and subscribes to every record topic', () => {
    const vehicleConfig = buildFleetTelemetryConfig({
      telemetryHost: 'telemetry.voltflow.co.kr',
      telemetryPort: 443,
      telemetryCaPem: 'TEST-CA-PLACEHOLDER',
    });
    expect(vehicleConfig.alert_types).toEqual(['customer', 'service', 'service-fix']);
    expect(loadTeslaConfig({ NODE_ENV: 'test' }).telemetryPubSubPattern).toBe('voltflow_*');
  });
});
