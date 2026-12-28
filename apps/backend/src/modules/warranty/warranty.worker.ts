import { Injectable } from '@nestjs/common';
import { DailyWorker } from '../common/daily-worker';
import { WarrantyService } from './warranty.service';

/** Faults that keep coming back, warranties about to end, repairs that drag on. */
@Injectable()
export class WarrantyWorker extends DailyWorker {
  protected readonly failure = 'warranty_sweep_failed';

  constructor(private readonly warranty: WarrantyService) {
    super();
  }

  protected sweep(nowIso: string) {
    return this.warranty.sweep(nowIso);
  }
}
