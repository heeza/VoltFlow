import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './src/worker.js';

const SAMPLE_PEM = '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEtestkeydata1234567890==\n-----END PUBLIC KEY-----';

test('serves Tesla public key when valid PEM is configured', async () => {
  const res = await worker.fetch(
    new Request('https://voltflow.co.kr/.well-known/appspecific/com.tesla.3p.public-key.pem'),
    { TESLA_PUBLIC_KEY_PEM: SAMPLE_PEM },
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/x-pem-file');
  assert.equal(await res.text(), `${SAMPLE_PEM}\n`);
});

test('refuses missing or malformed public key with 503', async () => {
  const res = await worker.fetch(
    new Request('https://voltflow.co.kr/.well-known/appspecific/com.tesla.3p.public-key.pem'),
    { TESLA_PUBLIC_KEY_PEM: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----' },
  );
  assert.equal(res.status, 503);
});

test('forwards Tesla OAuth callback preserving query string', async () => {
  const res = await worker.fetch(new Request('https://voltflow.co.kr/auth/callback?code=abc&state=xyz'), {});
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://api.voltflow.co.kr/api/v1/auth/tesla/callback?code=abc&state=xyz');
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('redirects legal paths to the API origin', async () => {
  for (const path of ['/privacy', '/terms', '/delete-account']) {
    const res = await worker.fetch(new Request(`https://voltflow.co.kr${path}`), {});
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), `https://api.voltflow.co.kr${path}`);
  }
});

test('proxies / and /support from API /support when reachable', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(url, 'https://api.voltflow.co.kr/support');
    return new Response('<html><body>VoltFlow 고객 지원 help@example.test</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'" },
    });
  };
  try {
    const res = await worker.fetch(new Request('https://voltflow.co.kr/'), {});
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /text\/html/);
    assert.equal(res.headers.get('content-security-policy'), "default-src 'none'");
    assert.match(await res.text(), /help@example\.test/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('falls back to static HTML support page when API is unreachable and escapes SUPPORT_EMAIL', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('network_down');
  };
  try {
    const res = await worker.fetch(new Request('https://voltflow.co.kr/'), { SUPPORT_EMAIL: 'help+<b>test</b>@voltflow.co.kr' });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /text\/html/);
    const body = await res.text();
    assert.match(body, /VoltFlow<br>고객 지원/);
    assert.match(body, /https:\/\/api\.voltflow\.co\.kr\/privacy/);
    assert.match(body, /https:\/\/api\.voltflow\.co\.kr\/delete-account/);
    assert.ok(!body.includes('<b>test</b>'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects unknown paths with 404 and unsupported methods with 405', async () => {
  const notFound = await worker.fetch(new Request('https://voltflow.co.kr/unknown'), {});
  assert.equal(notFound.status, 404);
  const badMethod = await worker.fetch(new Request('https://voltflow.co.kr/', { method: 'POST' }), {});
  assert.equal(badMethod.status, 405);
});
