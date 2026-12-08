import { Injectable } from '@nestjs/common';
import type { HttpRequest, HttpResponse, HttpTransport } from '../tesla/http/http-transport';

export const PROVIDER_HTTP = Symbol('PROVIDER_HTTP');

export interface ProviderResponse extends HttpResponse {
  headers?: Record<string, string>;
}

export interface ProviderHttpTransport extends HttpTransport {
  request(input: HttpRequest): Promise<ProviderResponse>;
}

@Injectable()
export class ProviderFetchHttpTransport implements ProviderHttpTransport {
  async request(input: HttpRequest): Promise<ProviderResponse> {
    const response = await fetch(input.url, {
      method: input.method,
      headers: input.headers,
      body: input.body,
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    });
    return {
      status: response.status,
      body: await response.text(),
      headers: Object.fromEntries(response.headers.entries()),
    };
  }
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_object');
  return value as Record<string, unknown>;
}

export async function requestJson(
  http: ProviderHttpTransport,
  input: HttpRequest,
  revive?: (key: string, value: unknown, context?: { source: string }) => unknown,
) {
  const response = await http.request(input);
  if (response.status !== 200) throw new Error('provider_request_failed');
  return { data: record(JSON.parse(response.body, revive)), headers: response.headers ?? {} };
}

export function bearerGet(url: string, token: string): HttpRequest {
  return { method: 'GET', url, headers: { Authorization: `Bearer ${token}` } };
}
