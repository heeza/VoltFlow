import { INestApplication, RequestMethod } from '@nestjs/common';
import { TESLA_PUBLIC_KEY_PATH } from './modules/tesla/tesla.constants';
import { TeslaPublicKeyService } from './modules/tesla/public-key/tesla-public-key.service';

export interface PublicKeyResponse {
  status(code: number): PublicKeyResponse;
  type(value: string): PublicKeyResponse;
  set(name: string, value: string): PublicKeyResponse;
  send(body: unknown): void;
}

export function handleTeslaPublicKey(service: TeslaPublicKeyService, res: PublicKeyResponse): void {
  const loaded = service.load();
  res.set('Cache-Control', loaded.ok ? 'public, max-age=300' : 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  if (!loaded.ok) {
    res.status(503).type('application/json; charset=utf-8').send({ error: loaded.error });
    return;
  }
  res.status(200).type('application/x-pem-file').send(loaded.pem);
}

export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: TESLA_PUBLIC_KEY_PATH.replace(/^\//, ''), method: RequestMethod.GET },
      { path: 'k/:token', method: RequestMethod.GET },
      { path: 'privacy', method: RequestMethod.GET },
      { path: 'terms', method: RequestMethod.GET },
      { path: 'delete-account', method: RequestMethod.GET },
      { path: 'support', method: RequestMethod.GET },
    ],
  });
  app.enableCors();
  const trustProxyHops = parseTrustProxyHops(process.env.TRUST_PROXY_HOPS);
  // Rate limits key on request.ip: behind N proxies Express must take the client from X-Forwarded-For.
  // A hop count, never `true`, so a client cannot choose its own address.
  if (trustProxyHops > 0) (app.getHttpAdapter().getInstance() as { set(key: string, value: number): void }).set('trust proxy', trustProxyHops);
  const publicKeys = app.get(TeslaPublicKeyService);
  const server = app.getHttpAdapter().getInstance() as {
    get(path: string, handler: (req: unknown, res: PublicKeyResponse) => void): void;
  };
  server.get(TESLA_PUBLIC_KEY_PATH, (_req, res) => handleTeslaPublicKey(publicKeys, res));
}

export function parseTrustProxyHops(raw: string | undefined): number {
  if (!raw?.trim()) return 0;
  const hops = Number(raw);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 10');
  return hops;
}
