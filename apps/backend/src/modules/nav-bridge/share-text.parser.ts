export type NavSource = 'TMAP' | 'KAKAO' | 'NAVER' | 'COORDINATES' | 'UNKNOWN';

export interface ParsedNavigationTarget {
  source: NavSource;
  lat?: number;
  lng?: number;
  /** Place name or search text to geocode when the link carries no coordinates. */
  queryText?: string;
  /** Street address from the share text, tried when the name does not geocode. */
  address?: string;
  /** The link exactly as shared. */
  rawUrl?: string;
}

/** The point sent to the car. `name` and `address` are absent when unknown. */
export interface NavDestination {
  lat: number;
  lng: number;
  name?: string;
  address?: string;
}

/**
 * Hosts the short-link resolver may contact: exact match, https, default port.
 * Add a host only together with every host it redirects to.
 */
export const NAV_LINK_HOSTS: ReadonlySet<string> = new Set([
  'kko.to',
  'kko.kakao.com',
  'map.kakao.com',
  'place.map.kakao.com',
  'naver.me',
  'map.naver.com',
  'm.map.naver.com',
  'tmap.life',
  's.tmap.co.kr',
  'apis.tmap.co.kr',
]);

/** Geocoder results must land in Korea. Link and typed coordinates only get the global range. */
const KOREA_BOUNDS = { minLat: 33, maxLat: 38.9, minLng: 124, maxLng: 132 };

const URL_RE = /https?:\/\/[^\s<>"']+/i;
// Four decimals keep prices, times and phone numbers from reading as a position.
const RAW_COORDINATES_RE = /(-?\d{1,2}\.\d{4,})[\s,]+(-?\d{1,3}\.\d{4,})/;
const LABEL_RE = /^\[[^\]]{1,20}\]\s*/;
const GENERIC_LINE_RE = /^(장소|위치|목적지|경로|길찾기|주소)\s*(공유|안내)?$/;
const ADDRESS_RE = /(시|도|군|구|읍|면|동|리)\s|[로길]\s*\d/;
const LAT_KEYS = ['lat', 'latitude', 'y', 'goaly', 'dlat'];
const LNG_KEYS = ['lng', 'lon', 'long', 'longitude', 'x', 'goalx', 'dlng'];
const NAME_KEYS = ['q', 'name', 'goalname', 'title', 'query', 'searchtext'];

export function isPlausibleCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    (lat !== 0 || lng !== 0)
  );
}

export function isInKorea({ lat, lng }: { lat: number; lng: number }): boolean {
  return lat >= KOREA_BOUNDS.minLat && lat <= KOREA_BOUNDS.maxLat && lng >= KOREA_BOUNDS.minLng && lng <= KOREA_BOUNDS.maxLng;
}

export function destination(lat: number, lng: number, name?: string, address?: string): NavDestination {
  return { lat, lng, ...(name ? { name } : {}), ...(address ? { address } : {}) };
}

/** Lower-cased host of a share link, or null when the text is not a URL. */
export function navLinkHost(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Reads coordinates, a place name and an address from text shared by TMAP,
 * Kakao Map / KakaoTalk or Naver Map, or typed by hand.
 */
export function parseSharedInput(input: string): ParsedNavigationTarget {
  const text = input.trim();
  const rawUrl = extractUrl(text);
  const link = rawUrl ? parseSharedUrl(rawUrl) : undefined;
  const rest = rawUrl ? text.replace(rawUrl, '') : text;
  // Typed coordinates only matter when the link itself has none.
  const pair = link?.lat === undefined ? coordinatePair(rest) : undefined;
  const typed = textLines(pair ? rest.replace(pair.text, '') : rest);
  // The share text names the place next to the link; the link fills in what the text lacks.
  const base = { queryText: link?.queryText ?? typed.queryText, address: link?.address ?? typed.address };
  if (pair) return { source: 'COORDINATES', lat: pair.lat, lng: pair.lng, ...(rawUrl ? { rawUrl } : {}), ...base };
  return { ...(link ?? { source: 'UNKNOWN' as const }), ...base };
}

/** Parses one link: query parameters first, then app-specific path segments. */
export function parseSharedUrl(rawUrl: string): ParsedNavigationTarget {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { source: 'UNKNOWN', rawUrl };
  }
  const segments = pathSegments(url.pathname);
  const params = lowerCaseParams(url.searchParams);
  const source = sourceOf(url.hostname);
  const path = linkPathTarget(segments);
  const pair = paramPair(params) ?? centerParam(params, source) ?? path;
  return {
    source,
    ...(pair ?? {}),
    queryText: firstText(NAME_KEYS.map((key) => params[key])) ?? path?.name ?? searchName(segments),
    address: segments[0] === 'link' && segments[1] === 'byaddress' ? segments.slice(2).join(' ') : undefined,
    rawUrl,
  };
}

function extractUrl(text: string): string | undefined {
  return text.match(URL_RE)?.[0].replace(/[)\]>.,;!?]+$/, '');
}

function coordinatePair(text: string): { lat: number; lng: number; text: string } | undefined {
  const match = RAW_COORDINATES_RE.exec(text);
  return match ? { lat: Number(match[1]), lng: Number(match[2]), text: match[0] } : undefined;
}

/** First remaining line is the place name; a later address-like line is the address. */
function textLines(text: string): { queryText?: string; address?: string } {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(LABEL_RE, '').replace(/\(\s*\)/g, '').trim())
    .filter((line) => line && !GENERIC_LINE_RE.test(line));
  return { queryText: lines[0], address: lines.slice(1).find((line) => ADDRESS_RE.test(line)) };
}

/** Query parameters with lower-cased names, so `goalX` and `goalx` are the same key. */
function lowerCaseParams(searchParams: URLSearchParams): Record<string, string> {
  return Object.fromEntries([...searchParams].map(([key, value]) => [key.toLowerCase(), value.trim()]));
}

function paramPair(params: Record<string, string>): { lat: number; lng: number } | undefined {
  // Korean maps print x as longitude and y as latitude.
  const lat = firstNumber(LAT_KEYS.map((key) => params[key]));
  const lng = firstNumber(LNG_KEYS.map((key) => params[key]));
  return lat === undefined || lng === undefined ? undefined : { lat, lng };
}

/** Naver writes `c=x,y,zoom,...`; a zoom-only `c=16.00,0,0,0,dh` holds zeros and is no position. */
function centerParam(params: Record<string, string>, source: NavSource): { lat: number; lng: number } | undefined {
  if (source !== 'NAVER' || !params.c) return undefined;
  const [x, y] = params.c.split(',').map(toNumber);
  if (!x || !y) return undefined;
  const pair = positionalPair(y, x);
  // Anything that is not a lng/lat pair (a zoom level, projected metres) is ignored, not rejected.
  return isPlausibleCoordinates(pair.lat, pair.lng) ? pair : undefined;
}

/** Kakao link scheme: `link/map/37.49,127.02`, `link/to/강남역,37.49,127.02`, `link/from/…/to/…`. */
function linkPathTarget(segments: string[]): { lat: number; lng: number; name?: string } | undefined {
  if (segments[0] !== 'link') return undefined;
  for (let index = segments.length - 1; index >= 1; index--) {
    const parts = segments[index].split(',').map((part) => part.trim());
    if (parts.length < 2 || parts.length > 3) continue;
    const first = toNumber(parts[parts.length - 2]);
    const second = toNumber(parts[parts.length - 1]);
    if (first === undefined || second === undefined) continue;
    return positionalPair(first, second, parts.length === 3 ? parts[0] : undefined);
  }
  return undefined;
}

/** `first,second` is read as lat,lng unless only lng,lat can be a valid position. */
function positionalPair(first: number, second: number, name?: string): { lat: number; lng: number; name?: string } {
  const swapped = Math.abs(first) > 90 && Math.abs(second) <= 90;
  return { lat: swapped ? second : first, lng: swapped ? first : second, ...(name ? { name } : {}) };
}

function searchName(segments: string[]): string | undefined {
  const index = segments.indexOf('search');
  return index >= 0 ? segments[index + 1] : undefined;
}

function pathSegments(pathname: string): string[] {
  try {
    return decodeURIComponent(pathname)
      .split('/')
      .map((segment) => segment.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function sourceOf(host: string): NavSource {
  if (host === 'kko.to' || /(^|\.)kakao\.com$/.test(host)) return 'KAKAO';
  if (host === 'naver.me' || /(^|\.)naver\.com$/.test(host)) return 'NAVER';
  if (host === 'tmap.life' || /(^|\.)tmap\.co\.kr$/.test(host)) return 'TMAP';
  return 'UNKNOWN';
}

function firstText(values: (string | undefined)[]): string | undefined {
  return values.find((value) => value);
}

function firstNumber(values: (string | undefined)[]): number | undefined {
  return values.map(toNumber).find((value) => value !== undefined);
}

function toNumber(text: string | undefined): number | undefined {
  if (!text?.trim()) return undefined;
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}
