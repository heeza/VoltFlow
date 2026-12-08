import { record } from './provider-http';

export function parseCompactJws(token: string) {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) {
    throw new Error('invalid_jws');
  }
  const [head, body, signature] = parts;
  const header = record(JSON.parse(Buffer.from(head, 'base64url').toString('utf8')));
  if ('crit' in header || 'b64' in header) throw new Error('unsupported_jws_header');
  return {
    header,
    claims: record(JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))),
    signed: Buffer.from(`${head}.${body}`),
    signature: Buffer.from(signature, 'base64url'),
  };
}
