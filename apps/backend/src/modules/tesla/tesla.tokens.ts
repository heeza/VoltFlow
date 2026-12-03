import type { TeslaConfig } from './tesla.config';

export const TESLA_CONFIG = Symbol('TESLA_CONFIG');
export const HTTP_TRANSPORT = Symbol('HTTP_TRANSPORT');
export const OAUTH_KV = Symbol('OAUTH_KV');
export const TESLA_ACCOUNT_REPOSITORY = Symbol('TESLA_ACCOUNT_REPOSITORY');
export const VEHICLE_CREDENTIAL_LOOKUP = Symbol('VEHICLE_CREDENTIAL_LOOKUP');
export const VEHICLE_FLAG_STORE = Symbol('VEHICLE_FLAG_STORE');
export const TELEMETRY_REPOSITORY = Symbol('TELEMETRY_REPOSITORY');
export const VEHICLE_STATE_CACHE = Symbol('VEHICLE_STATE_CACHE');
export const POSTGRES_POOL = Symbol('POSTGRES_POOL');

export type { TeslaConfig };
