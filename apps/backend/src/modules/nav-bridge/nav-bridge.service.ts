import { Inject, Injectable, Optional } from '@nestjs/common';
import { TeslaCommandService, type TeslaCommandResult, type TeslaWakeResult } from '../tesla/commands/tesla-command.service';
import type { HttpTransport } from '../tesla/http/http-transport';
import { HTTP_TRANSPORT } from '../tesla/tesla.tokens';
import { KakaoGeocoder } from './kakao-geocoder';
import { FetchRedirectTransport, NAV_REDIRECT_TRANSPORT, type RedirectTransport } from './manual-redirect.transport';
import { NAV_BRIDGE_CONFIG, loadNavBridgeConfig, type NavBridgeConfig } from './nav-bridge.config';
import { NavBridgeError } from './nav-bridge.errors';
import { ShortUrlResolver, isNavLinkRefusal } from './short-url.resolver';
import {
  NAV_LINK_HOSTS,
  destination,
  isPlausibleCoordinates,
  navLinkHost,
  parseSharedInput,
  parseSharedUrl,
  type NavDestination,
  type ParsedNavigationTarget,
} from './share-text.parser';

/** The Tesla outcome without `request`, which names the vehicle. */
export type NavDispatchOutcome = Omit<TeslaCommandResult, 'request'> & {
  woke?: Pick<TeslaWakeResult, 'accepted' | 'reason'>;
};

export interface NavShareResult {
  parsed: ParsedNavigationTarget;
  /** Host and path of the link a short URL ended on; never its query string. */
  resolvedUrl: string | null;
  destination: NavDestination;
  /** Geocoder alternatives behind `destination`; empty when the link carried coordinates. */
  candidates: NavDestination[];
  /** Null for a dry run. */
  dispatch: NavDispatchOutcome | null;
  dryRun: boolean;
}

type LinkTarget = { parsed: ParsedNavigationTarget; resolvedUrl: string | null };

@Injectable()
export class NavBridgeService {
  private readonly resolver: ShortUrlResolver;
  private readonly geocoder: KakaoGeocoder;

  // shortcut: until AppModule imports NavBridgeModule it constructs this service with no module
  // bindings, so those two default to what the module provides; drop @Optional once it does.
  constructor(
    private readonly commands: TeslaCommandService,
    @Optional() @Inject(NAV_BRIDGE_CONFIG) private readonly config: NavBridgeConfig = loadNavBridgeConfig(process.env),
    @Optional() @Inject(NAV_REDIRECT_TRANSPORT) redirects: RedirectTransport = new FetchRedirectTransport(),
    @Inject(HTTP_TRANSPORT) http: HttpTransport,
  ) {
    this.resolver = new ShortUrlResolver(redirects);
    this.geocoder = new KakaoGeocoder(config, http);
  }

  /** Share text → destination → Tesla navigation. A dry run stops before anything reaches the car. */
  async share(vehicleId: string, sharedText: string, dryRun = false): Promise<NavShareResult> {
    const { parsed, resolvedUrl } = await this.readTarget(sharedText);
    const { destination, candidates } = await this.locate(parsed);
    const dispatch = dryRun ? null : await this.dispatch(vehicleId, destination);
    return { parsed, resolvedUrl, destination, candidates, dispatch, dryRun };
  }

  private async readTarget(sharedText: string): Promise<LinkTarget> {
    const parsed = parseSharedInput(sharedText);
    const rawUrl = parsed.rawUrl;
    const host = rawUrl ? navLinkHost(rawUrl) : null;
    if (!rawUrl || !host || !NAV_LINK_HOSTS.has(host) || (parsed.lat !== undefined && parsed.lng !== undefined)) {
      return { parsed, resolvedUrl: null };
    }
    if (!this.config.shortUrlEnabled) return this.withoutLink(parsed, 'nav_short_url_disabled', 503);

    const resolved = await this.resolver.resolve(rawUrl);
    if (!resolved.ok) {
      if (isNavLinkRefusal(resolved.reason)) throw new NavBridgeError('nav_link_not_allowed', 400);
      return this.withoutLink(parsed, 'nav_link_unresolvable', 502);
    }
    const link = parseSharedUrl(resolved.url.href);
    return {
      parsed: { ...link, queryText: parsed.queryText ?? link.queryText, address: parsed.address ?? link.address, rawUrl },
      resolvedUrl: `${resolved.url.hostname}${displayPath(resolved.url.pathname)}`,
    };
  }

  /** Share texts name the place next to the link, so a link that cannot be followed is not fatal. */
  private withoutLink(parsed: ParsedNavigationTarget, code: string, httpStatus: number): LinkTarget {
    if (!parsed.queryText) throw new NavBridgeError(code, httpStatus);
    return { parsed, resolvedUrl: null };
  }

  private async locate(target: ParsedNavigationTarget): Promise<{ destination: NavDestination; candidates: NavDestination[] }> {
    if (target.lat !== undefined && target.lng !== undefined) {
      if (!isPlausibleCoordinates(target.lat, target.lng)) throw new NavBridgeError('nav_coordinates_out_of_range', 400);
      return { destination: destination(target.lat, target.lng, target.queryText, target.address), candidates: [] };
    }
    if (!target.queryText) throw new NavBridgeError('nav_destination_not_found', 404);
    if (!this.config.geocodingEnabled) throw new NavBridgeError('nav_geocoding_disabled', 503);
    return this.geocoder.locate(target);
  }

  /** The owner asked for this, so one wake is justified when the car answers 408. */
  private async dispatch(vehicleId: string, point: { lat: number; lng: number }): Promise<NavDispatchOutcome> {
    const params = { lat: point.lat, lon: point.lng };
    const first = await this.commands.send(vehicleId, 'navigate_gps', params);
    if (first.reason !== 'vehicle_asleep') return withoutRequest(first);
    const wake = await this.commands.wakeUp(vehicleId);
    const retry = await this.commands.send(vehicleId, 'navigate_gps', params);
    return { ...withoutRequest(retry), woke: { accepted: wake.accepted, ...(wake.reason ? { reason: wake.reason } : {}) } };
  }
}

function withoutRequest({ request: _request, ...outcome }: TeslaCommandResult): NavDispatchOutcome {
  return outcome;
}

function displayPath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}
