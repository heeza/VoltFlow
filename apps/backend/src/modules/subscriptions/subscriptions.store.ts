import { HttpException } from '@nestjs/common';
import type { Pool } from 'pg';
import { UUID_PATTERN } from '../users/users.store';
import type { Plan } from './entitlements';
import type { VerifiedPurchase } from './purchase-verification.service';
import type { StoreProvider } from './purchase.config';
import { EFFECTIVE_SUBSCRIPTION_SQL, SAVE_PURCHASE_SQL } from './subscriptions-sql';

export const SUBSCRIPTIONS_STORE = Symbol('SUBSCRIPTIONS_STORE');

export interface EffectiveSubscription {
  plan: Plan;
  expires_at: Date | null;
  trial: boolean;
}

export interface SubscriptionsStore {
  effective(userId: string): Promise<EffectiveSubscription | null>;
  /** False when the account is gone or the purchase belongs to another account. An older result changes nothing. */
  save(userId: string, purchase: VerifiedPurchase): Promise<boolean>;
  ownerOf(provider: StoreProvider, purchaseId: string): Promise<string | null>;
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
    const { plan, provider, purchaseId, expiresAt, verifiedAt, ended, periodEnd } = purchase;
    try {
      const result = await this.database().query(SAVE_PURCHASE_SQL, [
        userId, plan, provider, purchaseId, expiresAt, verifiedAt, ended ?? 'active', periodEnd ?? expiresAt,
      ]);
      return result.rowCount === 1;
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === '23503') return false;
      throw error;
    }
  }

  async ownerOf(provider: StoreProvider, purchaseId: string): Promise<string | null> {
    const result = await this.database().query<{ user_id: string }>(
      'SELECT user_id FROM subscriptions WHERE store_provider = $1 AND store_purchase_id = $2', [provider, purchaseId],
    );
    return result.rows[0]?.user_id ?? null;
  }

  private database(): Pool {
    if (!this.pool) throw new HttpException({ error: 'account_storage_unavailable' }, 503);
    return this.pool;
  }
}
