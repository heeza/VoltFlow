import { Inject, Injectable } from '@nestjs/common';
import type { HttpTransport } from '../http/http-transport';
import { HTTP_TRANSPORT, TESLA_CONFIG, VEHICLE_CREDENTIAL_LOOKUP, type TeslaConfig } from '../tesla.tokens';
import type { VehicleCredentialLookup, VehicleDispatchCredentials } from '../virtual-key/vehicle-credential.lookup';
import { TeslaUsageService, type UsageRefusal } from '../usage/tesla-usage.service';
import { buildCommandBody, isTeslaCommandName, TESLA_COMMANDS, withoutSecrets, type TeslaCommandName } from './tesla-command.catalog';

export type CommandFailureReason =
  | 'unknown_command'
  | 'live_tesla_api_disabled'
  | 'vehicle_ref_not_stored'
  | 'tesla_token_expired'
  | 'vehicle_asleep'
  | 'tesla_rejected'
  | 'tesla_request_failed'
  | UsageRefusal
  | `invalid_param_${string}`;

export interface TeslaCommandResult {
  command: string;
  /** True when a request actually left for Tesla. */
  dispatched: boolean;
  /** Tesla answered and reported `result: true`. */
  accepted: boolean;
  status?: number;
  reason?: CommandFailureReason | string;
  /** Prepared Tesla call, without credentials, for logs and the dry-run response. */
  request?: { path: string; body: Record<string, unknown> };
}

export interface TeslaWakeResult {
  dispatched: boolean;
  accepted: boolean;
  status?: number;
  reason?: string;
}

const WAKE_LASTS_MS = 90_000;

/**
 * Sends Fleet API vehicle commands through the vehicle-command proxy, which signs
 * them with the registered key. Live calls stay off unless TESLA_FLEET_API_ENABLED=true.
 * This service never wakes the car on its own: callers decide (Sleep Guard, docs/01 §5.2).
 */
@Injectable()
export class TeslaCommandService {
  clock: () => number = () => Date.now();
  // shortcut: per process, move it to Redis when several API instances run.
  private readonly wokenAt = new Map<string, number>();

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransport,
    @Inject(VEHICLE_CREDENTIAL_LOOKUP) private readonly credentials: VehicleCredentialLookup,
    private readonly usage: TeslaUsageService,
  ) {}

  async send(vehicleId: string, command: string, params: Record<string, unknown> = {}): Promise<TeslaCommandResult> {
    if (!isTeslaCommandName(command)) return { command, dispatched: false, accepted: false, reason: 'unknown_command' };
    const built = buildCommandBody(command, params);
    if (!built.ok) return { command, dispatched: false, accepted: false, reason: built.reason };
    const spec = TESLA_COMMANDS[command], endpoint = spec.endpoint;
    const host = 'direct' in spec ? this.config.fleetApiBaseUrl : this.config.commandProxyUrl;

    const creds = await this.resolve(vehicleId);
    const path = `/api/1/vehicles/${creds.ok ? encodeURIComponent(creds.value.vehicleRef) : '{vin}'}/command/${endpoint}`;
    const prepared = { path, body: withoutSecrets(built.body) };
    if (!creds.ok) return { command, dispatched: false, accepted: false, reason: creds.reason, request: prepared };
    const refusal = await this.usage.reserve(vehicleId, 'commands');
    if (refusal) return { command, dispatched: false, accepted: false, reason: refusal, request: prepared };

    return { command, ...(await this.post(`${host}${path}`, creds.value, built.body)), request: prepared };
  }

  /**
   * Explicit wake-up. Callers use it only when a condition already justifies the battery cost.
   * A car takes up to a minute to answer and callers ask again meanwhile; that must not buy another wake-up.
   */
  async wakeUp(vehicleId: string): Promise<TeslaWakeResult> {
    const creds = await this.resolve(vehicleId);
    if (!creds.ok) return { dispatched: false, accepted: false, reason: creds.reason };
    const now = this.clock();
    for (const [id, at] of this.wokenAt) if (now - at >= WAKE_LASTS_MS) this.wokenAt.delete(id);
    if (this.wokenAt.has(vehicleId)) return { dispatched: false, accepted: true };
    const refusal = await this.usage.reserve(vehicleId, 'wakes');
    if (refusal) return { dispatched: false, accepted: false, reason: refusal };
    const url = `${this.config.fleetApiBaseUrl}/api/1/vehicles/${encodeURIComponent(creds.value.vehicleRef)}/wake_up`;
    const result = await this.post(url, creds.value, {});
    if (result.accepted) this.wokenAt.set(vehicleId, now);
    return result;
  }

  private async resolve(
    vehicleId: string,
  ): Promise<{ ok: true; value: VehicleDispatchCredentials } | { ok: false; reason: CommandFailureReason }> {
    if (!this.config.fleetApiEnabled) return { ok: false, reason: 'live_tesla_api_disabled' };
    const found = await this.credentials.findForDispatch(vehicleId, this.clock());
    if (found === 'expired') return { ok: false, reason: 'tesla_token_expired' };
    if (!found) return { ok: false, reason: 'vehicle_ref_not_stored' };
    return { ok: true, value: found };
  }

  private async post(
    url: string,
    creds: VehicleDispatchCredentials,
    body: Record<string, unknown>,
  ): Promise<Omit<TeslaCommandResult, 'command' | 'request'>> {
    let response;
    try {
      response = await this.transport.request({
        url,
        method: 'POST',
        headers: { Authorization: `Bearer ${creds.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      return { dispatched: true, accepted: false, reason: 'tesla_request_failed' };
    }
    // Tesla answers 408 when the vehicle is offline or asleep.
    if (response.status === 408) return { dispatched: true, accepted: false, status: 408, reason: 'vehicle_asleep' };
    if (response.status < 200 || response.status >= 300) {
      return { dispatched: true, accepted: false, status: response.status, reason: 'tesla_rejected' };
    }
    const result = readResult(response.body);
    return result.accepted
      ? { dispatched: true, accepted: true, status: response.status }
      : { dispatched: true, accepted: false, status: response.status, reason: result.reason ?? 'tesla_rejected' };
  }
}

/** `{ "response": { "result": true, "reason": "" } }`; wake_up answers with vehicle data instead. */
function readResult(raw: string): { accepted: boolean; reason?: string } {
  try {
    const parsed = JSON.parse(raw) as { response?: { result?: unknown; reason?: unknown; state?: unknown } };
    const response = parsed.response;
    if (!response || typeof response !== 'object') return { accepted: false };
    if (typeof response.result === 'boolean') {
      return { accepted: response.result, reason: typeof response.reason === 'string' && response.reason ? response.reason : undefined };
    }
    return { accepted: typeof response.state === 'string' };
  } catch {
    return { accepted: false };
  }
}

export type { TeslaCommandName };
