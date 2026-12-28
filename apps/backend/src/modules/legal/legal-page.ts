import { createHash } from 'node:crypto';
import { isDraft, type LegalConfig } from './legal.config';
import { LEGAL_FONT_WOFF2 } from './legal-font';

export interface LegalSection { id: string; title: string; body: string }
/** Builds the text from operator details that are already safe to put in HTML. */
export type LegalText = (it: LegalConfig) => { title: string; lead: string; sections: LegalSection[]; /** False: the page has no effective date. */ dated?: boolean };

const BLANKS: Partial<Record<keyof LegalConfig, string>> = {
  operator: '운영자 이름', address: '주소', phone: '전화번호', email: '이메일', officer: '책임자 이름',
  hosting: '서버를 빌리는 회사와 나라', effectiveDate: '시행일',
};

const STYLE = `
@font-face {
  font-family: "VoltFlow Sans"; font-weight: 400 1000; font-display: swap;
  src: url(data:font/woff2;base64,${LEGAL_FONT_WOFF2}) format("woff2");
}
:root {
  color-scheme: light dark;
  --floor: #f4f7f6; --ink: #10231c; --sub: #4c5f57; --rule: #cbd5d1; --mark: #ffe58a; --on-mark: #10231c;
}
@media (prefers-color-scheme: dark) {
  :root { --floor: #121b18; --ink: #eef4f1; --sub: #9db0a8; --rule: #33423d; --mark: #5c4a0d; --on-mark: #fff3c9; }
}
* { box-sizing: border-box; margin: 0; }
html { scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
body {
  background: var(--floor); color: var(--ink); font-size: 16px; line-height: 1.7; font-weight: 450;
  font-family: "VoltFlow Sans", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
  word-break: keep-all; overflow-wrap: anywhere; -webkit-font-smoothing: antialiased;
}
.wrap { max-width: 720px; margin: 0 auto; padding: 0 24px; }
.draft { background: var(--mark); color: var(--on-mark); padding: 12px 0; font-weight: 600; font-size: 15px; line-height: 1.5; }

/* The end of a painted parking bay, seen from above, with the title lettered on the floor. */
header { padding: 0 24px; }
.bay {
  max-width: 720px; margin: 0 auto; padding: clamp(64px, 16vw, 120px) clamp(20px, 5vw, 36px) clamp(20px, 4vw, 30px);
  color: #ffffff; border: solid #ffffff; border-width: 0 8px 8px; outline: 1px solid var(--rule);
  background: linear-gradient(100deg, #008a5a, #007a50 55%, #006d47);
}
h1 { font-size: clamp(44px, 13vw, 88px); line-height: 1.02; letter-spacing: -0.05em; font-weight: 900; white-space: pre-line; margin-left: -0.04em; }
.lead { font-size: 19px; line-height: 1.6; font-weight: 600; margin-top: 32px; }
.date { color: var(--sub); margin-top: 10px; }
nav { margin-top: 28px; border-top: 1px solid var(--rule); }
nav a { display: block; padding: 11px 0; border-bottom: 1px solid var(--rule); font-weight: 600; text-decoration: none; }
section { margin-top: 56px; scroll-margin-top: 20px; }
h2 { font-size: 25px; line-height: 1.3; letter-spacing: -0.03em; font-weight: 800; margin-bottom: 14px; }
p + p, p + ul, ul + p, ol + p, dl + p, dl + ul, p + dl { margin-top: 14px; }
ul, ol { padding-left: 1.15em; }
li + li { margin-top: 8px; }
li::marker { color: var(--sub); }
b { font-weight: 700; }
a { color: inherit; text-underline-offset: 3px; }
a:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
dl { border-top: 1px solid var(--rule); }
dl div { padding: 13px 0; border-bottom: 1px solid var(--rule); }
dt { font-weight: 700; }
dd + dd { color: var(--sub); }
mark { background: var(--mark); color: var(--on-mark); padding: 1px 5px; border-radius: 4px; }
footer { margin: 72px 0 48px; padding-top: 16px; border-top: 1px solid var(--rule); color: var(--sub); }
@media (min-width: 640px) {
  nav { columns: 2; column-gap: 32px; }
  nav a { break-inside: avoid; }
  dl div { display: grid; grid-template-columns: 190px 1fr; column-gap: 24px; }
  dd { grid-column: 2; }
}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
@media print { nav, .draft { display: none; } .bay { color: #000000; background: none; } }
`;

export function legalPage(text: LegalText, config: LegalConfig, other: { path: string; label: string }): string {
  const { title, lead, sections, dated = true } = text(forHtml(config));
  const name = title.replace('\n', ' ');
  const [year, month, day] = config.effectiveDate.split('-').map(Number);
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no">
${isDraft(config) ? '<meta name="robots" content="noindex">\n' : ''}<title>VoltFlow ${name}</title>
<style>${STYLE}</style>
</head>
<body>
${isDraft(config) ? '<div class="draft"><p class="wrap">아직 시행하지 않는 초안입니다. 색칠한 곳을 채워야 합니다.</p></div>\n' : ''}<header><div class="bay"><h1>${title}</h1></div></header>
<main class="wrap">
<p class="lead">${lead}</p>
${dated ? `<p class="date">${year ? `${year}년 ${month}월 ${day}일부터 시행합니다.` : `${forHtml(config).effectiveDate}부터 시행합니다.`}</p>\n` : ''}<nav aria-label="차례">${sections.map(({ id, title: heading }) => `<a href="#${id}">${heading}</a>`).join('')}</nav>
${sections.map(({ id, title: heading, body }) => `<section id="${id}"><h2>${heading}</h2>\n${body}</section>`).join('\n')}
</main>
<footer class="wrap"><a href="${other.path}">${other.label}</a></footer>
</body>
</html>`;
}

/** No script and nothing from another site. */
export const LEGAL_PAGE_CSP = [
  "default-src 'none'", `style-src 'sha256-${createHash('sha256').update(STYLE).digest('base64')}'`, 'font-src data:',
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

function forHtml(config: LegalConfig): LegalConfig {
  const entries = Object.entries(config) as [keyof LegalConfig, string][];
  return Object.fromEntries(entries.map(([key, value]) => {
    const blank = BLANKS[key];
    return [key, value ? escapeHtml(value) : blank ? `<mark>${blank}</mark>` : ''];
  })) as unknown as LegalConfig;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
