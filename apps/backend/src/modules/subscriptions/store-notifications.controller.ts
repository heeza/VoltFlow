import { Body, Controller, Headers, HttpCode, HttpException, Inject, Logger, Post } from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { verifyIdToken } from '../users/oidc-id-token';
import { OidcJwks } from '../users/oidc-jwks';
import { PROVIDER_HTTP, record, type ProviderHttpTransport } from '../users/provider-http';
import { PurchaseVerificationService, type VerifiedPurchase } from './purchase-verification.service';
import { PURCHASE_CONFIG, type PurchaseConfig } from './purchase.config';
import { SUBSCRIPTIONS_STORE, type SubscriptionsStore } from './subscriptions.store';

const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/**
 * The stores call these when a subscription renews, stops or is refunded, so the plan is right even if the app stays
 * closed. A 2xx answer means "do not send this again"; for anything else the store retries later.
 */
@Public()
@Controller('store-notifications')
export class StoreNotificationsController {
  private readonly logger = new Logger(StoreNotificationsController.name);
  private readonly googleKeys: OidcJwks;

  constructor(
    @Inject(PURCHASE_CONFIG) private readonly config: PurchaseConfig,
    @Inject(SUBSCRIPTIONS_STORE) private readonly store: SubscriptionsStore,
    @Inject(PROVIDER_HTTP) http: ProviderHttpTransport,
    private readonly verification: PurchaseVerificationService,
  ) {
    this.googleKeys = new OidcJwks('https://www.googleapis.com/oauth2/v3/certs', http);
  }

  @Post('apple')
  @HttpCode(204)
  async apple(@Body() body: unknown): Promise<void> {
    this.verification.assertEnabled('apple');
    const { signedPayload } = object(body);
    if (typeof signedPayload !== 'string') throw invalidRequest();
    const change = this.verification.appleNotification(signedPayload);
    // An account deleted since then is simply not found.
    if (change) await this.apply(change.userId, change.purchase);
  }

  @Post('google')
  @HttpCode(204)
  async google(@Headers('authorization') authorization: string | undefined, @Body() body: unknown): Promise<void> {
    this.verification.assertEnabled('google');
    await this.assertFromPubSub(authorization);
    const token = purchaseTokenOf(body, this.config.google.packageName);
    if (!token) return;
    let purchases: VerifiedPurchase[];
    try {
      purchases = await this.verification.googleStatus(token);
    } catch {
      this.logger.warn('Google Play could not be asked about a subscription; the notification will be retried');
      throw new HttpException({ error: 'store_unavailable' }, 503);
    }
    for (const purchase of purchases) {
      // A purchase the app has not handed over yet has no owner here. The app hands it over itself.
      const owner = await this.store.ownerOf(purchase.provider, purchase.purchaseId);
      if (owner) await this.apply(owner, purchase);
    }
  }

  private async apply(userId: string, purchase: VerifiedPurchase): Promise<void> {
    const saved = await this.store.save(userId, purchase);
    this.logger.log(`${purchase.provider} subscription ${purchase.ended ?? 'active'}${saved ? '' : ' (no matching account)'}`);
  }

  private async assertFromPubSub(authorization: string | undefined): Promise<void> {
    const { audience, pushServiceAccount } = this.config.google.notifications;
    if (!audience || !pushServiceAccount) throw new HttpException({ error: 'notifications_not_configured' }, 503);
    const token = /^Bearer ([A-Za-z0-9._-]{1,8192})$/.exec(authorization ?? '')?.[1];
    let claims;
    try {
      claims = token && await verifyIdToken(token, this.googleKeys, GOOGLE_ISSUERS, [audience], { anyAuthorizedParty: true });
    } catch {
      throw new HttpException({ error: 'store_unavailable' }, 503);
    }
    if (!claims || claims.email !== pushServiceAccount || claims.email_verified !== true) {
      throw new HttpException({ error: 'unauthorized' }, 401);
    }
  }
}

/** The subscription a Pub/Sub message is about, or null for a test, a one-time product or another app. */
function purchaseTokenOf(body: unknown, packageName: string): string | null {
  const { data } = object(object(body).message);
  if (typeof data !== 'string') throw invalidRequest();
  let notice: Record<string, unknown>;
  try {
    notice = record(JSON.parse(Buffer.from(data, 'base64').toString('utf8')));
  } catch {
    throw invalidRequest();
  }
  if (notice.packageName !== packageName) return null;
  const about = notice.subscriptionNotification ?? notice.voidedPurchaseNotification;
  if (about == null) return null;
  const { purchaseToken, productType } = object(about);
  // Voided purchases also cover one-time products (type 2), which are not subscriptions.
  return typeof purchaseToken === 'string' && purchaseToken && productType !== 2 ? purchaseToken : null;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalidRequest();
  return value as Record<string, unknown>;
}

function invalidRequest(): HttpException {
  return new HttpException({ error: 'invalid_request' }, 400);
}
