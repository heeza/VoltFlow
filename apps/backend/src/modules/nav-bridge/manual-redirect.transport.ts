import { Injectable } from '@nestjs/common';

export const NAV_REDIRECT_TRANSPORT = Symbol('NAV_REDIRECT_TRANSPORT');

export interface RedirectHop {
  status: number;
  /** Raw Location header; absent when the answer is not a redirect. */
  location?: string;
}

/** One request that never follows redirects on its own. */
export interface RedirectTransport {
  hop(input: { url: string; timeoutMs: number }): Promise<RedirectHop>;
}

/**
 * `FetchHttpTransport` lets fetch follow redirects, which would skip the
 * per-hop allowlist checks, so the resolver gets this transport instead.
 */
@Injectable()
export class FetchRedirectTransport implements RedirectTransport {
  async hop(input: { url: string; timeoutMs: number }): Promise<RedirectHop> {
    const response = await fetch(input.url, { redirect: 'manual', signal: AbortSignal.timeout(input.timeoutMs) });
    const location = response.headers.get('location') ?? undefined;
    // Only the Location header is read; the body is released, never downloaded.
    await response.body?.cancel();
    return { status: response.status, location };
  }
}
