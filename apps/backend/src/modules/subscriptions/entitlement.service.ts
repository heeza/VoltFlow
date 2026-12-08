import { HttpException, Inject, Injectable } from '@nestjs/common';
import { ENTITLEMENTS, type Feature, type Plan } from './entitlements';
import { SUBSCRIPTIONS_STORE, type SubscriptionsStore } from './subscriptions.store';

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

  async can(userId: string, feature: Feature): Promise<boolean> {
    const features = ENTITLEMENTS[await this.planFor(userId)];
    return Object.hasOwn(features, feature) && Boolean(features[feature]);
  }
}
