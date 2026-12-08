import { type CanActivate, type ExecutionContext, HttpException, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from './auth.guard';
import { IS_PUBLIC_KEY } from './public.decorator';
import { VEHICLE_ACCESS, VehicleAccessUnavailableError, type VehicleAccess } from './vehicle-access';

/**
 * Global guard that runs after AuthGuard: any route with a `:vehicleId` param is
 * allowed only for the vehicle's owner. New vehicle routes are covered without
 * opting in. A vehicle the caller does not own answers 404, like one that does
 * not exist, so ids cannot be probed.
 */
@Injectable()
export class VehicleOwnerGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(VEHICLE_ACCESS) private readonly access: VehicleAccess,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest & { params?: Record<string, string> }>();
    const vehicleId = request.params?.vehicleId;
    if (vehicleId === undefined) return true;
    if (!request.user) throw new HttpException({ error: 'unauthorized' }, 401);

    let owned: boolean;
    try {
      owned = await this.access.isOwner(request.user.id, vehicleId);
    } catch (error) {
      if (error instanceof VehicleAccessUnavailableError) {
        throw new HttpException({ error: 'vehicle_access_unavailable' }, 503);
      }
      throw new HttpException({ error: 'vehicle_access_check_failed' }, 500);
    }
    if (!owned) throw new HttpException({ error: 'vehicle_not_found' }, 404);
    return true;
  }
}
