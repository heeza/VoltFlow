/**
 * What a worker may log about a failure: a stable code, never the message. Driver messages can
 * carry row values (Postgres `Key (...)=(...)`), URLs or tokens.
 */
export function errorCode(error: unknown): string {
  if (error && typeof error === 'object') {
    const { code, message, name } = error as { code?: unknown; message?: unknown; name?: unknown };
    if (typeof code === 'string' && /^[\w.-]{1,64}$/.test(code)) return code;
    if (typeof message === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(message)) return message;
    if (typeof name === 'string') return name;
  }
  return 'unknown_error';
}
