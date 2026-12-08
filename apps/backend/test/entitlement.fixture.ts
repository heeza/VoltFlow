import { EntitlementService } from '../src/modules/subscriptions/entitlement.service';
import type { Plan } from '../src/modules/subscriptions/entitlements';

export const TEST_USER_ID = '11111111-1111-4111-8111-111111111110';

export function entitlementsFor(plan: Plan): EntitlementService {
  return new EntitlementService({
    effective: async () => plan === 'FREE' ? null : { plan, expires_at: null },
    save: async () => { throw new Error('Unexpected purchase write'); },
  });
}
