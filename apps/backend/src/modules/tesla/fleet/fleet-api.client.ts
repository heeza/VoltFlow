import { Inject, Injectable } from '@nestjs/common';
import type { HttpTransport } from '../http/http-transport';
import { HTTP_TRANSPORT, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';
import { buildFleetTelemetryConfig, type FleetTelemetryConfig } from './fleet-telemetry-config';

export const FLEET_TELEMETRY_CONFIG_PATH = '/api/1/vehicles/fleet_telemetry_config';

export interface FleetTelemetryConfigureInput {
  accessToken: string;
  vehicleRefs: string[];
  config?: FleetTelemetryConfig;
}

export interface FleetTelemetryConfigureResult {
  dispatched: boolean;
  teslaAccepted: boolean;
  status?: number;
  reason?: string;
}

@Injectable()
export class FleetTelemetryClient {
  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransport,
  ) {}

  endpointUrl(): string {
    return `${this.config.commandProxyUrl}${FLEET_TELEMETRY_CONFIG_PATH}`;
  }

  buildRequest(input: FleetTelemetryConfigureInput): {
    url: string;
    method: 'POST';
    headers: Record<string, string>;
    body: string;
  } {
    const config = input.config ?? buildFleetTelemetryConfig(this.config);
    return {
      url: this.endpointUrl(),
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        vins: input.vehicleRefs,
        config,
      }),
    };
  }

  /**
   * POST the signed fleet_telemetry_config through the vehicle-command proxy.
   * Live calls stay off unless TESLA_FLEET_API_ENABLED=true. This client never
   * calls wake_up or signed_command.
   */
  async configure(input: FleetTelemetryConfigureInput): Promise<FleetTelemetryConfigureResult> {
    if (!this.config.fleetApiEnabled) {
      return { dispatched: false, teslaAccepted: false, reason: 'live_tesla_api_disabled' };
    }
    if (input.vehicleRefs.length === 0) {
      return { dispatched: false, teslaAccepted: false, reason: 'vehicle_ref_not_stored' };
    }
    const request = this.buildRequest(input);
    let response;
    try {
      response = await this.transport.request(request);
    } catch {
      return { dispatched: true, teslaAccepted: false, reason: 'fleet_telemetry_config_failed' };
    }
    const accepted = response.status >= 200 && response.status < 300;
    return {
      dispatched: true,
      teslaAccepted: accepted,
      status: response.status,
      reason: accepted ? undefined : 'fleet_telemetry_config_rejected',
    };
  }
}
