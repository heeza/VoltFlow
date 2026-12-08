import 'reflect-metadata';
import { randomBytes } from 'crypto';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { signAccessToken } from '../src/modules/auth/access-token';
import { NavBridgeController } from '../src/modules/nav-bridge/nav-bridge.controller';
import { NavBridgeModule } from '../src/modules/nav-bridge/nav-bridge.module';
import { NavBridgeService } from '../src/modules/nav-bridge/nav-bridge.service';

describe('NavBridgeModule wiring', () => {
  const outbound: string[] = [];
  const realFetch = globalThis.fetch;
  const secret = randomBytes(32).toString('hex');

  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.TESLA_FLEET_API_ENABLED = 'false';
    process.env.TELEMETRY_WORKER_ENABLED = 'false';
    process.env.TESLA_PERSISTENCE = 'memory';
    process.env.TESLA_OAUTH_STATE_STORE = 'memory';
    process.env.VOLTFLOW_AUTH_SECRET = secret;
    delete process.env.NAV_SHORT_URL_ENABLED;
    delete process.env.NAV_GEOCODING_ENABLED;
    delete process.env.KAKAO_REST_API_KEY;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      outbound.push(String(input));
      throw new Error('network_disabled_in_test');
    }) as typeof fetch;
  });

  afterAll(() => {
    globalThis.fetch = realFetch;
  });

  it('boots on its own with both live gates closed', async () => {
    const app = await NestFactory.createApplicationContext(NavBridgeModule, { logger: false, abortOnError: false });
    try {
      expect(app.get(NavBridgeController)).toBeInstanceOf(NavBridgeController);
      await expect(app.get(NavBridgeService).share('demo-1', 'https://kko.to/abcDEF123', true)).rejects.toMatchObject({
        code: 'nav_short_url_disabled',
        httpStatus: 503,
      });
    } finally {
      await app.close();
    }
    expect(outbound).toEqual([]);
  });

  it('serves the guarded route from AppModule without any outbound call', async () => {
    const app: INestApplication = await NestFactory.create(AppModule, { logger: ['error'], abortOnError: false });
    configureApp(app);
    await app.listen(0);
    try {
      const address = app.getHttpServer().address();
      const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
      const route = `${base}/api/v1/vehicles/demo-1/nav/share`;
      const post = (body: unknown, authenticated = true) =>
        realFetch(route, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authenticated ? { Authorization: `Bearer ${signAccessToken({ userId: 'user-test-1' }, secret)}` } : {}),
          },
          body: JSON.stringify(body),
        });

      expect((await post({ sharedText: '37.5665, 126.9780' }, false)).status).toBe(401);

      const dry = await post({ sharedText: '37.5665, 126.9780', dryRun: true });
      expect(dry.status).toBe(200);
      expect(dry.headers.get('cache-control')).toBe('no-store');
      expect(await dry.json()).toMatchObject({
        dryRun: true,
        dispatch: null,
        resolvedUrl: null,
        destination: { lat: 37.5665, lng: 126.978 },
      });

      const tooLong = await post({ sharedText: 'x'.repeat(2001) });
      expect(tooLong.status).toBe(400);
      expect(await tooLong.json()).toEqual({ error: 'invalid_shared_text' });

      const gated = await post({ sharedText: 'https://kko.to/abcDEF123' });
      expect(gated.status).toBe(503);
      expect(await gated.json()).toEqual({ error: 'nav_short_url_disabled' });
      expect(outbound).toEqual([]);
    } finally {
      await app.close();
    }
  });
});
