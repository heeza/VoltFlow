import { HttpException, Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { errorCode } from '../common/log-error';
import type { VehicleStateCache } from '../tesla/telemetry/telemetry-ingestion.service';
import type { TelemetryRepository } from '../tesla/telemetry/telemetry.repository';
import { TELEMETRY_REPOSITORY } from '../tesla/tesla.tokens';
import { VirtualKeyService } from '../tesla/virtual-key/virtual-key.service';
import { LocationConsentStore, type ConsentStatus, type LocationConsent } from './location-consent.store';
import type { LocationUseKind } from './location-use-sql';

/** The wording the user agreed to. Raise it, and ask again, when the location part of the terms changes. */
export const LOCATION_TERMS_VERSION = '2026-12-24';
export const LOCATION_CACHE = Symbol('LOCATION_CACHE');

const HOUR_MS = 3_600_000;
const PAGE = 200;

/** 취득경로와 제공받는 자. Everything comes from Tesla; only the weather lookup leaves the server. */
const RECIPIENT: Partial<Record<LocationUseKind, string>> = { WEATHER: 'Open-Meteo' };

@Injectable()
export class LocationConsentService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private readonly store: LocationConsentStore,
    @Inject(TELEMETRY_REPOSITORY) private readonly telemetry: TelemetryRepository,
    @Inject(LOCATION_CACHE) private readonly cache: VehicleStateCache,
    private readonly virtualKeys: VirtualKeyService,
  ) {}

  /** Not optional like the other workers: an interrupted erasure has to finish. */
  onModuleInit(): void {
    if (!this.store.available) return;
    void this.sweep();
    this.timer = setInterval(() => void this.sweep(), HOUR_MS);
    this.timer.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  async get(userId: string) {
    return view(await this.store.get(userId));
  }

  async change(userId: string, status: ConsentStatus) {
    const consent = await this.store.change(userId, status, LOCATION_TERMS_VERSION);
    if (consent.status !== 'AGREED') await this.forget(userId, consent.status === 'NONE');
    void this.sweep();
    return view(consent);
  }

  async records(userId: string, before: string | undefined) {
    if (before !== undefined && Number.isNaN(Date.parse(before))) throw new HttpException({ error: 'invalid_cursor' }, 400);
    const rows = await this.store.records(userId, before === undefined ? null : new Date(before).toISOString(), PAGE);
    // A full page may have cut its oldest hour in half; that hour opens the next page instead.
    const full = rows.length === PAGE;
    const oldest = rows.at(-1)?.hour.getTime();
    const whole = full && rows[0].hour.getTime() !== oldest ? rows.filter((row) => row.hour.getTime() !== oldest) : rows;
    return {
      items: whole.map(({ hour: _hour, ...row }) => ({ ...row, source: 'Tesla', recipient: RECIPIENT[row.kind] ?? null })),
      nextCursor: full ? whole.at(-1)!.hour.toISOString() : null,
    };
  }

  /** Finishes erasures, drops records past their period and brings the cars' telemetry configs in line. */
  sweep(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.step('location_erasure_failed', () => this.store.finishErasures());
        await this.step('location_record_cleanup_failed', () => this.store.deleteOldRecords());
        await this.step('location_config_sync_failed', async () => {
          if (!this.virtualKeys.live) return;
          for (const id of await this.store.outdatedConfigs()) await this.virtualKeys.syncTelemetryConfig(id);
        });
      } while (this.again);
    })().finally(() => { this.running = null; });
    return this.running;
  }

  /** The last position outside the database: open sessions and the live cache. */
  private async forget(userId: string, cached: boolean): Promise<void> {
    const vehicles = await this.store.vehicles(userId);
    this.telemetry.forgetLocation(vehicles.map(({ id }) => id));
    if (!cached) return;
    for (const { vin } of vehicles) {
      const snapshot = await this.cache.get(vin);
      if (snapshot?.lat != null || snapshot?.lng != null) await this.cache.set(vin, { ...snapshot, lat: null, lng: null });
    }
  }

  private async step(event: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      console.error(event, { error: errorCode(error) });
    }
  }
}

function view(consent: LocationConsent) {
  return { ...consent, termsVersion: LOCATION_TERMS_VERSION };
}
