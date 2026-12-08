import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { verifyAccessToken } from './access-token';
import { AUTH_CONFIG, type AuthConfig } from './auth.config';
import { IS_PUBLIC_KEY } from './public.decorator';

export interface AuthenticatedUser {
  id: string;
}

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}

/**
 * Global guard: every route needs `Authorization: Bearer <HS256 JWT>` unless it is
 * marked `@Public()`. Fails closed (503) when VOLTFLOW_AUTH_SECRET is not set.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  /** Overridable in tests. */
  clock: () => number = () => Date.now();

  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    if (!this.config.secret) throw new HttpException({ error: 'auth_not_configured' }, 503);

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearerToken(request.headers.authorization);
    if (!token) throw unauthorized();

    const verified = verifyAccessToken(token, { secret: this.config.secret, issuer: this.config.issuer }, this.clock());
    if (!verified.ok) throw unauthorized();

    request.user = { id: verified.userId };
    return true;
  }
}

function unauthorized(): HttpException {
  // One generic body: do not tell a caller why a token was refused.
  return new HttpException({ error: 'unauthorized' }, 401);
}

function bearerToken(header: string | string[] | undefined): string | null {
  if (typeof header !== 'string') return null;
  const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header.trim());
  return match ? match[1] : null;
}
