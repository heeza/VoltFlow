import type { HttpTransport } from '../tesla/http/http-transport';
import { withRequestDeadline } from './request-deadline';

export const WEATHER_PROVIDER = Symbol('WEATHER_PROVIDER');
const CACHE_MS = 600_000;

export interface WeatherProvider {
  temperature(lat: number, lng: number): Promise<number | null>;
}

export class OpenMeteoWeatherProvider implements WeatherProvider {
  private readonly cached = new Map<string, { expires: number; value: Promise<number | null> }>();
  private pruneAfter = 0;
  clock = Date.now;

  constructor(private readonly transport: HttpTransport, private readonly enabled: boolean) {}

  async temperature(lat: number, lng: number): Promise<number | null> {
    if (!this.enabled || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
        !Number.isFinite(lng) || Math.abs(lng) > 180) return null;
    // 0.01° is about 1 km across the Korean service area.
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
    const value = this.fetchTemperature(latitude, longitude);
    this.cached.set(key, { value, expires: now + CACHE_MS });
    return value;
  }

  private async fetchTemperature(latitude: string, longitude: string): Promise<number | null> {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({ latitude, longitude, current: 'temperature_2m' }).toString();
    try {
      const response = await withRequestDeadline(this.transport.request({ url: url.href, method: 'GET', headers: {} }), 5_000);
      if (response.status !== 200) return null;
      const temperature = JSON.parse(response.body)?.current?.temperature_2m;
      return typeof temperature === 'number' && Number.isFinite(temperature) ? temperature : null;
    } catch {
      return null;
    }
  }
}
