import { randomBytes } from 'crypto';
import { describe, expect, it } from 'vitest';
import { TeslaCommandService } from '../src/modules/tesla/commands/tesla-command.service';
import { FleetTelemetryClient } from '../src/modules/tesla/fleet/fleet-api.client';
import { buildFleetTelemetryConfig, LIGHT_TELEMETRY_FIELDS, VOLTFLOW_TELEMETRY_FIELDS } from '../src/modules/tesla/fleet/fleet-telemetry-config';
import type { HttpRequest } from '../src/modules/tesla/http/http-transport';
import { parseFleetTelemetryPayload } from '../src/modules/tesla/telemetry/telemetry-record.mapper';
import { loadTeslaConfig } from '../src/modules/tesla/tesla.config';
import type { TeslaUsageService, UsageRefusal } from '../src/modules/tesla/usage/tesla-usage.service';
import { unmetered } from './tesla-usage.fixture';

const VIN = '5YJ3E1EA7KF000001';
const config = loadTeslaConfig({ NODE_ENV: 'test', TESLA_FLEET_API_ENABLED: 'true', TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('hex') });

function commands(usage: TeslaUsageService = unmetered, status = 200) {
  const calls: HttpRequest[] = [];
  const service = new TeslaCommandService(
    config,
    { request: async (input) => (calls.push(input), { status, body: '{"response":{"state":"online"}}' }) },
    { findForDispatch: async () => ({ vehicleRef: VIN, accessToken: 'tok', expiresAt: new Date(), locationAllowed: false }) },
    usage,
  );
  let now = 0;
  service.clock = () => now;
  return { service, calls, wait: (ms: number) => { now += ms; } };
}

describe('Tesla usage', () => {
  it('buys one wake-up while the car is still waking and another only later', async () => {
    const { service, calls, wait } = commands();
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(await service.wakeUp('car')).toMatchObject({ accepted: true });
      wait(15_000);
    }
    expect(calls).toHaveLength(1);
    await service.wakeUp('other-car');
    expect(calls).toHaveLength(2);
    wait(15_000);
    await service.wakeUp('car');
    expect(calls).toHaveLength(3);
  });

  it('tries again at once when Tesla did not accept the wake-up', async () => {
    const { service, calls } = commands(unmetered, 503);
    await service.wakeUp('car');
    await service.wakeUp('car');
    expect(calls).toHaveLength(2);
  });

  it('sends nothing to Tesla when the plan or a limit refuses', async () => {
    const refusing = { reserve: async (): Promise<UsageRefusal> => 'plan_required' } as unknown as TeslaUsageService;
    const { service, calls } = commands(refusing);
    expect(await service.send('car', 'lock')).toMatchObject({ dispatched: false, accepted: false, reason: 'plan_required' });
    expect(await service.wakeUp('car')).toEqual({ dispatched: false, accepted: false, reason: 'plan_required' });
    expect(calls).toHaveLength(0);
  });

  it('asks for less in the light config but keeps what drives, charges and alerts need', () => {
    const light = buildFleetTelemetryConfig(config, true, 'LIGHT').fields;
    for (const field of ['Gear', 'Odometer', 'BatteryLevel', 'DetailedChargeState', 'ACChargingEnergyIn', 'DCChargingEnergyIn', 'Location', 'ServiceMode', 'SentryMode']) {
      expect(light).toHaveProperty(field);
    }
    expect(light).not.toHaveProperty('VehicleSpeed');
    for (const [field, { interval_seconds }] of Object.entries(LIGHT_TELEMETRY_FIELDS)) {
      expect(interval_seconds).toBeGreaterThanOrEqual(VOLTFLOW_TELEMETRY_FIELDS[field].interval_seconds);
    }
    expect(buildFleetTelemetryConfig(config, false, 'LIGHT').fields).not.toHaveProperty('Location');
  });

  it('removes a config at Tesla, and takes a missing one as removed', async () => {
    const calls: HttpRequest[] = [];
    const remove = (status: number) => new FleetTelemetryClient(config, { request: async (input) => (calls.push(input), { status, body: '' }) })
      .remove({ accessToken: 'tok', vehicleRef: VIN });
    expect(await remove(200)).toMatchObject({ teslaAccepted: true });
    expect(await remove(404)).toMatchObject({ teslaAccepted: true });
    expect(await remove(403)).toMatchObject({ teslaAccepted: false });
    expect(calls[0]).toMatchObject({ method: 'DELETE', url: `${config.fleetApiBaseUrl}/api/1/vehicles/${VIN}/fleet_telemetry_config` });
  });

  it('counts every field of a record', () => {
    const payload = JSON.stringify({
      vin: VIN, createdAt: '2026-12-25T00:00:00Z',
      data: [{ key: 'Gear', value: { shiftStateValue: 'ShiftStateP' } }, { key: 'Soc', value: { invalid: true } }],
    });
    expect(parseFleetTelemetryPayload(payload, { distanceUnit: 'km' })).toMatchObject({ ok: true, signals: 2 });
  });
});
