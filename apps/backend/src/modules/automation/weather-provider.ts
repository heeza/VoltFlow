import type { HttpTransport } from '../tesla/http/http-transport';
import { withRequestDeadline } from './request-deadline';

export const WEATHER_PROVIDER = Symbol('WEATHER_PROVIDER');
export const MET_NORWAY_USER_AGENT = 'VoltFlow/1.0 (+https://voltflow.co.kr)';
const MET_NORWAY_ENDPOINT = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
const CACHE_MS = 600_000;

export interface WeatherProvider {
  temperature(lat: number, lng: number): Promise<number | null>;
}

/**
 * Fetches current outside air temperature from MET Norway Locationforecast 2.0 (CC BY 4.0, free for commercial use).
 * Rounds coordinates to 0.01° (~1 km) and caches per grid cell for 10 minutes to respect both privacy and MET Norway ToS.
 */
export class MetNorwayWeatherProvider implements WeatherProvider {
  private readonly cached = new Map<string, { expires: number; value: Promise<number | null> }>();
  private pruneAfter = 0;
  clock = Date.now;

  constructor(
    private readonly transport: HttpTransport,
    private readonly enabled: boolean,
    private readonly userAgent: string = MET_NORWAY_USER_AGENT,
  ) {}

  async temperature(lat: number, lng: number): Promise<number | null> {
    if (!this.enabled || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
        !Number.isFinite(lng) || Math.abs(lng) > 180) return null;
    // 0.01° is about 1 km across the Korean service area and stays well within MET Norway's <=4 decimal rule.
    const latitude = String(Math.round(lat * 100) / 100);
    const longitude = String(Math.round(lng * 100) / 100);
    const key = `${latitude},${longitude}`;
    const now = this.clock();
    if (now >= this.pruneAfter) {
      for (const [cell, entry] of this.cached) {
        if (entry.expires <= now) this.cached.delete(cell);
      }
      this.pruneAfter = now + CACHE_MS;
    }
    const entry = this.cached.get(key);
    if (entry && entry.expires > now) return entry.value;
    const value = this.fetchTemperature(latitude, longitude, now);
    this.cached.set(key, { value, expires: now + CACHE_MS });
    return value;
  }

  private async fetchTemperature(latitude: string, longitude: string, now: number): Promise<number | null> {
    const url = new URL(MET_NORWAY_ENDPOINT);
    url.search = new URLSearchParams({ lat: latitude, lon: longitude }).toString();
    try {
      const response = await withRequestDeadline(
        this.transport.request({
          url: url.href,
          method: 'GET',
          headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        }),
        5_000,
      );
      if (response.status !== 200) return null;
      return extractAirTemperature(JSON.parse(response.body), now);
    } catch {
      return null;
    }
  }
}

interface MetNorwayTimeseriesEntry {
  time?: unknown;
  data?: { instant?: { details?: { air_temperature?: unknown } } };
}

function extractAirTemperature(payload: unknown, now: number): number | null {
  const series = (payload as { properties?: { timeseries?: unknown } } | null)?.properties?.timeseries;
  if (!Array.isArray(series) || series.length === 0) return null;

  let bestTemp: number | null = null;
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const item of series as MetNorwayTimeseriesEntry[]) {
    const temp = item?.data?.instant?.details?.air_temperature;
    if (typeof temp !== 'number' || !Number.isFinite(temp)) continue;
    const parsedTime = typeof item.time === 'string' ? Date.parse(item.time) : Number.NaN;
    if (Number.isNaN(parsedTime)) return bestTemp ?? temp;
    const delta = Math.abs(parsedTime - now);
    if (delta < bestDelta) {
      bestDelta = delta;
      bestTemp = temp;
    }
  }
  return bestTemp;
}
