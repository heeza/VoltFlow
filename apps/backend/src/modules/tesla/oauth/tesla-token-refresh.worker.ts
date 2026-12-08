import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_POOL, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';
import { TeslaOAuthService } from './tesla-oauth.service';

const DEFAULT_INTERVAL_MS = 5 * 60_000;
/** Refresh ahead of expiry so a command or sync never meets an expired token. */
const REFRESH_AHEAD_MINUTES = 60;
const BATCH_SIZE = 100;

export const FIND_EXPIRING_ACCOUNTS_SQL = `
SELECT id FROM tesla_accounts
WHERE token_expires_at < NOW() + make_interval(mins => $1)
ORDER BY token_expires_at ASC
LIMIT $2
`.trim();

/**
 * Keeps stored Tesla tokens fresh. Off unless TESLA_TOKEN_REFRESH_WORKER_ENABLED=true;
 * refreshStoredAccount itself refuses unless TESLA_FLEET_API_ENABLED=true.
 */
@Injectable()
export class TeslaTokenRefreshWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(POSTGRES_POOL) private readonly pool: Pool | null,
    private readonly oauth: TeslaOAuthService,
  ) {}

  onModuleInit(): void {
    if (process.env.TESLA_TOKEN_REFRESH_WORKER_ENABLED?.trim().toLowerCase() !== 'true') return;
    if (!this.pool || !this.config.fleetApiEnabled) return;
    const raw = Number(process.env.TESLA_TOKEN_REFRESH_INTERVAL_MS);
    this.timer = setInterval(() => void this.tick(), Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Returns how many accounts were refreshed; one failing account never stops the rest. */
  async refreshExpiring(): Promise<number> {
    if (!this.pool) return 0;
    const due = await this.pool.query(FIND_EXPIRING_ACCOUNTS_SQL, [REFRESH_AHEAD_MINUTES, BATCH_SIZE]);
    let refreshed = 0;
    for (const row of due.rows) {
      try {
        await this.oauth.refreshStoredAccount(String(row.id));
        refreshed += 1;
      } catch (error) {
        console.error('tesla_token_refresh_failed', { accountId: row.id, error: error instanceof Error ? error.message : String(error) });
      }
    }
    return refreshed;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.refreshExpiring();
    } catch (error) {
      console.error('tesla_token_refresh_sweep_failed', { error: error instanceof Error ? error.message : String(error) });
    } finally {
      this.running = false;
    }
  }
}
