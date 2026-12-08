import { errorMessage } from './public-data-json';
import type { HttpTransport, HttpRequest, HttpResponse } from '../tesla/http/http-transport';

const HTTP_TIMEOUT_MS = 30_000;
const ERROR_MAX_LENGTH = 300;
const KEY_QUERY_PARAM = /([?&](?:serviceKey|code|apikey|access_token)=)[^&\s'"]+/gi;

/**
 * shortcut: HttpTransport cannot abort, so a timed-out request keeps its socket until it
 * settles on its own; upgrade when the transport takes a signal.
 */
export function withTimeout<T>(work: Promise<T>, ms = HTTP_TIMEOUT_MS): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('public_data_http_timeout')), ms);
    timer.unref?.();
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * 공공데이터포털 hands out its key URL-encoded. `URLSearchParams` would encode the percent
 * signs a second time and the portal answers SERVICE_KEY_IS_NOT_REGISTERED_ERROR, so the key
 * is decoded first and ends up encoded exactly once whichever form was configured.
 */
export function encodeApiKey(key: string): string {
  const trimmed = key.trim();
  try {
    return encodeURIComponent(decodeURIComponent(trimmed));
  } catch {
    return encodeURIComponent(trimmed);
  }
}

/**
 * Removes `secret` (raw, encoded or decoded) and any key-like query parameter from text that
 * is about to be logged or stored. Both APIs carry their key in the query string.
 */
export function redactSecrets(text: string, secret: string | null): string {
  let out = text.replace(KEY_QUERY_PARAM, '$1[REDACTED]');
  if (secret) {
    const forms = new Set([secret, encodeApiKey(secret)]);
    try {
      forms.add(decodeURIComponent(secret));
    } catch {
      // Not encoded; the raw form is already in the set.
    }
    for (const form of forms) if (form.length >= 8) out = out.split(form).join('[REDACTED]');
  }
  return out.slice(0, ERROR_MAX_LENGTH);
}

function snippet(body: string): string {
  return body.replace(/\s+/g, ' ').trim().slice(0, 200);
}

/**
 * GET a JSON document with a timeout and hand it to `parse`. Every failure becomes an Error
 * whose message has the key removed, because a transport error or an error page can echo
 * the request URL.
 */
export async function getJson<T>(
  transport: HttpTransport,
  url: string,
  secret: string,
  label: string,
  parse: (body: unknown) => T,
): Promise<T> {
  const request = async (): Promise<HttpResponse> => {
    const input: HttpRequest = { url, method: 'GET', headers: { Accept: 'application/json' } };
    try {
      return await withTimeout(transport.request(input));
    } catch (error) {
      throw new Error(`${label}_request_failed: ${errorMessage(error)}`);
    }
  };
  try {
    const response = await request();
    const ok = response.status >= 200 && response.status < 300;
    if (!ok) throw new Error(`${label}_http_${response.status}: ${snippet(response.body)}`);
    let body: unknown;
    try {
      body = JSON.parse(response.body);
    } catch {
      throw new Error(`${label}_invalid_json: ${snippet(response.body)}`);
    }
    return parse(body);
  } catch (error) {
    throw new Error(redactSecrets(errorMessage(error), secret));
  }
}
