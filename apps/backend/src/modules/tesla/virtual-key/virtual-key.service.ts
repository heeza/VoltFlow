import { Inject, Injectable, Optional } from '@nestjs/common';
import { decryptToken, encryptToken } from '../crypto/token-cipher';
import { FleetTelemetryClient } from '../fleet/fleet-api.client';
import { buildFleetTelemetryConfig, fleetTelemetryConfigView, type TelemetryMode } from '../fleet/fleet-telemetry-config';
import { TeslaOAuthService } from '../oauth/tesla-oauth.service';
import {
  TELEMETRY_DISCONNECT_STORE,
  TESLA_CONFIG,
  VEHICLE_CREDENTIAL_LOOKUP,
  VEHICLE_FLAG_STORE,
  type TeslaConfig,
} from '../tesla.tokens';
import { TeslaUsageService } from '../usage/tesla-usage.service';
import { MemoryTelemetryDisconnectStore, type PendingDisconnectTokens, type TelemetryDisconnectStore } from './telemetry-disconnect.store';
import type { VehicleCredentialLookup, VehicleDispatchCredentials } from './vehicle-credential.lookup';
import type { VehicleFlagStore } from './vehicle-flag.store';
import { buildPublicKeyUrl, buildVirtualKeyDeepLink, VIRTUAL_KEY_APPROVAL_TEXT } from './virtual-key-link';

const INITIAL_DISCONNECT_RETRY_MS = 15 * 60_000;
const HOUR_MS = 3_600_000;
const MAX_DISCONNECT_BACKOFF_HOURS = 6;
const DISCONNECT_BATCH_LIMIT = 50;

export interface VirtualKeyLink {
  vehicleId: string;
  domain: string;
  deepLink: string;
  publicKeyUrl: string;
  commandsIssued: false;
  approvalRequired: true;
  instructions: string;
}

export interface TelemetryEnableResult extends VirtualKeyLink {
  ownerApprovedInTeslaApp: boolean;
  virtualKeyPairedLocally: boolean;
  telemetryEnabledLocally: boolean;
  telemetryDispatched: boolean;
  teslaAccepted: boolean;
  reason: string;
  preparedRequest: {
    method: 'POST';
    path: '/api/1/vehicles/fleet_telemetry_config';
    via: 'vehicle-command-proxy';
    proxyBaseUrl: string;
    config: ReturnType<typeof fleetTelemetryConfigView>;
  };
}

export interface PendingDisconnectSweepResult {
  removed: number;
  rescheduled: number;
  dropped: number;
}

@Injectable()
export class VirtualKeyService {
  clock: () => number = () => Date.now();
  private readonly disconnects: TelemetryDisconnectStore;

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    private readonly fleet: FleetTelemetryClient,
    @Inject(VEHICLE_FLAG_STORE) private readonly flags: VehicleFlagStore,
    @Inject(VEHICLE_CREDENTIAL_LOOKUP) private readonly credentials: VehicleCredentialLookup,
    private readonly usage: TeslaUsageService,
    @Optional() @Inject(TELEMETRY_DISCONNECT_STORE) disconnects?: TelemetryDisconnectStore,
    @Optional() private readonly oauth?: TeslaOAuthService,
  ) {
    this.disconnects = disconnects ?? new MemoryTelemetryDisconnectStore();
  }

  pairingLink(vehicleId: string): VirtualKeyLink {
    assertVehicleId(vehicleId);
    return {
      vehicleId,
      domain: this.config.domain,
      deepLink: buildVirtualKeyDeepLink(this.config.domain),
      publicKeyUrl: buildPublicKeyUrl(this.config.domain),
      commandsIssued: false,
      approvalRequired: true,
      instructions: VIRTUAL_KEY_APPROVAL_TEXT,
    };
  }

  /**
   * Record the owner's in-app approval locally and, only when live Fleet API
   * calls are enabled and a stored vehicle ref exists, POST fleet_telemetry_config.
   * The HTTP response never includes the vehicle ref or access token.
   */
  async enableTelemetry(vehicleId: string, ownerApprovedInTeslaApp: boolean): Promise<TelemetryEnableResult> {
    const link = this.pairingLink(vehicleId);
    const describe = (locationAllowed: boolean, destinationWanted = false) => ({
      ...link,
      ownerApprovedInTeslaApp,
      preparedRequest: {
        method: 'POST' as const,
        path: '/api/1/vehicles/fleet_telemetry_config' as const,
        via: 'vehicle-command-proxy' as const,
        proxyBaseUrl: this.config.commandProxyUrl,
        config: fleetTelemetryConfigView(buildFleetTelemetryConfig(this.config, locationAllowed, 'FULL', destinationWanted)),
      },
    });
    let base = describe(false);

    if (!ownerApprovedInTeslaApp) {
      return {
        ...base,
        virtualKeyPairedLocally: false,
        telemetryEnabledLocally: false,
        telemetryDispatched: false,
        teslaAccepted: false,
        reason: 'owner_approval_required',
      };
    }

    if (!this.config.fleetApiEnabled) {
      await this.markApproved(vehicleId);
      return {
        ...base,
        virtualKeyPairedLocally: true,
        telemetryEnabledLocally: true,
        telemetryDispatched: false,
        teslaAccepted: false,
        reason: 'live_tesla_api_disabled',
      };
    }

    const found = await this.credentials.findForDispatch(vehicleId, this.clock());
    if (found === 'expired') {
      return {
        ...base,
        virtualKeyPairedLocally: false,
        telemetryEnabledLocally: false,
        telemetryDispatched: false,
        teslaAccepted: false,
        reason: 'access_token_expired',
      };
    }
    if (!found) {
      return {
        ...base,
        virtualKeyPairedLocally: false,
        telemetryEnabledLocally: false,
        telemetryDispatched: false,
        teslaAccepted: false,
        reason: 'vehicle_ref_not_stored',
      };
    }

    base = describe(found.locationAllowed, found.destinationWanted);
    const mode = await this.usage.modeFor(vehicleId);
    const refused = mode === 'OFF' ? 'plan_required'
      : await this.usage.reserveRequestFor(vehicleId, { limited: true }) ? null : 'request_limit_reached';
    if (refused) {
      return {
        ...base,
        virtualKeyPairedLocally: false,
        telemetryEnabledLocally: false,
        telemetryDispatched: false,
        teslaAccepted: false,
        reason: refused,
      };
    }
    const dispatch = await this.dispatch(vehicleId, found, mode);
    // Only Tesla knows whether the key is on the car. Marked too early, the app would hide the way to try again.
    if (dispatch.teslaAccepted) await this.markApproved(vehicleId);
    return {
      ...base,
      virtualKeyPairedLocally: dispatch.teslaAccepted,
      telemetryEnabledLocally: dispatch.teslaAccepted,
      telemetryDispatched: dispatch.dispatched,
      teslaAccepted: dispatch.teslaAccepted,
      reason: dispatch.reason ?? (dispatch.teslaAccepted ? 'tesla_accepted_config' : 'fleet_telemetry_config_rejected'),
    };
  }

  private async markApproved(vehicleId: string): Promise<void> {
    await this.flags.markVirtualKeyPaired(vehicleId);
    await this.flags.markTelemetryEnabled(vehicleId);
  }

  get live(): boolean {
    return this.config.fleetApiEnabled;
  }

  /** Brings every car's config in line with its owner's consent, plan and usage, and retries queued disconnects. */
  async syncOutdated(): Promise<void> {
    if (!this.live) return;
    await this.retryPendingDisconnects();
    for (const id of await this.usage.outdatedConfigs()) await this.syncTelemetryConfig(id);
  }

  /** The same for one owner at once, such as after a payment. */
  async syncOwner(userId: string): Promise<void> {
    if (!this.live) return;
    for (const id of await this.usage.outdatedConfigs(userId)) await this.syncTelemetryConfig(id);
  }

  /** Before an account is deleted. Enqueues any car Tesla could not stop right now so a later sweep finishes it. */
  async disconnectOwner(userId: string): Promise<void> {
    if (!this.live) return;
    await Promise.all((await this.usage.streamingCars(userId)).map(async (vehicleId) => {
      const found = await this.credentials.findForDispatch(vehicleId, this.clock());
      let stopped = false;
      let reason = found === 'expired' ? 'access_token_expired' : 'vehicle_ref_not_stored';
      if (found && found !== 'expired') {
        const result = await this.dispatch(vehicleId, found, 'OFF');
        stopped = result.teslaAccepted;
        reason = result.reason ?? 'fleet_telemetry_config_rejected';
      }
      if (!stopped) {
        const nextAt = new Date(this.clock() + INITIAL_DISCONNECT_RETRY_MS);
        const queued = await this.disconnects.enqueueForVehicle(vehicleId, reason, nextAt).catch(() => false);
        if (queued) console.error('telemetry_disconnect_queued', { vehicleId, reason });
        else console.error('telemetry_left_running', { vehicleId, reason });
      }
    }));
  }

  /** Retries telemetry removals queued during earlier account deletions and drops expired or re-registered entries. */
  async retryPendingDisconnects(): Promise<PendingDisconnectSweepResult> {
    const stats: PendingDisconnectSweepResult = { removed: 0, rescheduled: 0, dropped: 0 };
    if (!this.live) return stats;
    const nowMs = this.clock();
    const now = new Date(nowMs);
    const purged = await this.disconnects.purgeObsolete(now);
    if (purged.expired > 0) console.error('telemetry_left_running', { expiredDisconnects: purged.expired });
    stats.dropped += purged.expired + purged.reregistered;

    const key = this.config.tokenEncryptionKey;
    if (!key) return stats;

    for (const item of await this.disconnects.findDue(now, DISCONNECT_BATCH_LIMIT)) {
      let accessToken: string;
      let refreshToken: string;
      try {
        accessToken = decryptToken(item.accessTokenEnc, key);
        refreshToken = decryptToken(item.refreshTokenEnc, key);
      } catch {
        await this.disconnects.remove(item.id);
        console.error('telemetry_left_running', { reason: 'token_decrypt_failed' });
        stats.dropped += 1;
        continue;
      }

      let updatedTokens: PendingDisconnectTokens | undefined;
      let refreshed = false;
      const tryRefresh = async (): Promise<'ok' | 'revoked' | 'failed'> => {
        if (refreshed || !this.oauth) return 'failed';
        refreshed = true;
        const next = await this.oauth.refreshRawToken(refreshToken);
        if (next === 'revoked' || next === 'failed') return next;
        accessToken = next.accessToken;
        refreshToken = next.refreshToken;
        updatedTokens = {
          accessTokenEnc: encryptToken(next.accessToken, key),
          refreshTokenEnc: encryptToken(next.refreshToken, key),
          tokenExpiresAt: next.tokenExpiresAt,
        };
        return 'ok';
      };

      if (item.tokenExpiresAt.getTime() <= nowMs) {
        const refreshStatus = await tryRefresh();
        if (refreshStatus === 'revoked') {
          await this.disconnects.remove(item.id);
          stats.dropped += 1;
          continue;
        }
        if (refreshStatus === 'failed') {
          await this.disconnects.reschedule(item.id, nextDisconnectAttempt(nowMs, item.attempts), 'token_refresh_failed');
          stats.rescheduled += 1;
          continue;
        }
      }

      let result = await this.fleet.remove({ accessToken, vehicleRef: item.vin });
      if (!result.teslaAccepted && (result.status === 401 || result.status === 403)) {
        const refreshStatus = await tryRefresh();
        if (refreshStatus === 'ok') {
          result = await this.fleet.remove({ accessToken, vehicleRef: item.vin });
        } else if (refreshStatus === 'revoked') {
          await this.disconnects.remove(item.id);
          stats.dropped += 1;
          continue;
        }
      }

      if (result.teslaAccepted) {
        await this.disconnects.remove(item.id);
        stats.removed += 1;
      } else if (result.status === 401 || result.status === 403) {
        await this.disconnects.remove(item.id);
        console.error('telemetry_left_running', { reason: 'token_revoked' });
        stats.dropped += 1;
      } else {
        await this.disconnects.reschedule(
          item.id,
          nextDisconnectAttempt(nowMs, item.attempts),
          result.reason ?? 'fleet_telemetry_config_rejected',
          updatedTokens,
        );
        stats.rescheduled += 1;
      }
    }
    return stats;
  }

  /** A car that cannot be reached now is tried again on a later sweep. */
  async syncTelemetryConfig(vehicleId: string): Promise<void> {
    const found = await this.credentials.findForDispatch(vehicleId, this.clock());
    if (!found || found === 'expired') return;
    const mode = await this.usage.modeFor(vehicleId);
    await this.usage.reserveRequestFor(vehicleId, { limited: false });
    await this.dispatch(vehicleId, found, mode);
  }

  private async dispatch(vehicleId: string, found: VehicleDispatchCredentials, mode: TelemetryMode) {
    const { accessToken, vehicleRef, locationAllowed, destinationWanted } = found;
    const result = mode === 'OFF'
      ? await this.fleet.remove({ accessToken, vehicleRef })
      : await this.fleet.configure({
        accessToken, vehicleRefs: [vehicleRef],
        config: buildFleetTelemetryConfig(this.config, locationAllowed, mode, destinationWanted),
      });
    if (!result.teslaAccepted) {
      await this.flags.markConfigFailed(vehicleId);
      return result;
    }
    await this.flags.markConfigAccepted(vehicleId, mode, mode !== 'OFF' && locationAllowed, mode !== 'OFF' && locationAllowed && destinationWanted);
    if (mode !== 'OFF') await this.usage.startTrial(vehicleId);
    return result;
  }
}

function nextDisconnectAttempt(nowMs: number, attempts: number): Date {
  const hours = Math.min(MAX_DISCONNECT_BACKOFF_HOURS, 2 ** Math.max(0, attempts));
  return new Date(nowMs + hours * HOUR_MS);
}

function assertVehicleId(vehicleId: string): void {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(vehicleId)) {
    throw new Error('invalid_vehicle_id');
  }
}
