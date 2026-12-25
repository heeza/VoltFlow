import { Body, Controller, Get, Header, HttpCode, HttpException, Inject, Post } from '@nestjs/common';
import { errorCode } from '../common/log-error';
import { CurrentUserId } from '../auth/current-user.decorator';
import { TeslaUsageService } from '../tesla/usage/tesla-usage.service';
import { VirtualKeyService } from '../tesla/virtual-key/virtual-key.service';
import { EntitlementService } from './entitlement.service';
import { invalidPurchase, PurchaseVerificationService, type VerifiedPurchase } from './purchase-verification.service';
import { SUBSCRIPTIONS_STORE, type SubscriptionsStore } from './subscriptions.store';

const APPLE_JWS = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+){2}$/;
const PLAY_TOKEN = /^[A-Za-z0-9._~-]+$/;
const PLAY_PRODUCT = /^[a-z0-9][a-z0-9._-]*$/;

@Controller('me/subscription')
export class SubscriptionsController {
  constructor(
    @Inject(SUBSCRIPTIONS_STORE) private readonly store: SubscriptionsStore,
    private readonly verification: PurchaseVerificationService,
    private readonly entitlements: EntitlementService,
    private readonly usage: TeslaUsageService,
    private readonly virtualKeys: VirtualKeyService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async subscription(@CurrentUserId() userId: string) {
    // The app sells only through a store whose purchases this server can verify.
    return {
      ...await this.entitlements.subscriptionFor(userId),
      stores: this.verification.enabledStores(),
      ...await this.usage.usageOf(userId),
    };
  }

  @Post('apple')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async apple(@CurrentUserId() userId: string, @Body() body: unknown) {
    this.verification.assertEnabled('apple');
    const { signedTransactionInfo } = purchaseBody(body, ['signedTransactionInfo']);
    const transaction = field(signedTransactionInfo, 32_768, APPLE_JWS);
    return this.save(userId, this.verification.apple(userId, transaction));
  }

  @Post('google')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async google(@CurrentUserId() userId: string, @Body() body: unknown) {
    this.verification.assertEnabled('google');
    const { purchaseToken, productId } = purchaseBody(body, ['purchaseToken', 'productId']);
    const token = field(purchaseToken, 4096, PLAY_TOKEN);
    const product = field(productId, 128, PLAY_PRODUCT);
    return this.save(userId, await this.verification.google(
      userId, token, product, async (purchaseId) => await this.store.ownerOf('google', purchaseId) === userId,
    ));
  }

  private async save(userId: string, purchase: VerifiedPurchase) {
    if (!await this.store.save(userId, purchase)) throw invalidPurchase();
    // A car that was cut off when the trial ended streams again right after the payment. The hourly sweep repeats a failure.
    void this.virtualKeys.syncOwner(userId).catch((error) => console.error('telemetry_resume_failed', { error: errorCode(error) }));
    return this.entitlements.subscriptionFor(userId);
  }
}

function purchaseBody(body: unknown, keys: string[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !keys.includes(key))) {
    throw new HttpException({ error: 'invalid_request' }, 400);
  }
  return body as Record<string, unknown>;
}

function field(value: unknown, max: number, pattern: RegExp): string {
  if (typeof value !== 'string' || value.length > max || !pattern.test(value)) {
    throw new HttpException({ error: 'invalid_request' }, 400);
  }
  return value;
}
