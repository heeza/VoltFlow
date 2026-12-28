import { Injectable } from '@nestjs/common';
import type { ParsedSample } from './telemetry.types';

export interface DestinationSet { vehicleId: string; at: string; lat: number; lng: number; name: string | null }

/** Tells whoever asked that the car's navigation has a destination. It is passed on once and stored nowhere. */
@Injectable()
export class DestinationFeed {
  private listener: ((destination: DestinationSet) => void) | null = null;

  listen(listener: (destination: DestinationSet) => void): void {
    this.listener = listener;
  }

  /** Never waits and never throws: the samples behind it are already stored. */
  publish(vehicleId: string, sample: Pick<ParsedSample, 'ts' | 'destination'>): void {
    if (sample.destination) this.listener?.({ vehicleId, at: sample.ts, ...sample.destination });
  }
}
