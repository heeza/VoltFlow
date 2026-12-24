import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { tap, type Observable } from 'rxjs';
import type { AuthenticatedRequest } from '../auth/auth.guard';
import { errorCode } from '../common/log-error';
import { LocationConsentStore } from './location-consent.store';

const MINUTE_MS = 60_000;

/** Records that the owner looked at the car's location. On the live stream it runs per event, so once a minute is enough. */
@Injectable()
export class LocationViewInterceptor implements NestInterceptor {
  private readonly seen = new Map<string, number>();

  constructor(private readonly store: LocationConsentStore) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest & { params?: Record<string, unknown> }>();
    const vehicleId = typeof request.params?.vehicleId === 'string' ? request.params.vehicleId : null;
    return next.handle().pipe(tap(() => this.log(request.user!.id, vehicleId)));
  }

  private log(userId: string, vehicleId: string | null): void {
    const key = vehicleId ?? userId;
    const now = Date.now();
    if (now - (this.seen.get(key) ?? 0) < MINUTE_MS) return;
    if (this.seen.size > 10_000) this.seen.clear();
    this.seen.set(key, now);
    this.store.logView(userId, vehicleId).catch((error) => console.error('location_view_log_failed', { error: errorCode(error) }));
  }
}
