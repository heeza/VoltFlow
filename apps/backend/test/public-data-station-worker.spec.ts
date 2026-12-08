import 'reflect-metadata';
import type { Pool } from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPublicDataConfig, type PublicDataConfig } from '../src/modules/public-data/public-data.config';
import { StationSyncService } from '../src/modules/public-data/station-sync.service';
import { StationSyncWorker } from '../src/modules/public-data/station-sync.worker';
import { SYNC_TICK_MS } from '../src/modules/public-data/sync-run';

const KEY = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789ab+cd==';
const ON = { stationSyncWorkerEnabled: true };

function build(config: Partial<PublicDataConfig> = {}, pool: Pool | null = {} as Pool, syncIfDue = vi.fn(async () => null)) {
  const worker = new StationSyncWorker(
    { ...loadPublicDataConfig({ DATA_GO_KR_SERVICE_KEY: KEY }), ...config },
    pool,
    { syncIfDue } as unknown as StationSyncService,
  );
  return { worker, syncIfDue };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('StationSyncWorker', () => {
  it('starts only when the flag is on and both the key and the database are configured', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const stopped = [build(), build({ ...ON, dataGoKrServiceKey: null }), build(ON, null)];
    for (const { worker, syncIfDue } of stopped) {
      worker.onModuleInit();
      expect(syncIfDue).not.toHaveBeenCalled();
      worker.onModuleDestroy();
    }
    expect(error.mock.calls).toEqual([
      ['station_sync_worker_not_started', { reason: 'service_key_missing' }],
      ['station_sync_worker_not_started', { reason: 'postgres_not_configured' }],
    ]);
  });

  it('checks right away, then every tick, and stops on destroy', async () => {
    vi.useFakeTimers();
    const { worker, syncIfDue } = build(ON);
    worker.onModuleInit();
    expect(syncIfDue).toHaveBeenCalledTimes(1);
    // Async advance lets each tick's promise settle, as it would between ticks 30 minutes apart.
    await vi.advanceTimersByTimeAsync(SYNC_TICK_MS * 2);
    expect(syncIfDue).toHaveBeenCalledTimes(3);
    worker.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(SYNC_TICK_MS * 2);
    expect(syncIfDue).toHaveBeenCalledTimes(3);
  });

  it('logs a failed sweep and never overlaps two syncs', async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let release: () => void = () => undefined;
    const syncIfDue = vi.fn(
      () =>
        new Promise<null>((_, reject) => {
          release = () => reject(new Error('db down'));
        }),
    );
    const { worker } = build(ON, {} as Pool, syncIfDue);
    worker.onModuleInit();
    vi.advanceTimersByTime(SYNC_TICK_MS);
    expect(syncIfDue).toHaveBeenCalledTimes(1);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(error).toHaveBeenCalledWith('station_sync_failed', { error: 'db down' });
    vi.advanceTimersByTime(SYNC_TICK_MS);
    expect(syncIfDue).toHaveBeenCalledTimes(2);
    worker.onModuleDestroy();
  });
});
