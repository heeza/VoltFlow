import { NAV_LINK_HOSTS } from './share-text.parser';
import type { RedirectHop, RedirectTransport } from './manual-redirect.transport';

/** One request per hop, each with its own timeout. */
export const RESOLVER_LIMITS = { maxHops: 5, timeoutMs: 3_000 } as const;

/** Reasons the link itself is refused. */
export type NavLinkRefusal = 'invalid_url' | 'not_https' | 'non_default_port' | 'ip_literal_or_localhost' | 'host_not_allowed';

/** The rest are upstream failures: the link was allowed, the network was not helpful. */
export type NavLinkFailure = NavLinkRefusal | 'too_many_redirects' | 'missing_location' | 'unreachable';

const REFUSALS: ReadonlySet<string> = new Set<NavLinkRefusal>([
  'invalid_url',
  'not_https',
  'non_default_port',
  'ip_literal_or_localhost',
  'host_not_allowed',
]);

export type ResolvedNavLink = { ok: true; url: URL; hops: number } | { ok: false; reason: NavLinkFailure };

export function isNavLinkRefusal(reason: NavLinkFailure): reason is NavLinkRefusal {
  return REFUSALS.has(reason);
}

const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
const IPV6_RE = /^\[[0-9a-f:.]+\]$/i;
const LOCAL_NAME_RE = /^(localhost|.*\.(localhost|local|internal))$/;

/**
 * Follows a short link one request at a time instead of letting the HTTP client
 * chase redirects. This is the SSRF boundary: every URL, the first one included,
 * must be https on the default port with an exact host on NAV_LINK_HOSTS, never
 * an IP literal or localhost.
 */
export class ShortUrlResolver {
  constructor(
    private readonly transport: RedirectTransport,
    private readonly limits: { maxHops: number; timeoutMs: number } = RESOLVER_LIMITS,
  ) {}

  async resolve(rawUrl: string): Promise<ResolvedNavLink> {
    let current: URL;
    try {
      current = new URL(rawUrl);
    } catch {
      return { ok: false, reason: 'invalid_url' };
    }
    let hops = 0;
    for (;;) {
      const refusal = refusalFor(current);
      if (refusal) return { ok: false, reason: refusal };
      if (hops === this.limits.maxHops) return { ok: false, reason: 'too_many_redirects' };
      hops += 1;

      const answer = await this.request(current.href);
      if (!answer) return { ok: false, reason: 'unreachable' };
      if (!REDIRECT_STATUSES.has(answer.status)) return { ok: true, url: current, hops };
      if (!answer.location) return { ok: false, reason: 'missing_location' };
      try {
        current = new URL(answer.location, current);
      } catch {
        return { ok: false, reason: 'missing_location' };
      }
    }
  }

  private async request(url: string): Promise<RedirectHop | undefined> {
    try {
      return await this.transport.hop({ url, timeoutMs: this.limits.timeoutMs });
    } catch {
      return undefined;
    }
  }
}

function refusalFor(url: URL): NavLinkRefusal | undefined {
  if (url.protocol !== 'https:') return 'not_https';
  // WHATWG URL already rewrites decimal, hex and octal IPv4 spellings to dotted form.
  if (IPV4_RE.test(url.hostname) || IPV6_RE.test(url.hostname) || LOCAL_NAME_RE.test(url.hostname)) {
    return 'ip_literal_or_localhost';
  }
  if (url.port) return 'non_default_port';
  if (!NAV_LINK_HOSTS.has(url.hostname)) return 'host_not_allowed';
  return undefined;
}
