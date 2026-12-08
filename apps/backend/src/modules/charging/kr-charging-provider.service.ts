import { Inject, Injectable } from '@nestjs/common';
import { CHARGE_HISTORY_STORE } from './charging.tokens';
import type { ChargeHistoryStore } from './charge-history.repository';
import type { KrChargingProvider } from './charge-history.types';

/** Korean charging providers with the tariff rows in force today. */
@Injectable()
export class KrChargingProviderService {
  constructor(@Inject(CHARGE_HISTORY_STORE) private readonly store: ChargeHistoryStore) {}

  list(): Promise<KrChargingProvider[]> {
    return this.store.listProviders();
  }
}
