import type { Pool } from 'pg';
import { errorMessage } from './public-data-json';
import type { PublicDataStore } from './public-data.repository';
import type { SyncJob, SyncRunSummary } from './public-data.types';
import { kstDate, kstHour } from '../charging/tariff-resolver';

/** Both jobs may first run at 04:00 KST, after the portal and Opinet have published the previous day. */
export const DAILY_SYNC_KST_HOUR = 4;
/** How often a worker checks whether its daily run is due. */
export const SYNC_TICK_MS = 30 * 60_000;
const ERROR_MAX_LENGTH = 300;

export function isPastDailySyncHour(nowIso: string): boolean {
  return (kstHour(nowIso) ?? 0) >= DAILY_SYNC_KST_HOUR;
}

/** Midnight of the current KST calendar day, as a timestamp Postgres can compare `started_at` with. */
function kstDayStart(nowIso: string): string {
  return `${kstDate(nowIso)}T00:00:00+09:00`;
}

/** Runs `task` between a RUNNING row and its outcome. A failure is recorded, not thrown. */
export async function runRecorded(
  store: PublicDataStore,
  job: SyncJob,
  task: () => Promise<Record<string, number>>,
): Promise<SyncRunSummary> {
  const runId = await store.startRun(job);
  try {
    const counts = await task();
    await store.finishRun(runId, 'SUCCEEDED', counts, null);
    return { status: 'SUCCEEDED', counts };
  } catch (error) {
    const message = errorMessage(error).slice(0, ERROR_MAX_LENGTH);
    await store.finishRun(runId, 'FAILED', {}, message);
    return { status: 'FAILED', error: message };
  }
}

/** Today's run of the job, or null before 04:00 KST and once it has already succeeded today. */
export async function runDailyIfDue(
  store: PublicDataStore,
  job: SyncJob,
  nowIso: string,
  task: () => Promise<SyncRunSummary>,
): Promise<SyncRunSummary | null> {
  if (!isPastDailySyncHour(nowIso) || (await store.hasSucceededSince(job, kstDayStart(nowIso)))) return null;
  return task();
}

/** Calls `tick` now and then every SYNC_TICK_MS. Returns what stops it. */
export function startTicker(tick: () => Promise<void>): () => void {
  void tick();
  const timer = setInterval(() => void tick(), SYNC_TICK_MS);
  timer.unref?.();
  return () => clearInterval(timer);
}
