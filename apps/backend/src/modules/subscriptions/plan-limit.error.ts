import { HttpException } from '@nestjs/common';
import type { Feature } from './entitlements';

export function planLimitError(feature: Feature, limit: number): HttpException {
  return new HttpException({ error: 'plan_limit', feature, limit }, 402);
}
