export const PURCHASE_CONFIG = Symbol('PURCHASE_CONFIG');
export type StoreProvider = 'apple' | 'google';
export type PaidPlan = 'PRO' | 'FOUNDERS';

interface ProductConfig {
  enabled: boolean;
  products: ReadonlyMap<string, PaidPlan>;
}

export interface PurchaseConfig {
  /** Free test purchases: App Store sandbox (TestFlight, App Review) and Google Play license testers. */
  testPurchases: boolean;
  apple: ProductConfig & { rootCaPem: string; bundleId: string; environment: 'Production' | 'Sandbox' };
  google: ProductConfig & {
    serviceAccountEmail: string; privateKey: string; packageName: string;
    /** Who may deliver Real-time developer notifications: the push subscription's audience and service account. */
    notifications: { audience: string; pushServiceAccount: string };
  };
}

export function loadPurchaseConfig(env: NodeJS.ProcessEnv): PurchaseConfig {
  return {
    testPurchases: env.STORE_TEST_PURCHASES_ENABLED === 'true',
    apple: {
      enabled: env.STORE_PURCHASE_APPLE_ENABLED === 'true',
      products: productPlans(env.APPLE_PRO_PRODUCT_IDS, env.APPLE_FOUNDERS_PRODUCT_IDS),
      rootCaPem: pem(env.APPLE_ROOT_CA_PEM),
      bundleId: env.APPLE_BUNDLE_ID?.trim() ?? '',
      environment: env.APPLE_STORE_ENVIRONMENT === 'Sandbox' && env.NODE_ENV !== 'production'
        ? 'Sandbox' : 'Production',
    },
    google: {
      enabled: env.STORE_PURCHASE_GOOGLE_ENABLED === 'true',
      products: productPlans(env.GOOGLE_PLAY_PRO_PRODUCT_IDS, env.GOOGLE_PLAY_FOUNDERS_PRODUCT_IDS),
      serviceAccountEmail: env.GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL?.trim() ?? '',
      privateKey: pem(env.GOOGLE_PLAY_PRIVATE_KEY),
      packageName: env.GOOGLE_PLAY_PACKAGE_NAME?.trim() ?? '',
      notifications: {
        audience: env.GOOGLE_PLAY_NOTIFICATIONS_AUDIENCE?.trim() ?? '',
        pushServiceAccount: env.GOOGLE_PLAY_NOTIFICATIONS_SERVICE_ACCOUNT?.trim() ?? '',
      },
    },
  };
}

function productPlans(pro = '', founders = ''): ReadonlyMap<string, PaidPlan> {
  const ids = (list: string) => list.split(',').map((id) => id.trim()).filter(Boolean);
  const products = new Map<string, PaidPlan>(ids(pro).map((id) => [id, 'PRO']));
  for (const id of ids(founders)) {
    if (products.get(id) === 'PRO') throw new Error('duplicate_store_product_mapping');
    products.set(id, 'FOUNDERS');
  }
  return products;
}

function pem(value: string | undefined): string {
  return value?.replace(/\\n/g, '\n').trim() ?? '';
}
