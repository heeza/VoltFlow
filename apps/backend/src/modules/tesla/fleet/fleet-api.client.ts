import { Inject, Injectable } from '@nestjs/common';
import type { HttpTransport } from '../http/http-transport';
import { HTTP_TRANSPORT, TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';
import type { FleetTelemetryConfig } from './fleet-telemetry-config';

export const FLEET_TELEMETRY_CONFIG_PATH = '/api/1/vehicles/fleet_telemetry_config';

export interface FleetTelemetryConfigureInput {
  accessToken: string;
  vehicleRefs: string[];
  config: FleetTelemetryConfig;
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
    return {
      url: this.endpointUrl(),
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        vins: input.vehicleRefs,
        config: input.config,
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
    } catch (error) {
      console.error('fleet_telemetry_config_failed', { error: causeCode(error) });
      return { dispatched: true, teslaAccepted: false, reason: 'fleet_telemetry_config_failed' };
    }
    const { status, body } = response;
    const ok = status >= 200 && status < 300;
    // Tesla answers 200 and lists the car as skipped when, for one, the key is not on it.
    const skipped = ok ? skippedReason(body) : undefined;
    if (ok && !skipped) return { dispatched: true, teslaAccepted: true, status };
    console.error('fleet_telemetry_config_rejected', { status, skipped, detail: ok ? undefined : maskDetail(body, input) });
    return { dispatched: true, teslaAccepted: false, status, reason: skipped ?? 'fleet_telemetry_config_rejected' };
  }
  /** Stops the car's stream. It needs no signature, so it goes to Tesla directly. A missing config is as good as a removed one. */
  async remove(input: { accessToken: string; vehicleRef: string }): Promise<FleetTelemetryConfigureResult> {
    if (!this.config.fleetApiEnabled) return { dispatched: false, teslaAccepted: false, reason: 'live_tesla_api_disabled' };
    try {
      const { status } = await this.transport.request({
        url: `${this.config.fleetApiBaseUrl}/api/1/vehicles/${encodeURIComponent(input.vehicleRef)}/fleet_telemetry_config`,
        method: 'DELETE',
        headers: { Authorization: `Bearer ${input.accessToken}` },
      });
      const accepted = (status >= 200 && status < 300) || status === 404;
      return { dispatched: true, teslaAccepted: accepted, status, reason: accepted ? undefined : 'fleet_telemetry_config_rejected' };
    } catch {
      return { dispatched: true, teslaAccepted: false, reason: 'fleet_telemetry_config_failed' };
    }
  }
}

function skippedReason(body: string): string | undefined {
  try {
    const skipped = JSON.parse(body)?.response?.skipped_vehicles ?? {};
    return Object.keys(skipped).find((reason) => Array.isArray(skipped[reason]) && skipped[reason].length > 0);
  } catch {
    return undefined;
  }
}

/** Tesla's explanation without the car or the token it may repeat. */
function maskDetail(body: string, input: FleetTelemetryConfigureInput): string {
  return [input.accessToken, ...input.vehicleRefs]
    .reduce((text, secret) => text.replaceAll(secret, '***'), body)
    .replace(/\b[A-HJ-NPR-Z0-9]{17}\b/g, '***')
    .slice(0, 300);
}

function causeCode(error: unknown): string {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  return typeof cause === 'string' ? cause : 'unknown';
}
