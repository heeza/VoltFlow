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
const GOOGLE_ENDED_STATES = new Set([
  'SUBSCRIPTION_STATE_EXPIRED', 'SUBSCRIPTION_STATE_ON_HOLD', 'SUBSCRIPTION_STATE_PAUSED',
]);

export interface VerifiedPurchase {
  provider: StoreProvider;
  plan: PaidPlan;
  purchaseId: string;
  expiresAt: Date;
  verifiedAt: Date;
  /** Set when the store took the subscription back or stopped it; the purchase then grants nothing. */
  ended?: 'revoked' | 'expired';
  /** End of the paid period this result is about, when `expiresAt` is something else (a refund date, a grace period). */
  periodEnd?: Date;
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
      const { userId: owner, purchase } = this.appleTransaction(this.appleClaims(transaction)) ?? {};
      if (!purchase || purchase.ended || purchase.expiresAt.getTime() <= Date.now()
        || owner !== userId.toLowerCase()) throw invalidPurchase();
      return purchase;
    } catch {
      throw invalidPurchase();
    }
  }

  /**
   * An App Store Server Notification (version 2). Null when it is genuine but changes no plan here: a test, another
   * product, or a purchase that carries no account. Throws when it is not from Apple.
   */
  appleNotification(payload: string): { userId: string; purchase: VerifiedPurchase } | null {
    this.assertEnabled('apple');
    try {
      const { data } = this.appleClaims(payload);
      if (data == null) return null;
      const { signedTransactionInfo, signedRenewalInfo } = record(data);
      if (typeof signedTransactionInfo !== 'string') return null;
      const result = this.appleTransaction(this.appleClaims(signedTransactionInfo));
      if (!result || result.purchase.ended || typeof signedRenewalInfo !== 'string') return result;
      // A failed renewal keeps the plan while Apple retries the card, if the app has a billing grace period.
      const renewal = this.appleClaims(signedRenewalInfo);
      const { purchase } = result;
      const grace = renewal.gracePeriodExpiresDate;
      if (renewal.originalTransactionId === purchase.purchaseId && timestamp(grace) && grace > purchase.expiresAt.getTime()) {
        purchase.periodEnd = purchase.expiresAt = new Date(grace);
      }
      return result;
    } catch {
      throw invalidPurchase();
    }
  }

  /** `owns` answers for a purchase without an account id: Google drops it once a purchase made in the Play Store is acknowledged. */
  async google(
    userId: string, token: string, productId: string, owns: (purchaseId: string) => Promise<boolean> = async () => false,
  ): Promise<VerifiedPurchase> {
    this.assertEnabled('google');
    try {
      const verifiedAt = new Date();
      if (!this.config.google.products.has(productId)) throw invalidPurchase();
      const data = await googlePlayPurchase(this.config.google, this.http, token);
      const purchase = data && this.googlePurchases(data, token, verifiedAt).find(({ purchaseId }) =>
        purchaseId === googlePurchaseId(token, productId));
      if (!purchase || purchase.ended || purchase.expiresAt.getTime() <= Date.now()) throw invalidPurchase();
      const account = googleAccount(data);
      if (account === undefined ? !await owns(purchase.purchaseId) : account !== sha256(userId.toLowerCase())) {
        throw invalidPurchase();
      }
      return purchase;
    } catch {
      throw invalidPurchase();
    }
  }

  /** What Google Play says about a subscription now, for a notification. Throws when Google could not be asked. */
  async googleStatus(token: string): Promise<VerifiedPurchase[]> {
    this.assertEnabled('google');
    const verifiedAt = new Date();
    const data = await googlePlayPurchase(this.config.google, this.http, token);
    return data ? this.googlePurchases(data, token, verifiedAt) : [];
  }

  /** Claims of a payload that Apple signed; throws for any other. */
  private appleClaims(token: string): Record<string, unknown> & { signedDate: number } {
    const { header, claims, signed, signature } = parseCompactJws(token);
    const { signedDate } = claims;
    if (header.alg !== 'ES256' || signature.length !== 64 || !timestamp(signedDate) || signedDate > Date.now() + 60_000) {
      throw invalidPurchase();
    }
    // shortcut: offline certificate checks, no OCSP lookup for a signing certificate that Apple itself withdrew
    const key = appleSigningKey(header.x5c, this.config.apple.rootCaPem, signedDate);
    if (!verify('sha256', signed, { key, dsaEncoding: 'ieee-p1363' }, signature)) throw invalidPurchase();
    return { ...claims, signedDate };
  }

  private appleTransaction(
    claims: Record<string, unknown> & { signedDate: number },
  ): { userId: string; purchase: VerifiedPurchase } | null {
    const { bundleId, environment, products } = this.config.apple;
    const { signedDate, expiresDate, productId, originalTransactionId, appAccountToken, revocationDate } = claims;
    const plan = typeof productId === 'string' ? products.get(productId) : undefined;
    if (!plan || !bundleId || claims.bundleId !== bundleId
      || (claims.environment !== environment && !(this.config.testPurchases && claims.environment === 'Sandbox'))
      || claims.isUpgraded === true || !timestamp(expiresDate)
      || typeof originalTransactionId !== 'string' || !/^\d{1,32}$/.test(originalTransactionId)
      || typeof appAccountToken !== 'string') {
      return null;
    }
    const purchase: VerifiedPurchase = {
      provider: 'apple', plan, purchaseId: originalTransactionId,
      expiresAt: new Date(expiresDate), verifiedAt: new Date(signedDate),
    };
    if (revocationDate != null) {
      purchase.ended = 'revoked';
      purchase.periodEnd = purchase.expiresAt;
      purchase.expiresAt = new Date(Math.min(expiresDate, timestamp(revocationDate) ? revocationDate : signedDate));
    }
    return { userId: appAccountToken.toLowerCase(), purchase };
  }

  /** One result for each configured product in the subscription. */
  private googlePurchases(data: Record<string, unknown>, token: string, verifiedAt: Date): VerifiedPurchase[] {
    const state = data.subscriptionState;
    const ended = typeof state === 'string' && GOOGLE_ENDED_STATES.has(state);
    if ((!ended && (typeof state !== 'string' || !GOOGLE_ENTITLED_STATES.has(state)))
      || (data.testPurchase != null && !this.config.testPurchases) || !Array.isArray(data.lineItems)) {
      return [];
    }
    const latest = new Map<string, number>();
    for (const entry of data.lineItems) {
      const { productId, expiryTime } = record(entry);
      const expiry = typeof expiryTime === 'string' ? Date.parse(expiryTime) : NaN;
      if (typeof productId !== 'string' || !Number.isFinite(expiry)) continue;
      latest.set(productId, Math.max(latest.get(productId) ?? 0, expiry));
    }
    return [...latest].flatMap(([productId, expiry]) => {
      const plan = this.config.google.products.get(productId);
      if (!plan) return [];
      return [{
        provider: 'google' as const, plan, purchaseId: googlePurchaseId(token, productId), verifiedAt,
        expiresAt: new Date(ended ? Math.min(expiry, verifiedAt.getTime()) : expiry),
        ...(ended ? { ended: 'expired' as const } : {}),
      }];
    });
  }
}

function timestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value < 8.64e15;
}

function googlePurchaseId(token: string, productId: string): string {
  return sha256(JSON.stringify([token, productId]));
}

/** The account the purchase was made for. A renewal bought in the Play Store names the account of the expired one. */
function googleAccount(data: Record<string, unknown>): unknown {
  const own = data.externalAccountIdentifiers && record(data.externalAccountIdentifiers).obfuscatedExternalAccountId;
  if (own != null) return own;
  const before = data.outOfAppPurchaseContext && record(data.outOfAppPurchaseContext).expiredExternalAccountIdentifiers;
  return (before && record(before).obfuscatedExternalAccountId) ?? undefined;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
