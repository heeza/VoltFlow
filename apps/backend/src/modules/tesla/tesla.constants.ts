/** User OAuth scopes from docs/02. Do not add scopes here without a design change. */
export const TESLA_USER_SCOPES = [
  'openid',
  'offline_access',
  'vehicle_device_data',
  'vehicle_location',
  'vehicle_cmds',
  'vehicle_charging_cmds',
] as const;

export const TESLA_USER_SCOPE_STRING = TESLA_USER_SCOPES.join(' ');

/** Partner client-credentials scope used only by the registration runbook. */
export const TESLA_PARTNER_SCOPE_STRING =
  'openid vehicle_device_data vehicle_cmds vehicle_charging_cmds';

export const TESLA_AUTHORIZE_URL_DEFAULT = 'https://auth.tesla.com/oauth2/v3/authorize';
export const TESLA_TOKEN_URL_DEFAULT = 'https://fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/token';
/** Third-party (user) OIDC discovery: fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/thirdparty/.well-known/openid-configuration */
export const TESLA_ID_TOKEN_ISSUER_DEFAULT = 'https://auth.tesla.com/oauth2/v3/nts';
export const TESLA_JWKS_URL_DEFAULT = 'https://auth.tesla.com/oauth2/v3/discovery/thirdparty/keys';
export const TESLA_FLEET_API_BASE_DEFAULT = 'https://fleet-api.prd.na.vn.cloud.tesla.com';
export const TESLA_DOMAIN_DEFAULT = 'voltflow.co.kr';
export const TESLA_TELEMETRY_HOST_DEFAULT = 'telemetry.voltflow.co.kr';
export const TESLA_COMMAND_PROXY_URL_DEFAULT = 'https://localhost:4444';
export const TESLA_STREAM_KEY_DEFAULT = 'stream:telemetry:raw';
export const TESLA_CONSUMER_GROUP_DEFAULT = 'voltflow-telemetry';
export const OAUTH_STATE_TTL_SECONDS = 600;
export const PARK_END_HOLD_MS = 120_000;
export const MILES_TO_KM = 1.609344;

export const TESLA_PUBLIC_KEY_PATH = '/.well-known/appspecific/com.tesla.3p.public-key.pem';

export const TESLA_DOCUMENTED_ENV_KEYS = [
  'PORT',
  'NODE_ENV',
  'DATABASE_URL',
  'REDIS_URL',
  'TESLA_CLIENT_ID',
  'TESLA_CLIENT_SECRET',
  'TESLA_REDIRECT_URI',
  'TESLA_COMMAND_PROXY_URL',
  'TESLA_DOMAIN',
  'TESLA_PUBLIC_KEY_PATH',
  'TESLA_PUBLIC_KEY_PEM',
  'TESLA_AUTHORIZE_URL',
  'TESLA_TOKEN_URL',
  'TESLA_ID_TOKEN_ISSUER',
  'TESLA_JWKS_URL',
  'TESLA_FLEET_API_BASE_URL',
  'TESLA_OAUTH_AUDIENCE',
  'TESLA_DEFAULT_REGION',
  'TESLA_FLEET_API_ENABLED',
  'TESLA_PERSISTENCE',
  'TESLA_OAUTH_STATE_STORE',
  'TESLA_TELEMETRY_HOST',
  'TESLA_TELEMETRY_PORT',
  'TESLA_TELEMETRY_CA_PATH',
  'TESLA_TELEMETRY_CA_PEM',
  'TESLA_PARTNER_REGISTER_CONFIRM',
  'TOKEN_ENCRYPTION_KEY',
  'VOLTFLOW_AUTH_SECRET',
  'VOLTFLOW_AUTH_ISSUER',
  'TELEMETRY_WORKER_ENABLED',
  'TELEMETRY_STREAM_KEY',
  'TELEMETRY_CONSUMER_GROUP',
  'TELEMETRY_CONSUMER_NAME',
  'TELEMETRY_PUBSUB_PATTERN',
  'TELEMETRY_NAMESPACE',
  'TELEMETRY_STREAM_MAXLEN',
  'TELEMETRY_DISTANCE_UNIT',
  'TELEMETRY_REDIS_BLOCK_MS',
] as const;
