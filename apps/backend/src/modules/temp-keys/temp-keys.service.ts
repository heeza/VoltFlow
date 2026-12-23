import { createHash, randomBytes } from 'crypto';
import { planLimitError } from '../subscriptions/plan-limit.error';
import { ENTITLEMENTS } from '../subscriptions/entitlements';
import { EntitlementService } from '../subscriptions/entitlement.service';
import { HttpException } from '@nestjs/common';
import { TeslaCommandService } from '../tesla/commands/tesla-command.service';
import { TempKeyRateLimiter } from './temp-key-rate-limiter';
import { WAKING_TEMP_KEY_SCOPES, type ActiveTempKey, type CreateTempKey, type TempKeyScope, type TempKeyStore } from './temp-keys.repository';

const KNOWN_TESLA_FAILURES = new Set([
  'live_tesla_api_disabled', 'vehicle_ref_not_stored', 'tesla_token_expired',
  'vehicle_asleep', 'tesla_request_failed', 'tesla_rejected',
]);
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;

export function parseTempKeyToken(token: string): string | null {
  return token.length === 43 && TOKEN_FORMAT.test(token) ? hashToken(token) : null;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function notFound(): HttpException {
  return new HttpException({ error: 'temp_key_not_found' }, 404);
}

export class TempKeysService {
  constructor(
    private readonly store: TempKeyStore | null,
    private readonly tesla: TeslaCommandService,
    private readonly limiter: TempKeyRateLimiter,
    private readonly publicBaseUrl: string,
    private readonly entitlements: EntitlementService,
  ) {}

  async create(userId: string, vehicleId: string, input: CreateTempKey) {
    const repository = this.repository;
    const limit = ENTITLEMENTS[await this.entitlements.planFor(userId)].temporaryKeysPerMonth;
    const token = randomBytes(32).toString('base64url');
    const created = await repository.create(userId, vehicleId, hashToken(token), input, limit);
    if (created === 'plan_limit') throw planLimitError('temporaryKeysPerMonth', limit);
    if (!created) throw new HttpException({ error: 'vehicle_not_found' }, 404);
    if (created === 'limit') throw new HttpException({ error: 'temp_key_limit_reached' }, 409);
    return { ...created, token, shareUrl: `${this.publicBaseUrl}/k/${token}` };
  }

  async list(userId: string, vehicleId: string) {
    return this.repository.list(userId, vehicleId);
  }

  async revoke(userId: string, vehicleId: string, keyId: string): Promise<void> {
    if (!await this.repository.revoke(userId, vehicleId, keyId)) throw notFound();
  }

  async usage(userId: string, vehicleId: string, keyId: string) {
    const logs = await this.repository.usage(userId, vehicleId, keyId);
    if (!logs) throw notFound();
    return logs;
  }

  async describe(tokenHash: string | null, ip: string) {
    if (!await this.limiter.allow('ip', ip)) throw new HttpException({ error: 'rate_limited' }, 429);
    const { label, vehicle_display_name, scopes, expires_at } = await this.requireActive(tokenHash);
    return { label, vehicle_display_name, scopes, expires_at };
  }

  async command(tokenHash: string | null, command: TempKeyScope | null, ip: string) {
    if (!await this.limiter.allow('ip', ip)) throw new HttpException({ error: 'rate_limited' }, 429);
    if (!tokenHash) throw notFound();
    const key = await this.requireActive(tokenHash);
    const time = new Date().toISOString();
    if (!await this.limiter.allow('token', tokenHash)) {
      return this.deny(key, time, command, 'rate_limited', 429);
    }
    if (!command) return this.deny(key, time, command, 'invalid_temp_key_command', 400);
    if (!key.scopes.includes(command)) return this.deny(key, time, command, 'scope_not_allowed', 403);

    // The limiter can await Redis. Recheck the key before starting work with Tesla.
    if (!await this.repository.findActive(tokenHash)) return this.deny(key, time, command, 'temp_key_not_found', 404);
    const result = await this.dispatch(key.vehicle_id, tokenHash, command);
    if (!result) return this.deny(key, time, command, 'temp_key_not_found', 404);
    await this.repository.appendUsage(key.id, { time, command, ...result });
    return { command, ...result };
  }

  private async requireActive(tokenHash: string | null): Promise<ActiveTempKey> {
    const key = tokenHash && await this.repository.findActive(tokenHash);
    if (!key) throw notFound();
    return key;
  }

  private async deny(key: ActiveTempKey, time: string, command: TempKeyScope | null, reason: string, status: number): Promise<never> {
    await this.repository.appendUsage(key.id, { time, command, accepted: false, reason });
    throw new HttpException({ error: reason }, status);
  }

  private async dispatch(vehicleId: string, tokenHash: string, command: TempKeyScope) {
    const result = await this.send(vehicleId, command);
    if (result.reason !== 'vehicle_asleep' || !WAKING_TEMP_KEY_SCOPES.has(command)) return result;
    if (!await this.repository.findActive(tokenHash)) return null;

    const wake = await this.tesla.wakeUp(vehicleId).catch(() => ({ accepted: false }));
    if (!wake.accepted) return { accepted: false, reason: 'vehicle_wake_failed' };
    if (!await this.repository.findActive(tokenHash)) return null;

    // shortcut: one immediate retry after wake, add bounded readiness handling if Tesla reports late wake-ups.
    return this.send(vehicleId, command);
  }

  private async send(vehicleId: string, command: TempKeyScope) {
    try {
      const result = await this.tesla.send(vehicleId, command);
      // Upstream reason strings can contain vehicle details.
      const reason = result.reason && KNOWN_TESLA_FAILURES.has(result.reason) ? result.reason : 'tesla_rejected';
      return { accepted: result.accepted, reason: result.accepted ? null : reason };
    } catch {
      return { accepted: false, reason: 'tesla_request_failed' };
    }
  }

  private get repository(): TempKeyStore {
    if (!this.store) throw new HttpException({ error: 'temp_key_store_unavailable' }, 503);
    return this.store;
  }
}
