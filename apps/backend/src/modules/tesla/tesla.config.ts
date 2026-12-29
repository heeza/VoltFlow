import { X509Certificate } from 'crypto';
import { readFileSync } from 'fs';
import { rootCertificates } from 'tls';
import {
  TESLA_AUTHORIZE_URL_DEFAULT,
  TESLA_COMMAND_PROXY_URL_DEFAULT,
  TESLA_CONSUMER_GROUP_DEFAULT,
  TESLA_DOMAIN_DEFAULT,
  TESLA_FLEET_API_BASE_DEFAULT,
  TESLA_ID_TOKEN_ISSUER_DEFAULT,
  TESLA_JWKS_URL_DEFAULT,
  TESLA_STREAM_KEY_DEFAULT,
  TESLA_TELEMETRY_HOST_DEFAULT,
  TESLA_TOKEN_URL_DEFAULT,
} from './tesla.constants';

export type TeslaPersistence = 'memory' | 'postgres';
export type TeslaStateStore = 'memory' | 'redis';
export type TelemetryDistanceUnit = 'miles' | 'km';

export interface TeslaConfig {
  nodeEnv: string;
  databaseUrl: string | null;
  redisUrl: string | null;
  clientId: string | null;
  clientSecret: string | null;
  redirectUri: string | null;
  commandProxyUrl: string;
  domain: string;
  publicKeyPath: string | null;
  publicKeyPem: string | null;
  authorizeUrl: string;
  tokenUrl: string;
  idTokenIssuer: string;
  jwksUrl: string;
  fleetApiBaseUrl: string;
  oauthAudience: string;
  defaultRegion: string;
  fleetApiEnabled: boolean;
  persistence: TeslaPersistence;
  oauthStateStore: TeslaStateStore;
  telemetryHost: string;
  telemetryPort: number;
  telemetryCaPem: string;
  tokenEncryptionKey: Buffer | null;
  telemetryWorkerEnabled: boolean;
  telemetryStreamKey: string;
  telemetryConsumerGroup: string;
  telemetryConsumerName: string;
  telemetryPubSubPattern: string;
  telemetryNamespace: string;
  telemetryStreamMaxLen: number;
  telemetryDistanceUnit: TelemetryDistanceUnit;
  telemetryRedisBlockMs: number;
  /** What a month of Tesla calls may cost, before Tesla's own $10 discount. Commands stop just below it. */
  monthlyBudgetUsd: number;
  /** Only these VoltFlow users may connect a Tesla account. Null lets everyone. */
  connectUserIds: ReadonlySet<string> | null;
}

export class TeslaConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TeslaConfigError';
  }
}

export function loadTeslaConfig(env: NodeJS.ProcessEnv): TeslaConfig {
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const persistence = parsePersistence(env.TESLA_PERSISTENCE);
  const oauthStateStore = parseStateStore(env.TESLA_OAUTH_STATE_STORE);
  const databaseUrl = emptyToNull(env.DATABASE_URL);
  const redisUrl = emptyToNull(env.REDIS_URL);
  const fleetApiBaseUrl = httpUrl(
    env.TESLA_FLEET_API_BASE_URL?.trim() || TESLA_FLEET_API_BASE_DEFAULT,
    'TESLA_FLEET_API_BASE_URL',
  );
  const namespace = env.TELEMETRY_NAMESPACE?.trim() || 'voltflow';
  const telemetryWorkerEnabled = env.TELEMETRY_WORKER_ENABLED === 'true';
  const fleetApiEnabled = env.TESLA_FLEET_API_ENABLED === 'true';

  if (persistence === 'postgres' && !databaseUrl) {
    throw new TeslaConfigError('TESLA_PERSISTENCE=postgres requires DATABASE_URL');
  }
  if (oauthStateStore === 'redis' && !redisUrl) {
    throw new TeslaConfigError('TESLA_OAUTH_STATE_STORE=redis requires REDIS_URL');
  }
  if (telemetryWorkerEnabled && !redisUrl) {
    throw new TeslaConfigError('TELEMETRY_WORKER_ENABLED=true requires REDIS_URL');
  }

  const redirectUri = emptyToNull(env.TESLA_REDIRECT_URI);
  if (redirectUri) httpUrl(redirectUri, 'TESLA_REDIRECT_URI');

  return {
    nodeEnv,
    databaseUrl,
    redisUrl,
    clientId: emptyToNull(env.TESLA_CLIENT_ID),
    clientSecret: emptyToNull(env.TESLA_CLIENT_SECRET),
    redirectUri,
    commandProxyUrl: httpUrl(
      env.TESLA_COMMAND_PROXY_URL?.trim() || TESLA_COMMAND_PROXY_URL_DEFAULT,
      'TESLA_COMMAND_PROXY_URL',
    ),
    domain: hostname(env.TESLA_DOMAIN?.trim() || TESLA_DOMAIN_DEFAULT),
    publicKeyPath: emptyToNull(env.TESLA_PUBLIC_KEY_PATH),
    publicKeyPem: emptyToNull(env.TESLA_PUBLIC_KEY_PEM),
    authorizeUrl: httpUrl(
      env.TESLA_AUTHORIZE_URL?.trim() || TESLA_AUTHORIZE_URL_DEFAULT,
      'TESLA_AUTHORIZE_URL',
    ),
    tokenUrl: httpUrl(env.TESLA_TOKEN_URL?.trim() || TESLA_TOKEN_URL_DEFAULT, 'TESLA_TOKEN_URL'),
    idTokenIssuer: httpUrl(env.TESLA_ID_TOKEN_ISSUER?.trim() || TESLA_ID_TOKEN_ISSUER_DEFAULT, 'TESLA_ID_TOKEN_ISSUER'),
    jwksUrl: httpUrl(env.TESLA_JWKS_URL?.trim() || TESLA_JWKS_URL_DEFAULT, 'TESLA_JWKS_URL'),
    fleetApiBaseUrl,
    oauthAudience: httpUrl(env.TESLA_OAUTH_AUDIENCE?.trim() || fleetApiBaseUrl, 'TESLA_OAUTH_AUDIENCE'),
    defaultRegion: env.TESLA_DEFAULT_REGION?.trim() || 'na',
    fleetApiEnabled,
    persistence,
    oauthStateStore,
    telemetryHost: hostname(env.TESLA_TELEMETRY_HOST?.trim() || TESLA_TELEMETRY_HOST_DEFAULT),
    telemetryPort: port(env.TESLA_TELEMETRY_PORT, 443),
    telemetryCaPem: loadTelemetryCa(env),
    tokenEncryptionKey: parseTokenEncryptionKey(env.TOKEN_ENCRYPTION_KEY, nodeEnv),
    telemetryWorkerEnabled,
    telemetryStreamKey: env.TELEMETRY_STREAM_KEY?.trim() || TESLA_STREAM_KEY_DEFAULT,
    telemetryConsumerGroup: env.TELEMETRY_CONSUMER_GROUP?.trim() || TESLA_CONSUMER_GROUP_DEFAULT,
    telemetryConsumerName: env.TELEMETRY_CONSUMER_NAME?.trim() || 'worker-1',
    // `<namespace>_*` covers the VIN topics of every record type; the bridge
    // keeps only `V` and `alerts` and drops `errors`/`connectivity`.
    telemetryPubSubPattern: env.TELEMETRY_PUBSUB_PATTERN?.trim() || `${namespace}_*`,
    telemetryNamespace: namespace,
    telemetryStreamMaxLen: positiveInt(env.TELEMETRY_STREAM_MAXLEN, 50_000, 'TELEMETRY_STREAM_MAXLEN'),
    telemetryDistanceUnit: parseDistanceUnit(env.TELEMETRY_DISTANCE_UNIT),
    telemetryRedisBlockMs: positiveInt(env.TELEMETRY_REDIS_BLOCK_MS, 2_000, 'TELEMETRY_REDIS_BLOCK_MS'),
    monthlyBudgetUsd: positiveInt(env.TESLA_MONTHLY_BUDGET_USD, 10, 'TESLA_MONTHLY_BUDGET_USD'),
    connectUserIds: parseUserIds(env.TESLA_CONNECT_USER_IDS),
  };
}

export function parseTokenEncryptionKey(raw: string | undefined, nodeEnv: string): Buffer | null {
  const hex = raw?.trim() ?? '';
  if (!hex) return null;
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new TeslaConfigError('TOKEN_ENCRYPTION_KEY must be 64 hex characters (32 bytes)');
  }
  if (nodeEnv === 'production' && /^0+$/.test(hex)) {
    throw new TeslaConfigError('TOKEN_ENCRYPTION_KEY placeholder cannot be used when NODE_ENV=production');
  }
  return Buffer.from(hex, 'hex');
}

/**
 * Tesla refuses a config without `ca`, and the car trusts only what is in it. The telemetry server's
 * certificate comes from Let's Encrypt (infra/production), whose roots outlive each renewed certificate.
 */
const LETS_ENCRYPT_ROOTS = `${rootCertificates
  .filter((pem) => new X509Certificate(pem).subject.includes('O=Internet Security Research Group'))
  .join('\n')}\n`;

function loadTelemetryCa(env: NodeJS.ProcessEnv): string {
  const fromEnv = emptyToNull(env.TESLA_TELEMETRY_CA_PEM);
  const path = emptyToNull(env.TESLA_TELEMETRY_CA_PATH);
  let raw = fromEnv;
  if (path) {
    try {
      raw = readFileSync(path, 'utf8');
    } catch {
      throw new TeslaConfigError('TESLA_TELEMETRY_CA_PATH could not be read');
    }
  }
  if (!raw) return LETS_ENCRYPT_ROOTS;
  const pem = raw.replace(/\\n/g, '\n').trim();
  if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(pem)) {
    throw new TeslaConfigError('TESLA_TELEMETRY_CA_PEM refuses a private key');
  }
  if (pem.length > 65_536) {
    throw new TeslaConfigError('TESLA_TELEMETRY_CA_PEM is too large');
  }
  return `${pem}\n`;
}

/** A value that names nobody, such as a lone comma, is an error: it must not quietly open the door to everyone. */
function parseUserIds(raw: string | undefined): ReadonlySet<string> | null {
  if (!raw?.trim()) return null;
  const ids = raw.split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.length === 0 || ids.some((id) => !/^[A-Za-z0-9_-]{1,64}$/.test(id))) {
    throw new TeslaConfigError('TESLA_CONNECT_USER_IDS must be user ids separated by commas');
  }
  return new Set(ids);
}

function parsePersistence(raw: string | undefined): TeslaPersistence {
  const value = raw?.trim() || 'memory';
  if (value === 'memory' || value === 'postgres') return value;
  throw new TeslaConfigError('TESLA_PERSISTENCE must be memory or postgres');
}

function parseStateStore(raw: string | undefined): TeslaStateStore {
  const value = raw?.trim() || 'memory';
  if (value === 'memory' || value === 'redis') return value;
  throw new TeslaConfigError('TESLA_OAUTH_STATE_STORE must be memory or redis');
}

function parseDistanceUnit(raw: string | undefined): TelemetryDistanceUnit {
  const value = raw?.trim() || 'miles';
  if (value === 'miles' || value === 'km') return value;
  throw new TeslaConfigError('TELEMETRY_DISTANCE_UNIT must be miles or km');
}

function emptyToNull(raw: string | undefined): string | null {
  const value = raw?.trim() ?? '';
  return value ? value : null;
}

function hostname(value: string): string {
  if (!/^[A-Za-z0-9.-]+$/.test(value) || value.includes('..') || value.startsWith('.') || value.endsWith('.')) {
    throw new TeslaConfigError('Tesla host must be a DNS hostname');
  }
  return value.toLowerCase();
}

function httpUrl(value: string, name: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TeslaConfigError(`${name} must be an absolute http(s) URL`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new TeslaConfigError(`${name} must use http or https`);
  }
  return value.replace(/\/+$/, '');
}

function port(raw: string | undefined, fallback: number): number {
  return positiveInt(raw, fallback, 'TESLA_TELEMETRY_PORT', 65535);
}

function positiveInt(raw: string | undefined, fallback: number, name: string, max = 1_000_000): number {
  if (!raw?.trim()) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new TeslaConfigError(`${name} must be an integer from 1 to ${max}`);
  }
  return value;
}
