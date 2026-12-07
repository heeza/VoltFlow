import type { Pool } from 'pg';

/** Shared PostgreSQL pool. Null when persistence is not 'postgres'. */
export const POSTGRES_POOL = Symbol('POSTGRES_POOL');

export type { Pool };
