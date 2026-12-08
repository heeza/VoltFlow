import 'reflect-metadata';
import { createHmac, randomBytes } from 'crypto';
import { HttpException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { signAccessToken, verifyAccessToken } from '../src/modules/auth/access-token';
import { AuthConfigError, loadAuthConfig } from '../src/modules/auth/auth.config';
import { AuthGuard, type AuthenticatedRequest } from '../src/modules/auth/auth.guard';
import { Public } from '../src/modules/auth/public.decorator';
import { TeslaOAuthController } from '../src/modules/tesla/oauth/tesla-oauth.controller';
import { HealthController } from '../src/modules/health/health.controller';

const SECRET = randomBytes(32).toString('hex');
const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);

function b64(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

describe('access token', () => {
  it('round-trips a user id and expiry', () => {
    const token = signAccessToken({ userId: 'user_1-a', ttlSeconds: 600 }, SECRET, NOW);
    const result = verifyAccessToken(token, { secret: SECRET, issuer: null }, NOW + 1000);
    expect(result).toEqual({ ok: true, userId: 'user_1-a', expiresAt: NOW / 1000 + 600 });
  });

  it('rejects a wrong secret and a tampered payload', () => {
    const token = signAccessToken({ userId: 'user-1' }, SECRET, NOW);
    expect(verifyAccessToken(token, { secret: randomBytes(32).toString('hex'), issuer: null }, NOW)).toEqual({
      ok: false,
      reason: 'bad_signature',
    });
    const [head, , sig] = token.split('.');
    const forged = `${head}.${b64({ sub: 'victim', exp: NOW / 1000 + 600 })}.${sig}`;
    expect(verifyAccessToken(forged, { secret: SECRET, issuer: null }, NOW)).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('pins HS256 and refuses alg none', () => {
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'user-1', exp: NOW / 1000 + 600 })}.`;
    expect(verifyAccessToken(none, { secret: SECRET, issuer: null }, NOW).ok).toBe(false);
    const none2 = `${b64({ alg: 'none' })}.${b64({ sub: 'user-1', exp: NOW / 1000 + 600 })}.x`;
    expect(verifyAccessToken(none2, { secret: SECRET, issuer: null }, NOW)).toEqual({ ok: false, reason: 'unsupported_alg' });
  });

  it('enforces exp (with 30s skew), nbf, subject format and issuer', () => {
    const token = signAccessToken({ userId: 'user-1', ttlSeconds: 60 }, SECRET, NOW);
    const cfg = { secret: SECRET, issuer: null };
    expect(verifyAccessToken(token, cfg, NOW + 80_000).ok).toBe(true);
    expect(verifyAccessToken(token, cfg, NOW + 100_000)).toEqual({ ok: false, reason: 'expired' });

    const mint = (payload: object) => {
      const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}`;
      return `${head}.${createHmac('sha256', SECRET).update(head).digest('base64url')}`;
    };
    expect(verifyAccessToken(mint({ sub: 'user-1' }), cfg, NOW)).toEqual({ ok: false, reason: 'missing_exp' });
    expect(verifyAccessToken(mint({ sub: 'user-1', exp: NOW / 1000 + 600, nbf: NOW / 1000 + 3600 }), cfg, NOW)).toEqual({
      ok: false,
      reason: 'not_yet_valid',
    });
    expect(verifyAccessToken(mint({ sub: 'bad id!', exp: NOW / 1000 + 600 }), cfg, NOW)).toEqual({
      ok: false,
      reason: 'invalid_subject',
    });
    expect(verifyAccessToken(mint({ sub: 'user-1', exp: NOW / 1000 + 600 }), { ...cfg, issuer: 'voltflow' }, NOW)).toEqual({
      ok: false,
      reason: 'invalid_issuer',
    });
    expect(
      verifyAccessToken(signAccessToken({ userId: 'user-1', issuer: 'voltflow' }, SECRET, NOW), { ...cfg, issuer: 'voltflow' }, NOW).ok,
    ).toBe(true);
  });

  it('rejects malformed input and refuses to sign bad ids or ttl', () => {
    for (const bad of ['', 'a.b', 'a.b.c.d', 'a b.c.d', '....']) {
      expect(verifyAccessToken(bad, { secret: SECRET, issuer: null }, NOW).ok, bad).toBe(false);
    }
    expect(() => signAccessToken({ userId: 'a b' }, SECRET)).toThrow('invalid_user_id');
    expect(() => signAccessToken({ userId: 'ok', ttlSeconds: 0 }, SECRET)).toThrow('invalid_ttl');
    expect(() => signAccessToken({ userId: 'ok', ttlSeconds: 31 * 24 * 3600 }, SECRET)).toThrow('invalid_ttl');
  });
});

describe('auth config', () => {
  it('allows an unset secret outside production but not a short one', () => {
    expect(loadAuthConfig({ NODE_ENV: 'development' })).toEqual({ secret: null, issuer: null });
    expect(() => loadAuthConfig({ VOLTFLOW_AUTH_SECRET: 'short' })).toThrow(AuthConfigError);
    expect(loadAuthConfig({ VOLTFLOW_AUTH_SECRET: SECRET, VOLTFLOW_AUTH_ISSUER: 'voltflow' })).toEqual({
      secret: SECRET,
      issuer: 'voltflow',
    });
  });

  it('requires a secret in production', () => {
    expect(() => loadAuthConfig({ NODE_ENV: 'production' })).toThrow('VOLTFLOW_AUTH_SECRET is required');
  });
});

describe('AuthGuard', () => {
  class Fixture {
    protected() {}
    @Public()
    open() {}
  }

  function context(handler: () => void, headers: AuthenticatedRequest['headers']): { ctx: ExecutionContext; req: AuthenticatedRequest } {
    const req: AuthenticatedRequest = { headers };
    const ctx = {
      getHandler: () => handler,
      getClass: () => Fixture,
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
    return { ctx, req };
  }

  const fixture = new Fixture();
  const guard = (secret: string | null = SECRET) => {
    const g = new AuthGuard(new Reflector(), { secret, issuer: null });
    g.clock = () => NOW;
    return g;
  };

  function statusOf(fn: () => unknown): number | null {
    try {
      fn();
      return null;
    } catch (error) {
      return error instanceof HttpException ? error.getStatus() : -1;
    }
  }

  it('lets @Public handlers through without a token', () => {
    expect(guard().canActivate(context(fixture.open, {}).ctx)).toBe(true);
    expect(guard(null).canActivate(context(fixture.open, {}).ctx)).toBe(true);
  });

  it('answers 401 for a missing or invalid bearer token', () => {
    expect(statusOf(() => guard().canActivate(context(fixture.protected, {}).ctx))).toBe(401);
    expect(statusOf(() => guard().canActivate(context(fixture.protected, { authorization: 'Bearer junk' }).ctx))).toBe(401);
    expect(statusOf(() => guard().canActivate(context(fixture.protected, { authorization: 'Token abc' }).ctx))).toBe(401);
  });

  it('fails closed with 503 when no secret is configured', () => {
    const token = signAccessToken({ userId: 'user-1' }, SECRET, NOW);
    expect(statusOf(() => guard(null).canActivate(context(fixture.protected, { authorization: `Bearer ${token}` }).ctx))).toBe(503);
  });

  it('attaches the verified user id to the request', () => {
    const token = signAccessToken({ userId: 'user-9' }, SECRET, NOW);
    const { ctx, req } = context(fixture.protected, { authorization: `Bearer ${token}` });
    expect(guard().canActivate(ctx)).toBe(true);
    expect(req.user).toEqual({ id: 'user-9' });
  });
});

describe('route metadata', () => {
  const reflector = new Reflector();
  const isPublic = (target: object) => reflector.get<boolean>('voltflow:isPublic', target as never);

  it('marks only health and the Tesla OAuth callbacks public', () => {
    expect(isPublic(HealthController)).toBe(true);
    const proto = TeslaOAuthController.prototype;
    expect(isPublic(proto.callbackGet)).toBe(true);
    expect(isPublic(proto.callbackPost)).toBe(true);
    expect(isPublic(proto.authorize)).toBeUndefined();
  });

  it('starts OAuth for the token user and ignores a userId query', async () => {
    const calls: Array<{ userId: string }> = [];
    const controller = new TeslaOAuthController({
      beginAuthorization: async (input: { userId: string }) => {
        calls.push(input);
        return { ok: true };
      },
    } as never, {} as never);
    // The controller method takes only the authenticated id; there is no query parameter to spoof.
    expect(TeslaOAuthController.prototype.authorize.length).toBe(1);
    await controller.authorize('user-from-token');
    expect(calls).toEqual([{ userId: 'user-from-token' }]);
  });
});
