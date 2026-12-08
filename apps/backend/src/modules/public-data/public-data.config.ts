import { STATION_API_URL_DEFAULT } from './data-go-kr.client';

export interface PublicDataConfig {
  /** `STATION_SYNC_WORKER_ENABLED`, off unless the lowercase string true. */
  stationSyncWorkerEnabled: boolean;
  /** `STATION_SYNC_API_URL`, the 환경부 전기자동차 충전소 정보 endpoint. */
  stationSyncApiUrl: string;/** `DATA_GO_KR_SERVICE_KEY`. It travels in the query string, so it is never logged. */
  dataGoKrServiceKey: string | null;
  /** `FUEL_PRICE_WORKER_ENABLED`, off unless the lowercase string true. */
  fuelPriceWorkerEnabled: boolean;
  /** `OPINET_API_KEY`. It travels in the query string, so it is never logged. */
  opnetApiKey: string | null;
}

export class PublicDataConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PublicDataConfigError';
  }
}

export function loadPublicDataConfig(env: NodeJS.ProcessEnv): PublicDataConfig {
  return {
    stationSyncWorkerEnabled: env.STATION_SYNC_WORKER_ENABLED?.trim().toLowerCase() === 'true',
    stationSyncApiUrl: httpUrl(env.STATION_SYNC_API_URL, 'STATION_SYNC_API_URL'),
    dataGoKrServiceKey: emptyToNull(env.DATA_GO_KR_SERVICE_KEY),
    fuelPriceWorkerEnabled: env.FUEL_PRICE_WORKER_ENABLED?.trim().toLowerCase() === 'true',
    opnetApiKey: emptyToNull(env.OPINET_API_KEY),
  };
}

function emptyToNull(raw: string | undefined): string | null {
  const value = raw?.trim() ?? '';
  return value ? value : null;
}

function httpUrl(raw: string | undefined, name: string): string {
  const value = raw?.trim() || STATION_API_URL_DEFAULT;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new PublicDataConfigError(`${name} must be an absolute http(s) URL`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new PublicDataConfigError(`${name} must be an absolute http(s) URL`);
  }
  return value.replace(/\/+$/, '');
}
