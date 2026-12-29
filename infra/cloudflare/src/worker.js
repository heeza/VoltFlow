// voltflow.co.kr: serves the Tesla Fleet API public key, passes Tesla OAuth callback to the API,
// and serves the VoltFlow support page (proxied from the API with a static HTML fallback).
// The key arrives as the TESLA_PUBLIC_KEY_PEM variable (see deploy.sh).
const KEY_PATH = '/.well-known/appspecific/com.tesla.3p.public-key.pem';
// Tesla rejected the API's own callback address in its app form, so the registered redirect URI is
// https://voltflow.co.kr/auth/callback. The API must send that same URI as TESLA_REDIRECT_URI.
const CALLBACK_PATH = '/auth/callback';
const DEFAULT_API_ORIGIN = 'https://api.voltflow.co.kr';
const LEGAL_PATHS = new Set(['/privacy', '/terms', '/delete-account']);
const SUPPORT_PATHS = new Set(['/', '/support']);
const PEM = /^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]+\n-----END PUBLIC KEY-----$/;
const FALLBACK_CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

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

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function fallbackSupportHtml(apiOrigin, supportEmail) {
  const safeEmail = typeof supportEmail === 'string' && supportEmail.trim() ? escapeHtml(supportEmail.trim()) : '';
  const contactLine = safeEmail
    ? `<p>문의 이메일: <b><a href="mailto:${safeEmail}">${safeEmail}</a></b></p>`
    : `<p>문의처와 상세 안내는 <a href="${apiOrigin}/support">고객 지원 페이지</a>에서 확인할 수 있습니다.</p>`;
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>VoltFlow 고객 지원</title>
<style>
:root{color-scheme:light dark;--bg:#f4f7f6;--ink:#10231c;--sub:#4c5f57;--rule:#cbd5d1}
@media(prefers-color-scheme:dark){:root{--bg:#121b18;--ink:#eef4f1;--sub:#9db0a8;--rule:#33423d}}
*{box-sizing:border-box;margin:0}
body{background:var(--bg);color:var(--ink);font:16px/1.7 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;word-break:keep-all}
.wrap{max-width:720px;margin:0 auto;padding:0 24px}
header{padding:0 24px}
.bay{max-width:720px;margin:0 auto;padding:72px 28px 24px;color:#fff;border:solid #fff;border-width:0 8px 8px;outline:1px solid var(--rule);background:linear-gradient(100deg,#008a5a,#007a50 55%,#006d47)}
h1{font-size:clamp(40px,10vw,72px);line-height:1.05;letter-spacing:-0.04em;font-weight:900}
main{padding:32px 0 48px}
h2{font-size:22px;margin:32px 0 12px}
p+p,p+ul{margin-top:12px}
ul{padding-left:1.2em}
li+li{margin-top:8px}
a{color:inherit;text-underline-offset:3px}
footer{margin-top:48px;padding-top:16px;border-top:1px solid var(--rule);color:var(--sub);font-size:14px}
</style>
</head>
<body>
<header><div class="bay"><h1>VoltFlow<br>고객 지원</h1></div></header>
<main class="wrap">
<p>테슬라 오너를 위한 충전비 정산·주행 기록 앱 VoltFlow의 지원 페이지입니다.</p>
<section>
<h2>문의하기</h2>
${contactLine}
</section>
<section>
<h2>안내 및 약관</h2>
<ul>
<li><a href="${apiOrigin}/privacy">개인정보 처리방침</a></li>
<li><a href="${apiOrigin}/terms">이용약관</a></li>
<li><a href="${apiOrigin}/delete-account">계정 지우기 안내</a></li>
</ul>
</section>
<footer>VoltFlow는 Tesla, Inc.가 만들거나 보증한 앱이 아닙니다.</footer>
</main>
</body>
</html>`;
}

async function serveSupport(request, env, apiOrigin) {
  try {
    const upstream = await fetch(`${apiOrigin}/support`, {
      method: 'GET',
      headers: { Accept: 'text/html' },
      signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(4000) : undefined,
    });
    const contentType = upstream.headers.get('content-type') ?? '';
    if (upstream.status === 200 && contentType.includes('text/html')) {
      const headers = {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': upstream.headers.get('cache-control') ?? 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      };
      const csp = upstream.headers.get('content-security-policy');
      if (csp) headers['Content-Security-Policy'] = csp;
      return new Response(request.method === 'HEAD' ? null : await upstream.text(), { status: 200, headers });
    }
  } catch {
    // Fall back to the static support page when the API is restarting or not deployed yet.
  }
  return new Response(request.method === 'HEAD' ? null : fallbackSupportHtml(apiOrigin, env?.SUPPORT_EMAIL), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': FALLBACK_CSP,
    },
  });
}

export default {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    const known = pathname === KEY_PATH || pathname === CALLBACK_PATH || SUPPORT_PATHS.has(pathname) || LEGAL_PATHS.has(pathname);
    if (!known) return text('Not found\n', 404);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return text('Method not allowed\n', 405, { Allow: 'GET, HEAD' });
    }

    const apiOrigin = (env?.API_ORIGIN || DEFAULT_API_ORIGIN).replace(/\/+$/, '');

    if (SUPPORT_PATHS.has(pathname)) {
      return serveSupport(request, env, apiOrigin);
    }

    if (LEGAL_PATHS.has(pathname)) {
      return text('', 302, {
        Location: `${apiOrigin}${pathname}`,
        'Cache-Control': 'public, max-age=300',
        'Referrer-Policy': 'no-referrer',
      });
    }

    if (pathname === CALLBACK_PATH) {
      return text('', 302, {
        Location: `${apiOrigin}/api/v1/auth/tesla/callback${search}`,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      });
    }

    // Anything that is not exactly one public key is never sent out.
    const pem = (env?.TESLA_PUBLIC_KEY_PEM ?? '').replace(/\r\n/g, '\n').trim();
    if (!PEM.test(pem)) return text('Public key is not configured\n', 503, { 'Cache-Control': 'no-store' });
    return text(`${pem}\n`, 200, {
      'Content-Type': 'application/x-pem-file',
      'Cache-Control': 'public, max-age=300',
    });
  },
};
