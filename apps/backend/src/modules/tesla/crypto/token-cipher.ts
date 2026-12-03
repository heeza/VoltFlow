import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const VERSION = 1;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const AAD = Buffer.from('voltflow-tesla-token-v1');

export class TokenCipherError extends Error {
  constructor(readonly code: 'token_ciphertext_invalid' | 'token_encryption_key_missing' | 'token_encryption_key_invalid') {
    super(code);
    this.name = 'TokenCipherError';
  }
}

export function assertAes256Key(key: Buffer | null): Buffer {
  if (!key) throw new TokenCipherError('token_encryption_key_missing');
  if (key.length !== 32) throw new TokenCipherError('token_encryption_key_invalid');
  return key;
}

/** AES-256-GCM blob: version (1) || iv (12) || tag (16) || ciphertext. */
export function encryptToken(plaintext: string, key: Buffer): Buffer {
  const aesKey = assertAes256Key(key);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', aesKey, iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from([VERSION]), iv, tag, ciphertext]);
}

export function decryptToken(payload: Buffer, key: Buffer): string {
  const aesKey = assertAes256Key(key);
  if (payload.length < 1 + IV_LENGTH + TAG_LENGTH + 1 || payload[0] !== VERSION) {
    throw new TokenCipherError('token_ciphertext_invalid');
  }
  const iv = payload.subarray(1, 1 + IV_LENGTH);
  const tag = payload.subarray(1 + IV_LENGTH, 1 + IV_LENGTH + TAG_LENGTH);
  const ciphertext = payload.subarray(1 + IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAAD(AAD);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new TokenCipherError('token_ciphertext_invalid');
  }
}
