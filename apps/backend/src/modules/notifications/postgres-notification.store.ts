import { HttpException } from '@nestjs/common';
import type { Pool } from 'pg';
import { pushTokenInUse, type DeviceInput, type NotificationStore, type Outcome, type PendingAlert,
  type Preferences, type RegisteredDevice } from './notification.store';
import { CLAIM_ALERT_SQL, PRUNE_DEVICES_SQL, REGISTER_DEVICE_SQL } from './notifications-sql';

export class PostgresNotificationStore implements NotificationStore {
  constructor(private readonly db: Pick<Pool, 'query'>) {}
  async register(user: string, device: DeviceInput) {
    const { rows } = await this.db.query<{ id: string }>(REGISTER_DEVICE_SQL,
      [user, device.platform, device.pushToken, device.appVersion, device.language]);
    if (!rows.length) {
      const known = await this.db.query('SELECT 1 FROM users WHERE id = $1', [user]);
      throw known.rowCount ? pushTokenInUse() : new HttpException({ error: 'user_not_found' }, 404);
    }
    // Runs after the insert is visible, so concurrent registrations still end at the limit.
    await this.db.query(PRUNE_DEVICES_SQL, [user]);
    return rows[0];
  }
  async remove(user: string, id: string, registration?: string) {
    const { rowCount } = await this.db.query(`DELETE FROM user_devices WHERE user_id = $1 AND id = $2
      AND ($3::uuid IS NULL OR registration = $3)`, [user, id, registration]);
    return rowCount === 1;
  }
  async preferences(user: string) {
    const { rows } = await this.db.query<Preferences>(`SELECT COALESCE(p.types,'{}') AS types, p.quiet_hours AS "quietHours"
      FROM users u LEFT JOIN notification_preferences p ON p.user_id = u.id WHERE u.id = $1`, [user]);
    if (!rows.length) throw new HttpException({ error: 'user_not_found' }, 404);
    return rows[0];
  }
  async put(user: string, prefs: Preferences) {
    const { rowCount } = await this.db.query(`INSERT INTO notification_preferences (user_id, types, quiet_hours)
      SELECT id,$2,$3 FROM users WHERE id = $1 FOR KEY SHARE
      ON CONFLICT (user_id) DO UPDATE SET types = EXCLUDED.types, quiet_hours = EXCLUDED.quiet_hours`,
      [user, prefs.types, prefs.quietHours]);
    if (!rowCount) throw new HttpException({ error: 'user_not_found' }, 404);
    return prefs;
  }
  async devices(user: string) {
    return (await this.db.query<RegisteredDevice>(`SELECT id, user_id AS "userId", registration,
      platform, push_token AS "pushToken", language FROM user_devices WHERE user_id = $1`, [user])).rows;
  }
  async claim() { return (await this.db.query<PendingAlert>(CLAIM_ALERT_SQL)).rows[0]; }
  async finish(id: string, outcome: Outcome) {
    await this.db.query(`UPDATE alert_events SET push_status = $2,
      pushed_at = CASE WHEN $2 IN ('sent','partial') THEN now() END WHERE id = $1 AND push_status = 'claimed'`,
      [id, outcome]);
  }
}
