import { createHash } from 'crypto';
import { WAKING_TEMP_KEY_SCOPES } from './temp-keys.repository';

/**
 * The page behind a shared temporary key link (`/k/<token>`). It holds no key data: the script reads the
 * token from its own address and calls the public API, so the same HTML is served for every link and a
 * messenger's link preview learns nothing about the car.
 */
const STYLE = `
:root {
  color-scheme: light dark;
  --bg: #f3f6fa; --card: #ffffff; --line: #d5dce7; --text: #0e1626; --muted: #55627a;
  --accent: #0369a1; --on-accent: #ffffff; --ok: #15803d; --bad: #b91c1c;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #080b12; --card: #151c2c; --line: #2a3650; --text: #f3f6fc; --muted: #9aa8c2;
    --accent: #38bdf8; --on-accent: #06202e; --ok: #4ade80; --bad: #f87171;
  }
}
* { box-sizing: border-box; margin: 0; }
[hidden] { display: none !important; }
body {
  min-height: 100dvh; background: var(--bg); color: var(--text); line-height: 1.5;
  font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", Pretendard, "Noto Sans KR", sans-serif;
  word-break: keep-all; overflow-wrap: anywhere;
}
main {
  max-width: 440px; min-height: 100dvh; margin: 0 auto; display: flex; flex-direction: column; gap: 24px;
  padding: max(28px, env(safe-area-inset-top)) 20px max(20px, env(safe-area-inset-bottom));
}
h1 { font-size: 28px; line-height: 1.25; letter-spacing: -0.02em; }
.muted { color: var(--muted); }
#label { margin-bottom: 4px; }
#expiry { margin-top: 8px; font-variant-numeric: tabular-nums; }
#keys { margin: 28px 0 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
button {
  min-height: 72px; padding: 12px; border: 1px solid var(--line); border-radius: 16px; cursor: pointer;
  background: var(--card); color: var(--text); font: inherit; font-size: 17px; font-weight: 600;
  touch-action: manipulation;
}
button.door { min-height: 112px; font-size: 20px; }
button.wide { grid-column: 1 / -1; }
button.main { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
button:active { transform: scale(0.98); }
button:disabled { opacity: 0.5; cursor: default; transform: none; }
button.busy { opacity: 1; }
button:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
#closed-text { margin: 12px 0 24px; }
#status { min-height: 48px; font-weight: 600; }
#status.ok { color: var(--ok); }
#status.bad { color: var(--bad); }
footer { margin-top: auto; font-size: 14px; }
@media (prefers-reduced-motion: reduce) { button:active { transform: none; } }
`;

// Plain browser JavaScript. Values from the API are only ever written with textContent.
const SCRIPT = `
(function () {
  'use strict';
  var api = '/api/v1/public/temp-keys/' + encodeURIComponent(location.pathname.split('/')[2] || '');
  var COMMANDS = [
    { id: 'unlock', label: '문 열기', done: '문 잠금을 풀었습니다.', door: true },
    { id: 'lock', label: '문 잠그기', done: '문을 잠갔습니다.', door: true },
    { id: 'trunk', label: '트렁크 여닫기', done: '트렁크를 작동했습니다.' },
    { id: 'frunk', label: '앞 트렁크 열기', done: '앞 트렁크를 열었습니다.' },
    { id: 'flash_lights', label: '라이트 깜빡이기', done: '라이트를 깜빡였습니다.' },
    { id: 'honk', label: '경적 울리기', done: '경적을 울렸습니다.' }
  ];
  // Same set as WAKING_TEMP_KEY_SCOPES: honking and flashing never wake the car.
  var WAKING = ${JSON.stringify(Object.fromEntries([...WAKING_TEMP_KEY_SCOPES].map((scope) => [scope, true])))};
  var ASK_OWNER = '지금은 이 키로 차를 조작할 수 없습니다. 키를 보낸 분에게 알려 주세요.';
  var FAILURES = {
    vehicle_asleep: '차가 절전 중이라 실행되지 않았습니다. 잠시 후 다시 눌러 주세요.',
    vehicle_wake_failed: '차가 응답하지 않습니다. 잠시 후 다시 눌러 주세요.',
    tesla_rejected: '차가 요청을 거절했습니다. 차 상태를 확인하고 다시 눌러 주세요.',
    tesla_request_failed: '실행됐는지 확인하지 못했습니다. 차를 직접 확인해 주세요.',
    live_tesla_api_disabled: ASK_OWNER, vehicle_ref_not_stored: ASK_OWNER, tesla_token_expired: ASK_OWNER
  };
  var $ = function (id) { return document.getElementById(id); };
  var expiresAt = 0, timer = 0, busy = false, canWake = false;

  function show(view) {
    ['loading', 'key', 'closed'].forEach(function (id) { $(id).hidden = id !== view; });
  }
  function close(title, text, canRetry) {
    clearInterval(timer);
    $('closed-title').textContent = title;
    $('closed-text').textContent = text;
    $('retry').hidden = !canRetry;
    show('closed');
  }
  function ended() {
    close('사용할 수 없는 키입니다', '기간이 끝났거나 회수된 키입니다. 계속 필요하면 키를 보낸 분에게 새 링크를 요청하세요.', false);
  }
  function say(text, kind) {
    $('status').textContent = text;
    $('status').className = kind || '';
  }

  function tick() {
    var left = Math.ceil((expiresAt - Date.now()) / 60000);
    if (left <= 0) { if (!busy) ended(); return; }
    var days = Math.floor(left / 1440), hours = Math.floor(left % 1440 / 60), minutes = left % 60;
    var parts = [];
    if (days) parts.push(days + '일');
    if (hours) parts.push(hours + '시간');
    if (minutes && !days) parts.push(minutes + '분');
    var until = new Date(expiresAt).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    $('expiry').textContent = until + '까지 (' + parts.join(' ') + ' 남음)';
  }

  function render(key) {
    $('car').textContent = key.vehicle_display_name || '테슬라 차량';
    $('label').textContent = key.label || '임시 키';
    var allowed = COMMANDS.filter(function (command) { return key.scopes.indexOf(command.id) !== -1; });
    canWake = allowed.some(function (command) { return WAKING[command.id]; });
    var doors = allowed.filter(function (command) { return command.door; }).length;
    $('keys').textContent = '';
    allowed.forEach(function (command, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = command.label;
      if (command.door) button.classList.add('door');
      if (index === 0) button.classList.add('main');
      var group = command.door ? doors : allowed.length - doors;
      var place = command.door ? index : index - doors;
      if (group % 2 === 1 && place === group - 1) button.classList.add('wide');
      button.addEventListener('click', function () { send(command, button); });
      $('keys').appendChild(button);
    });
    expiresAt = Date.parse(key.expires_at);
    show('key');
    clearInterval(timer);
    timer = setInterval(tick, 10000);
    tick();
  }

  function load() {
    show('loading');
    fetch(api, { cache: 'no-store' }).then(function (response) {
      if (response.status === 404) return ended();
      if (response.status === 429) return close('잠시 기다려 주세요', '요청이 많습니다. 1분 뒤에 다시 시도해 주세요.', true);
      if (!response.ok) throw new Error();
      return response.json().then(render);
    }).catch(function () {
      close('키를 불러오지 못했습니다', '인터넷 연결을 확인하고 다시 시도해 주세요.', true);
    });
  }

  function send(command, button) {
    if (busy) return;
    busy = true;
    var buttons = Array.prototype.slice.call($('keys').children);
    buttons.forEach(function (item) { item.disabled = true; });
    button.classList.add('busy');
    say('차에 보내는 중입니다.');
    var slow = setTimeout(function () { say('아직 보내는 중입니다. 차가 절전 중이면 조금 더 걸립니다.'); }, 4000);
    fetch(api + '/command', {
      method: 'POST', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: command.id })
    }).then(function (response) {
      if (response.status === 404) return ended();
      if (response.status === 429) return say('너무 자주 눌렀습니다. 1분 뒤에 다시 눌러 주세요.', 'bad');
      if (!response.ok) return say(ASK_OWNER, 'bad');
      return response.json().then(function (result) {
        if (result.accepted) say(command.done, 'ok');
        else if (result.reason === 'vehicle_asleep' && canWake && !WAKING[command.id]) {
          say('차가 절전 중이라 실행되지 않았습니다. 문이나 트렁크를 먼저 조작하면 차가 깨어납니다.', 'bad');
        } else say(FAILURES[result.reason] || FAILURES.tesla_rejected, 'bad');
      });
    }).catch(function () {
      say('연결이 끊겨 실행됐는지 확인하지 못했습니다. 차를 직접 확인해 주세요.', 'bad');
    }).then(function () {
      clearTimeout(slow);
      busy = false;
      button.classList.remove('busy');
      buttons.forEach(function (item) { item.disabled = false; });
      if (!$('key').hidden) tick();
    });
  }

  $('retry').addEventListener('click', load);
  load();
})();
`;

export const TEMP_KEY_PAGE_HTML = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="format-detection" content="telephone=no">
<meta property="og:title" content="VoltFlow 임시 키">
<meta property="og:description" content="링크를 열면 허용된 기능을 쓸 수 있습니다. 다른 사람에게 전달하지 마세요.">
<title>VoltFlow 임시 키</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<p id="loading" class="muted" role="status">키를 확인하는 중입니다.</p>
<section id="key" hidden>
<p id="label" class="muted"></p>
<h1 id="car"></h1>
<p id="expiry" class="muted"></p>
<div id="keys"></div>
<p id="status" role="status"></p>
</section>
<section id="closed" hidden>
<h1 id="closed-title"></h1>
<p id="closed-text" class="muted"></p>
<button id="retry" type="button">다시 시도</button>
</section>
<noscript>이 키를 쓰려면 브라우저에서 JavaScript를 켜 주세요.</noscript>
<footer class="muted">이 링크가 곧 차 키입니다. 다른 사람에게 전달하지 마세요. 사용 기록은 차 주인에게 보입니다.</footer>
</main>
<script>${SCRIPT}</script>
</body>
</html>`;

const hash = (source: string) => `'sha256-${createHash('sha256').update(source).digest('base64')}'`;

/** Only this page's own style and script run, it talks only to this API, and no site can frame its buttons. */
export const TEMP_KEY_PAGE_CSP = [
  "default-src 'none'", `style-src ${hash(STYLE)}`, `script-src ${hash(SCRIPT)}`, "connect-src 'self'",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');
