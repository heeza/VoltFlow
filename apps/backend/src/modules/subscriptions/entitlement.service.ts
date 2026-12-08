import { HttpException, Inject, Injectable } from '@nestjs/common';
import { ENTITLEMENTS, type Feature, type Plan } from './entitlements';
import { SUBSCRIPTIONS_STORE, type SubscriptionsStore } from './subscriptions.store';

const DAY_MS = 86_400_000;

@Injectable()
export class EntitlementService {
  constructor(@Inject(SUBSCRIPTIONS_STORE) private readonly store: SubscriptionsStore) {}

  async subscriptionFor(userId: string) {
    const subscription = await this.store.effective(userId);
    if (!subscription) throw new HttpException({ error: 'account_not_found' }, 404);
    return subscription;
  }

  async planFor(userId: string): Promise<Plan> {
    return (await this.store.effective(userId))?.plan ?? 'FREE';
  }

  async historyWindow(
    userId: string,
    feature: 'driveHistoryDays' | 'chargeHistoryDays',
    from: string | null,
  ): Promise<{ from: string | null; historyLimitedToDays?: number }> {
    const days = ENTITLEMENTS[await this.planFor(userId)][feature];
    if (!Number.isFinite(days)) return { from };

    const cutoff = new Date(Date.now() - days * DAY_MS).toISOString();
    return { from: from && Date.parse(from) > Date.parse(cutoff) ? from : cutoff, historyLimitedToDays: days };
  }

  async can(userId: string, feature: Feature): Promise<boolean> {
    const features = ENTITLEMENTS[await this.planFor(userId)];
    return Object.hasOwn(features, feature) && Boolean(features[feature]);
  }
}
