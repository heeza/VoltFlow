import { Inject, Injectable } from '@nestjs/common';
import { FleetTelemetryClient } from '../fleet/fleet-api.client';
import { buildFleetTelemetryConfig, fleetTelemetryConfigView } from '../fleet/fleet-telemetry-config';
import { TESLA_CONFIG, VEHICLE_CREDENTIAL_LOOKUP, VEHICLE_FLAG_STORE, type TeslaConfig } from '../tesla.tokens';
import type { VehicleCredentialLookup, VehicleDispatchCredentials } from './vehicle-credential.lookup';
import type { VehicleFlagStore } from './vehicle-flag.store';
import { buildPublicKeyUrl, buildVirtualKeyDeepLink, VIRTUAL_KEY_APPROVAL_TEXT } from './virtual-key-link';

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

@Injectable()
export class VirtualKeyService {
  clock: () => number = () => Date.now();

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    private readonly fleet: FleetTelemetryClient,
    @Inject(VEHICLE_FLAG_STORE) private readonly flags: VehicleFlagStore,
    @Inject(VEHICLE_CREDENTIAL_LOOKUP) private readonly credentials: VehicleCredentialLookup,
  ) {}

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
    const describe = (locationAllowed: boolean) => ({
      ...link,
      ownerApprovedInTeslaApp,
      preparedRequest: {
        method: 'POST' as const,
        path: '/api/1/vehicles/fleet_telemetry_config' as const,
        via: 'vehicle-command-proxy' as const,
        proxyBaseUrl: this.config.commandProxyUrl,
        config: fleetTelemetryConfigView(buildFleetTelemetryConfig(this.config, locationAllowed)),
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

    base = describe(found.locationAllowed);
    const dispatch = await this.dispatch(vehicleId, found);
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

  /** After the owner agreed, paused or withdrew. A car that cannot be reached now is tried again on the next sweep. */
  async syncTelemetryConfig(vehicleId: string): Promise<void> {
    if (!this.live) return;
    const found = await this.credentials.findForDispatch(vehicleId, this.clock());
    if (found && found !== 'expired') await this.dispatch(vehicleId, found);
  }

  private async dispatch(vehicleId: string, found: VehicleDispatchCredentials) {
    const result = await this.fleet.configure({
      accessToken: found.accessToken,
      vehicleRefs: [found.vehicleRef],
      config: buildFleetTelemetryConfig(this.config, found.locationAllowed),
    });
    if (result.teslaAccepted) await this.flags.markLocationInConfig(vehicleId, found.locationAllowed);
    return result;
  }
}

function assertVehicleId(vehicleId: string): void {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(vehicleId)) {
    throw new Error('invalid_vehicle_id');
  }
}
