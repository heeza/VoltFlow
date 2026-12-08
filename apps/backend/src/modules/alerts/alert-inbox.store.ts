import type { Pool } from 'pg';
import { ANALYSIS_ROWS_SQL, INBOX_SQL } from './alert-inbox-sql';
import { MAX_ANALYSIS_ROWS, type AlertAnalysisRow } from './alert-analysis';
import { PHANTOM_DRAIN_ALERT_TYPE } from './safety-alerts';

export const ALERT_INBOX = Symbol('ALERT_INBOX');

export interface AlertItem {
  id: string;
  vehicleId: string;
  type: string;
  severity: string;
  title: string;
  body: string;
  guide: string | null;
  metadata: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}
export interface InboxQuery {
  unread?: boolean;
  type?: string;
  before?: [string, string];
  limit: number;
}
export interface AlertInbox {
  list(vehicle: string, query: InboxQuery): Promise<AlertItem[]>;
  read(vehicle: string, ids: string[] | null): Promise<number>;
  count(user: string): Promise<number>;
  /** Newest first, at most MAX_ANALYSIS_ROWS. */
  analysisRows(vehicle: string, fromIso: string): Promise<AlertAnalysisRow[]>;
}

export class PostgresAlertInbox implements AlertInbox {
  constructor(private readonly db: Pick<Pool, 'query'>) {}
  async list(vehicle: string, q: InboxQuery) {
    const { rows } = await this.db.query<AlertItem>(INBOX_SQL,
      [vehicle, q.unread, q.type, q.before?.[0], q.before?.[1], q.limit]);
    return rows;
  }
  async read(vehicle: string, ids: string[] | null) {
    const result = await this.db.query(`UPDATE alert_events SET is_read = true WHERE vehicle_id = $1
      AND NOT is_read AND ($2::uuid[] IS NULL OR id = ANY($2))`, [vehicle, ids]);
    return result.rowCount ?? 0;
  }
  async count(user: string) {
    const { rows } = await this.db.query(`SELECT count(*) AS n FROM alert_events e
      JOIN vehicles v ON v.id = e.vehicle_id JOIN tesla_accounts a ON a.id = v.tesla_account_id
      WHERE a.user_id = $1 AND NOT e.is_read`, [user]);
    return Number(rows[0].n);
  }
  async analysisRows(vehicle: string, fromIso: string) {
    return (await this.db.query<AlertAnalysisRow>(ANALYSIS_ROWS_SQL, [vehicle, fromIso, MAX_ANALYSIS_ROWS])).rows;
  }
}

export class InMemoryAlertInbox implements AlertInbox {
  readonly items: AlertItem[] = [];
  readonly owners = new Map<string, string>();

  async list(vehicle: string, q: InboxQuery) {
    return this.items.filter(i => i.vehicleId === vehicle && (q.unread === undefined || q.unread !== i.isRead)
      && (!q.type || q.type === i.type) && (!q.before || i.createdAt < q.before[0]
        || (i.createdAt === q.before[0] && i.id < q.before[1])))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, q.limit);
  }

  async read(vehicle: string, ids: string[] | null) {
    const items = this.items.filter(i => !i.isRead && i.vehicleId === vehicle && (!ids || ids.includes(i.id)));
    for (const item of items) item.isRead = true;
    return items.length;
  }

  async count(user: string) {
    return this.items.filter(i => !i.isRead && this.owners.get(i.vehicleId) === user).length;
  }

  async analysisRows(vehicle: string, fromIso: string) {
    const drain = (i: AlertItem, key: string) => {
      const value = i.type === PHANTOM_DRAIN_ALERT_TYPE ? i.metadata?.[key] : null;
      return typeof value === 'number' ? value : null;
    };
    return this.items.filter(i => i.vehicleId === vehicle && i.createdAt >= fromIso)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_ANALYSIS_ROWS)
      .map(i => ({ type: i.type, createdAt: i.createdAt,
        ratePctPerHour: drain(i, 'rate_pct_per_hour'), dropPct: drain(i, 'drop_pct') }));
  }
}
