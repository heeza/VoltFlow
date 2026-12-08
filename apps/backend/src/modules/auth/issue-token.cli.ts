import { loadDotEnvFile } from '../../config/load-dot-env';
import { DEFAULT_TOKEN_TTL_SECONDS, signAccessToken } from './access-token';
import { loadAuthConfig } from './auth.config';

/**
 * Dev/ops helper: print a short-lived bearer token for a user id.
 *   npm run auth:issue-token -- <userId> [ttlSeconds]
 * The token is a credential. Do not paste it into tickets or commit it.
 */
function main(): void {
  loadDotEnvFile();
  const [userId, ttlArg] = process.argv.slice(2);
  if (!userId) throw new Error('usage: auth:issue-token <userId> [ttlSeconds]');
  const config = loadAuthConfig(process.env);
  if (!config.secret) throw new Error('VOLTFLOW_AUTH_SECRET is not set');
  const ttlSeconds = ttlArg ? Number(ttlArg) : DEFAULT_TOKEN_TTL_SECONDS;
  process.stdout.write(`${signAccessToken({ userId, ttlSeconds, issuer: config.issuer }, config.secret)}\n`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : 'issue_token_failed'}\n`);
    process.exit(1);
  }
}
