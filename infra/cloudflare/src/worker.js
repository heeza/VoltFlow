// voltflow.co.kr: serves the Tesla Fleet API public key over HTTPS.
// The key arrives as the TESLA_PUBLIC_KEY_PEM variable (see deploy.sh).
const KEY_PATH = '/.well-known/appspecific/com.tesla.3p.public-key.pem';
const PEM = /^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]+\n-----END PUBLIC KEY-----$/;

function text(body, status, headers = {}) {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== KEY_PATH && pathname !== '/') return text('Not found\n', 404);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return text('Method not allowed\n', 405, { Allow: 'GET, HEAD' });
    }
    if (pathname === '/') return text('VoltFlow\n', 200);

    // Anything that is not exactly one public key is never sent out.
    const pem = (env.TESLA_PUBLIC_KEY_PEM ?? '').replace(/\r\n/g, '\n').trim();
    if (!PEM.test(pem)) return text('Public key is not configured\n', 503, { 'Cache-Control': 'no-store' });
    return text(`${pem}\n`, 200, {
      'Content-Type': 'application/x-pem-file',
      'Cache-Control': 'public, max-age=300',
    });
  },
};
