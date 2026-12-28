import { Inject, Injectable } from '@nestjs/common';
import type { HttpTransport } from '../http/http-transport';
import { HTTP_TRANSPORT, TESLA_CONFIG, VEHICLE_CREDENTIAL_LOOKUP, type TeslaConfig } from '../tesla.tokens';
import { TeslaUsageService } from '../usage/tesla-usage.service';
import type { VehicleCredentialLookup } from '../virtual-key/vehicle-credential.lookup';
import { mapVehicleControls, type VehicleControls } from './vehicle-controls.mapper';

/** `location_data` is left out: it is not needed, and asking for it shows a location sign in the car. */
const BLOCKS = [
  'charge_state', 'climate_state', 'closures_state', 'vehicle_state', 'vehicle_config', 'charge_schedule_data', 'preconditioning_schedule_data',
].join(';');

export type ControlsRead = { read: true; controls: VehicleControls } | { read: false; reason: string };

/** Asks the car itself how things are set. Tesla bills each question, so it runs only when the owner opens the controls. */
@Injectable()
export class VehicleControlsService {
  clock: () => number = () => Date.now();

  constructor(
    @Inject(TESLA_CONFIG) private readonly config: TeslaConfig,
    @Inject(HTTP_TRANSPORT) private readonly transport: HttpTransport,
    @Inject(VEHICLE_CREDENTIAL_LOOKUP) private readonly credentials: VehicleCredentialLookup,
    private readonly usage: TeslaUsageService,
  ) {}

  /** Never wakes the car: a sleeping one answers 408. */
  async read(vehicleId: string): Promise<ControlsRead> {
    const no = (reason: string): ControlsRead => ({ read: false, reason });
    if (!this.config.fleetApiEnabled) return no('live_tesla_api_disabled');
    const found = await this.credentials.findForDispatch(vehicleId, this.clock());
    if (found === 'expired') return no('tesla_token_expired');
    if (!found) return no('vehicle_ref_not_stored');
    const refusal = await this.usage.reserve(vehicleId, 'requests');
    if (refusal) return no(refusal);
    let response;
    try {
      response = await this.transport.request({
        url: `${this.config.fleetApiBaseUrl}/api/1/vehicles/${encodeURIComponent(found.vehicleRef)}/vehicle_data?endpoints=${encodeURIComponent(BLOCKS)}`,
        method: 'GET',
        headers: { Authorization: `Bearer ${found.accessToken}` },
      });
    } catch {
      return no('tesla_request_failed');
    }
    if (response.status === 408) return no('vehicle_asleep');
    if (response.status < 200 || response.status >= 300) {
      console.error('vehicle_data_rejected', { status: response.status });
      return no('tesla_rejected');
    }
    const controls = mapVehicleControls(response.body);
    return controls ? { read: true, controls } : no('tesla_rejected');
  }
}
