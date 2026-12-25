import type { Pool } from 'pg';
import { TeslaUsageService } from '../src/modules/tesla/usage/tesla-usage.service';

/** Without a database nothing is metered or refused. */
export const unmetered = new TeslaUsageService(null, { monthlyBudgetUsd: 10 });

export const meteredBy = (pool: Pool, monthlyBudgetUsd = 1_000_000) => new TeslaUsageService(pool, { monthlyBudgetUsd });
