import { HttpException, Inject, Injectable } from '@nestjs/common';
import { createHash, verify } from 'node:crypto';
import { parseCompactJws } from '../users/compact-jws';
import { PROVIDER_HTTP, record, type ProviderHttpTransport } from '../users/provider-http';
import { appleSigningKey } from './apple-certificate-chain';
import { googlePlayPurchase } from './google-play';
import { PURCHASE_CONFIG, type PaidPlan, type PurchaseConfig, type StoreProvider } from './purchase.config';

const GOOGLE_ENTITLED_STATES = new Set([
  'SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED',
]);

export interface VerifiedPurchase {
  provider: StoreProvider;
  plan: PaidPlan;
  purchaseId: string;
  expiresAt: Date;
  verifiedAt: Date;
}

export function invalidPurchase(): HttpException {
  return new HttpException({ error: 'invalid_purchase' }, 400);
}

@Injectable()
export class PurchaseVerificationService {
  constructor(
    @Inject(PURCHASE_CONFIG) private readonly config: PurchaseConfig,
    @Inject(PROVIDER_HTTP) private readonly http: ProviderHttpTransport,
  ) {}

  enabledStores(): StoreProvider[] {
    return (['apple', 'google'] as const).filter((provider) => this.config[provider].enabled);
  }

  assertEnabled(provider: StoreProvider): void {
    if (!this.config[provider].enabled) throw new HttpException({ error: 'provider_disabled' }, 503);
  }

  apple(userId: string, transaction: string): VerifiedPurchase {
    this.assertEnabled('apple');
    try {
      return this.verifyApple(userId, transaction);
    } catch {
      throw invalidPurchase();
    }
  }

  async google(userId: string, token: string, productId: string): Promise<VerifiedPurchase> {
    this.assertEnabled('google');
    try {
      const plan = this.config.google.products.get(productId);
      if (!plan) throw invalidPurchase();
      const verifiedAt = new Date();
      const data = await googlePlayPurchase(this.config.google, this.http, token);
      const account = record(data.externalAccountIdentifiers);
      if (account.obfuscatedExternalAccountId !== sha256(userId.toLowerCase())
        || (data.testPurchase != null && !this.config.testPurchases)
        || typeof data.subscriptionState !== 'string' || !GOOGLE_ENTITLED_STATES.has(data.subscriptionState)) {
        throw invalidPurchase();
      }
      return {
        provider: 'google', plan, purchaseId: sha256(JSON.stringify([token, productId])),
        expiresAt: googleExpiry(data, productId), verifiedAt,
      };
    } catch {
      throw invalidPurchase();
    }
  }

  private verifyApple(userId: string, transaction: string): VerifiedPurchase {
    const { header, claims, signed, signature } = parseCompactJws(transaction);
    const { rootCaPem, bundleId, environment, products } = this.config.apple;
    const { signedDate, expiresDate, productId, originalTransactionId, appAccountToken } = claims;
    const now = Date.now();
    if (header.alg !== 'ES256' || signature.length !== 64 || !timestamp(signedDate) || signedDate > now + 60_000) {
      throw invalidPurchase();
    }
    // shortcut: offline certificate and transaction checks, add live revocation checks before relying on instant revocation
    const key = appleSigningKey(header.x5c, rootCaPem, signedDate);
    if (!verify('sha256', signed, { key, dsaEncoding: 'ieee-p1363' }, signature)) throw invalidPurchase();
    const plan = typeof productId === 'string' ? products.get(productId) : undefined;
    if (!plan || !bundleId || claims.bundleId !== bundleId 
      || (claims.environment !== environment && !(this.config.testPurchases && claims.environment === 'Sandbox'))
      || claims.revocationDate != null || claims.isUpgraded === true
      || !timestamp(expiresDate) || expiresDate <= Math.max(signedDate, now)
      || typeof originalTransactionId !== 'string' || !/^\d{1,32}$/.test(originalTransactionId)
      || typeof appAccountToken !== 'string' || appAccountToken.toLowerCase() !== userId.toLowerCase()) {
      throw invalidPurchase();
    }
    return {
      provider: 'apple', plan, purchaseId: originalTransactionId,
      expiresAt: new Date(expiresDate), verifiedAt: new Date(signedDate),
    };
  }
}

function timestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value < 8.64e15;
}

function googleExpiry(data: Record<string, unknown>, product: string): Date {
  if (!Array.isArray(data.lineItems)) throw invalidPurchase();
  let latest = 0;
  for (const entry of data.lineItems) {
    const item = record(entry);
    if (item.productId !== product || typeof item.expiryTime !== 'string') continue;
    const expiry = Date.parse(item.expiryTime);
    if (Number.isFinite(expiry)) latest = Math.max(latest, expiry);
  }
  if (latest <= Date.now()) throw invalidPurchase();
  return new Date(latest);
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
