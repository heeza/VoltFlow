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
    exclude: [{ path: TESLA_PUBLIC_KEY_PATH.replace(/^\//, ''), method: RequestMethod.GET }],
  });
  app.enableCors();
  const publicKeys = app.get(TeslaPublicKeyService);
  const server = app.getHttpAdapter().getInstance() as {
    get(path: string, handler: (req: unknown, res: PublicKeyResponse) => void): void;
  };
  server.get(TESLA_PUBLIC_KEY_PATH, (_req, res) => handleTeslaPublicKey(publicKeys, res));
}
