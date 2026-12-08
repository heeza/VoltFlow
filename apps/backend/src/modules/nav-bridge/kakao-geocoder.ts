import type { HttpTransport } from '../tesla/http/http-transport';
import type { NavBridgeConfig } from './nav-bridge.config';
import { NavBridgeError } from './nav-bridge.errors';
import { destination, isInKorea, isPlausibleCoordinates, type NavDestination } from './share-text.parser';

const KAKAO_LOCAL = 'https://dapi.kakao.com/v2/local/search';
const MAX_ALTERNATIVES = 5;

type SearchKind = 'keyword' | 'address';

/**
 * Turns a place name or address into coordinates with the Kakao Local API.
 * Callers enable it through NAV_GEOCODING_ENABLED; the key only ever leaves in the header.
 */
export class KakaoGeocoder {
  constructor(
    private readonly config: NavBridgeConfig,
    private readonly http: HttpTransport,
  ) {}

  /** Keyword search first; the address search only runs for a query it cannot place. The name goes before the address. */
  async locate(target: { queryText?: string; address?: string }): Promise<{ destination: NavDestination; candidates: NavDestination[] }> {
    const queries = [...new Set([target.queryText, target.address].filter((query): query is string => !!query))];
    for (const query of queries) {
      let found = await this.search('keyword', query);
      if (!found.length) found = await this.search('address', query);
      if (found.length) return { destination: found[0], candidates: found.slice(1, MAX_ALTERNATIVES + 1) };
    }
    throw new NavBridgeError('nav_destination_not_found', 404);
  }

  private async search(kind: SearchKind, query: string): Promise<NavDestination[]> {
    const response = await this.call(`${KAKAO_LOCAL}/${kind}.json?query=${encodeURIComponent(query)}`);
    let documents: unknown;
    try {
      documents = (JSON.parse(response.body) as { documents?: unknown }).documents;
    } catch {
      documents = undefined;
    }
    if (!Array.isArray(documents)) throw new NavBridgeError('nav_geocoding_failed', 502);
    return documents.flatMap((document) => {
      const found = toDestination(kind, document);
      return found && isInKorea(found) ? [found] : [];
    });
  }

  private async call(url: string): Promise<{ body: string }> {
    let response: { status: number; body: string };
    try {
      response = await this.http.request({
        url,
        method: 'GET',
        headers: { Authorization: `KakaoAK ${this.config.kakaoRestApiKey ?? ''}` },
      });
    } catch {
      throw new NavBridgeError('nav_geocoding_failed', 502);
    }
    if (response.status < 200 || response.status >= 300) throw new NavBridgeError('nav_geocoding_failed', 502);
    return response;
  }
}

function toDestination(kind: SearchKind, value: unknown): NavDestination | null {
  const record = object(value);
  if (!record) return null;
  // Address rows carry `address` (지번) and `road_address`; the road point is the better target.
  const point = kind === 'keyword' ? record : (object(record.road_address) ?? object(record.address));
  const lat = toNumber(point?.y);
  const lng = toNumber(point?.x);
  if (lat === undefined || lng === undefined || !isPlausibleCoordinates(lat, lng)) return null;
  const address =
    (kind === 'keyword' ? text(record.road_address_name) : text(object(record.road_address)?.address_name)) ??
    (kind === 'keyword' ? text(record.address_name) : text(object(record.address)?.address_name));
  return destination(lat, lng, text(record.place_name) ?? address, address);
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}
