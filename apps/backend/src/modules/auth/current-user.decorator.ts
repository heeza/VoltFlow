import { createParamDecorator, type ExecutionContext, HttpException } from '@nestjs/common';
import type { AuthenticatedRequest } from './auth.guard';

/** Authenticated VoltFlow user id taken from the verified token, never from the request body or query. */
export const CurrentUserId = createParamDecorator((_data: unknown, context: ExecutionContext): string => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.user) throw new HttpException({ error: 'unauthorized' }, 401);
  return request.user.id;
});
