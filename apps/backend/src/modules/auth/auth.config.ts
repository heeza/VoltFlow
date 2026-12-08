export const AUTH_CONFIG = Symbol('AUTH_CONFIG');

export const AUTH_SECRET_MIN_LENGTH = 32;

export interface AuthConfig {
  /** HS256 signing secret. null means auth is not configured and every protected route fails closed. */
  secret: string | null;
  /** When set, tokens must carry the same `iss` claim. */
  issuer: string | null;
}

export class AuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthConfigError';
  }
}

export function loadAuthConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const secret = env.VOLTFLOW_AUTH_SECRET?.trim() || null;
  const issuer = env.VOLTFLOW_AUTH_ISSUER?.trim() || null;

  if (secret !== null && secret.length < AUTH_SECRET_MIN_LENGTH) {
    throw new AuthConfigError(`VOLTFLOW_AUTH_SECRET must be at least ${AUTH_SECRET_MIN_LENGTH} characters`);
  }
  if (nodeEnv === 'production' && secret === null) {
    throw new AuthConfigError('VOLTFLOW_AUTH_SECRET is required when NODE_ENV=production');
  }
  return { secret, issuer };
}
