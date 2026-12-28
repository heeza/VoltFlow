import { Injectable } from '@nestjs/common';
import { DailyWorker } from '../common/daily-worker';
import { InsuranceService } from './insurance.service';

/** Distance that should be enough by now, and policies about to end. */
@Injectable()
export class InsuranceWorker extends DailyWorker {
  protected readonly failure = 'insurance_sweep_failed';

  constructor(private readonly insurance: InsuranceService) {
    super();
  }

  protected sweep(nowIso: string) {
    return this.insurance.sweep(nowIso);
  }
}
