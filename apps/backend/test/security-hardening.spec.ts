import { describe, expect, it } from 'vitest';
import { parseTrustProxyHops } from '../src/bootstrap';
import { errorCode } from '../src/modules/common/log-error';

describe('security hardening helpers', () => {
  it('accepts only a bounded proxy hop count', () => {
    expect(parseTrustProxyHops(undefined)).toBe(0);
    expect(parseTrustProxyHops('2')).toBe(2);
    expect(() => parseTrustProxyHops('true')).toThrow('TRUST_PROXY_HOPS');
    expect(() => parseTrustProxyHops('-1')).toThrow('TRUST_PROXY_HOPS');
  });

  it('logs a code and never the driver message', () => {
    expect(errorCode(Object.assign(new Error('duplicate key (vin)=(5YJ3...)'), { code: '23505' }))).toBe('23505');
    expect(errorCode(new Error('redis_url_missing'))).toBe('redis_url_missing');
    expect(errorCode(new Error('Key (email)=(a@b.c) already exists'))).toBe('Error');
    expect(errorCode('boom')).toBe('unknown_error');
  });
});
