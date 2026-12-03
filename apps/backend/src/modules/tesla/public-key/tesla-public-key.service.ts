import { createPublicKey } from 'crypto';
import { readFileSync } from 'fs';
import { Inject, Injectable } from '@nestjs/common';
import { TESLA_CONFIG, type TeslaConfig } from '../tesla.tokens';

export class PublicKeyError extends Error {
  constructor(
    readonly code:
      | 'tesla_public_key_not_configured'
      | 'private_key_refused'
      | 'tesla_public_key_invalid'
      | 'public_key_curve_must_be_prime256v1'
      | 'tesla_public_key_unreadable',
  ) {
    super(code);
    this.name = 'PublicKeyError';
  }
}

export type LoadedPublicKey =
  | { ok: true; pem: string }
  | { ok: false; error: PublicKeyError['code'] };

@Injectable()
export class TeslaPublicKeyService {
  constructor(@Inject(TESLA_CONFIG) private readonly config: TeslaConfig) {}

  /**
   * Load the third-party EC P-256 public key. A private key PEM is refused
   * and is never echoed back to the caller.
   */
  load(): LoadedPublicKey {
    try {
      const raw = this.readRaw();
      if (raw == null) return { ok: false, error: 'tesla_public_key_not_configured' };
      return { ok: true, pem: assertTeslaPublicKeyPem(raw) };
    } catch (error) {
      if (error instanceof PublicKeyError) return { ok: false, error: error.code };
      return { ok: false, error: 'tesla_public_key_invalid' };
    }
  }

  private readRaw(): string | null {
    if (this.config.publicKeyPath) {
      try {
        return readFileSync(this.config.publicKeyPath, 'utf8');
      } catch {
        throw new PublicKeyError('tesla_public_key_unreadable');
      }
    }
    return this.config.publicKeyPem;
  }
}

export function assertTeslaPublicKeyPem(raw: string): string {
  const pem = raw.replace(/\\n/g, '\n').trim();
  if (!pem) throw new PublicKeyError('tesla_public_key_not_configured');
  if (pem.length > 8_192) throw new PublicKeyError('tesla_public_key_invalid');
  if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(pem)) {
    throw new PublicKeyError('private_key_refused');
  }

  let key;
  try {
    key = createPublicKey(pem);
  } catch {
    throw new PublicKeyError('tesla_public_key_invalid');
  }
  if (key.type !== 'public' || key.asymmetricKeyType !== 'ec') {
    throw new PublicKeyError('tesla_public_key_invalid');
  }
  const curve = key.asymmetricKeyDetails?.namedCurve;
  if (curve !== 'prime256v1' && curve !== 'P-256') {
    throw new PublicKeyError('public_key_curve_must_be_prime256v1');
  }
  const exported = key.export({ type: 'spki', format: 'pem' });
  return typeof exported === 'string' ? exported : exported.toString('utf8');
}
