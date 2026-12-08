import { HttpException } from '@nestjs/common';
import type { Pool } from 'pg';
import { UUID_PATTERN } from '../users/users.store';
import type { Plan } from './entitlements';
import type { VerifiedPurchase } from './purchase-verification.service';
import { EFFECTIVE_SUBSCRIPTION_SQL, SAVE_PURCHASE_SQL } from './subscriptions-sql';

export const SUBSCRIPTIONS_STORE = Symbol('SUBSCRIPTIONS_STORE');

export interface EffectiveSubscription {
  plan: Plan;
  expires_at: Date | null;
}

export interface SubscriptionsStore {
  effective(userId: string): Promise<EffectiveSubscription | null>;
  save(userId: string, purchase: VerifiedPurchase): Promise<boolean>;
}

export class PostgresSubscriptionsStore implements SubscriptionsStore {
  constructor(private readonly pool: Pool | null) {}

  async effective(userId: string): Promise<EffectiveSubscription | null> {
    if (!UUID_PATTERN.test(userId)) return null;
    const result = await this.database().query<EffectiveSubscription>(EFFECTIVE_SUBSCRIPTION_SQL, [userId]);
    return result.rows[0] ?? null;
  }

  async save(userId: string, purchase: VerifiedPurchase): Promise<boolean> {
    if (!UUID_PATTERN.test(userId)) return false;
    const { plan, provider, purchaseId, expiresAt, verifiedAt } = purchase;
    try {
      const result = await this.database().query(SAVE_PURCHASE_SQL, [userId, plan, provider, purchaseId, expiresAt, verifiedAt]);
      return result.rowCount === 1;
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === '23503') return false;
      throw error;
    }
  }

  private database(): Pool {
    if (!this.pool) throw new HttpException({ error: 'account_storage_unavailable' }, 503);
    return this.pool;
  }
}
