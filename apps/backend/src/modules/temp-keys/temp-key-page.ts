import { createHash } from 'crypto';
import { LANGUAGES, type Language } from '../common/language';
import { TEMP_KEY_CAR_SVG } from './temp-key-car';
import { TEMP_KEY_FONT_WOFF2 } from './temp-key-font';
import { TEMP_KEY_WORDS } from './temp-key-words';
import { WAKING_TEMP_KEY_SCOPES } from './temp-keys.repository';

/**
 * The page behind a shared temporary key link (`/k/<token>`). It holds no key data: the script reads the
 * token from its own address and calls the public API, so the same HTML is served for every link in one language and a
 * messenger's link preview learns nothing about the car.
 */
const STYLE = `
@font-face {
  font-family: "VoltFlow Sans"; font-weight: 400 1000; font-display: block;
  src: url(data:font/woff2;base64,${TEMP_KEY_FONT_WOFF2}) format("woff2");
}
:root {
  color-scheme: light dark;
  --system: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
  --floor: #e4e9e7; --panel: #ffffff; --line: #ffffff; --ink: #10231c; --sub: #4c5f57; --bad: #b3301f;
  --yellow: #ffc91f; --on-yellow: #10231c;
}
@media (prefers-color-scheme: dark) {
  :root { --floor: #121b18; --panel: #24302c; --line: #c3ceca; --ink: #eef4f1; --sub: #9db0a8; --bad: #ff8a78; }
}
* { box-sizing: border-box; margin: 0; }
/* Only Korean keeps its words whole between spaces. Long European words need smaller buttons. */
:lang(ja), :lang(zh) { word-break: normal; }
html:not(:lang(ko)):not(:lang(ja)):not(:lang(zh)) #keys button { font-size: 14px; hyphens: auto; }
html:not(:lang(ko)):not(:lang(ja)):not(:lang(zh)) h1 { font-size: 38px; }
[hidden] { display: none !important; }
body {
  min-height: 100dvh; background: var(--floor); color: var(--ink); line-height: 1.45; font-weight: 600; font-size: 15px;
  font-family: "VoltFlow Sans", var(--system); word-break: keep-all; overflow-wrap: anywhere;
  -webkit-font-smoothing: antialiased; -webkit-tap-highlight-color: transparent;
}
main {
  max-width: 440px; min-height: 100dvh; margin: 0 auto; display: flex; flex-direction: column;
  padding: max(24px, env(safe-area-inset-top)) 24px max(20px, env(safe-area-inset-bottom));
}
h1 { font-size: min(12.4vw, 52px); line-height: 1.12; letter-spacing: -0.05em; font-weight: 900; margin-left: -2px; }
#closed-title { font-size: 34px; letter-spacing: -0.04em; font-weight: 800; }
#who { font-family: var(--system); margin-bottom: 6px; }
#label, #expiry, #closed-text, footer { color: var(--sub); }
#expiry { margin-top: 6px; }
#closed-text { margin-top: 10px; }

/* A painted EV parking bay. The lights are off until the key has been checked, and the bay is empty when it has ended. */
#bay {
  position: relative; width: min(100%, calc((100dvh - 352px) * 0.6), 330px); min-width: 230px; aspect-ratio: 0.6; margin: 20px auto 0;
  border: 7px solid var(--line); border-top: 0; background: linear-gradient(100deg, #00a06a, #00915f 45%, #00805a);
  transition: filter 0.5s ease-out;
}
#bay::before {
  content: ""; position: absolute; inset: 0; filter: blur(5px);
  background: linear-gradient(90deg, transparent 6%, #ffffff38 13%, transparent 22%, transparent 76%, #ffffff2e 85%, transparent 93%);
}
#bay.dark { filter: brightness(0.34) saturate(0.8); }
#bay.empty .car, #bay.empty #keys { display: none; }
.stop {
  position: absolute; bottom: 1.4%; width: 26%; height: 11px; border-radius: 3px;
  background: repeating-linear-gradient(115deg, #ffc91f 0 13px, #1b2622 13px 24px);
}
.stop.left { left: 9%; }
.stop.right { right: 9%; }
.car { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; }
#bay.done .tail { animation: blink 0.36s steps(1) 3; }
@keyframes blink { 0% { stroke: #ff8a3c; stroke-width: 9; } 50% { stroke: #c5311f; stroke-width: 4; } }

button {
  border: 0; border-radius: 12px; padding: 4px; cursor: pointer; background: transparent; color: #10231c;
  font: inherit; font-weight: 800; font-size: 16px; line-height: 1.2; touch-action: manipulation;
}
#keys button { position: absolute; left: 50%; width: 31.5%; transform: translateX(-50%); }
#keys .frunk { top: 8.5%; height: 18%; width: 38%; }
#keys .unlock { top: 41%; height: 14.5%; background: var(--yellow); color: var(--on-yellow); }
#keys .lock { top: 57.5%; height: 13.5%; color: #ffffff; box-shadow: inset 0 0 0 2px #ffffff8c; }
#keys .trunk { top: 82%; height: 10%; width: 40%; font-size: 15px; }
#more { display: flex; gap: 10px; margin-top: 16px; }
#more:empty { display: none; }
#more button, #retry { flex: 1; min-height: 56px; background: var(--panel); color: var(--ink); font-weight: 700; font-size: 15px; }
#retry { width: 100%; margin-top: 20px; background: var(--yellow); color: var(--on-yellow); font-weight: 800; font-size: 17px; }
button:active { opacity: 0.7; }
button:disabled { cursor: default; opacity: 0.55; }
button.busy { opacity: 1; animation: wait 0.9s ease-in-out infinite alternate; }
@keyframes wait { to { opacity: 0.45; } }
button:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
#keys button:focus-visible { outline-color: #ffffff; box-shadow: 0 0 0 3px #10231c; }
#status { min-height: 44px; margin-top: 14px; text-align: center; font-weight: 700; }
#status.bad { color: var(--bad); }
footer a { color: inherit; }
footer { margin-top: auto; padding-top: 8px; font-size: 13px; text-align: center; }
@media (prefers-reduced-motion: reduce) { #bay { transition: none; } #bay.done .tail, button.busy { animation: none; } }
`;

// Plain browser JavaScript. Values from the API are only ever written with textContent.
const SCRIPT = `
(function () {
  'use strict';
  var words = JSON.parse(document.getElementById('words').textContent), language = document.documentElement.lang;
  var api = '/api/v1/public/temp-keys/' + encodeURIComponent(location.pathname.split('/')[2] || '');
  var COMMANDS = [
    { id: 'unlock', label: words.unlock, done: words.unlocked, onCar: true },
    { id: 'lock', label: words.lock, done: words.locked, onCar: true },
    { id: 'trunk', label: words.trunk, done: words.trunkDone, onCar: true },
    { id: 'frunk', label: words.frunk, done: words.frunkDone, onCar: true },
    { id: 'flash_lights', label: words.flash, done: words.flashed },
    { id: 'honk', label: words.honk, done: words.honked }
  ];
  // Same set as WAKING_TEMP_KEY_SCOPES: honking and flashing never wake the car.
  var WAKING = ${JSON.stringify(Object.fromEntries([...WAKING_TEMP_KEY_SCOPES].map((scope) => [scope, true])))};
  var FAILURES = {
    vehicle_asleep: words.asleep,
    vehicle_wake_failed: words.silent,
    tesla_rejected: words.rejected,
    tesla_request_failed: words.unknown,
    live_tesla_api_disabled: words.askOwner, vehicle_ref_not_stored: words.askOwner, tesla_token_expired: words.askOwner
  };
  var $ = function (id) { return document.getElementById(id); };
  var expiresAt = 0, timer = 0, busy = false, canWake = false;

  function show(view) {
    ['loading', 'key', 'closed', 'actions'].forEach(function (id) {
      $(id).hidden = id !== view && !(id === 'actions' && view === 'key');
    });
    $('bay').className = view === 'key' ? '' : view === 'closed' ? 'dark empty' : 'dark';
  }
  function close(title, text, canRetry) {
    clearInterval(timer);
    $('closed-title').textContent = title;
    $('closed-text').textContent = text;
    $('retry').hidden = !canRetry;
    show('closed');
  }
  function ended() {
    close(words.endedTitle, words.endedText, false);
  }
  function say(text, kind) {
    $('status').textContent = text;
    $('status').className = kind || '';
    $('status').scrollIntoView({ block: 'nearest' }); // Short screens: the answer is below the car.
  }

  function amount(number, unit) {
    return new Intl.NumberFormat(language, { style: 'unit', unit: unit, unitDisplay: 'short' }).format(number);
  }
  function tick() {
    var left = Math.ceil((expiresAt - Date.now()) / 60000);
    if (left <= 0) { if (!busy) ended(); return; }
    var days = Math.floor(left / 1440), hours = Math.floor(left % 1440 / 60), minutes = left % 60;
    var parts = [];
    if (days) parts.push(amount(days, 'day'));
    if (hours) parts.push(amount(hours, 'hour'));
    if (minutes && !days) parts.push(amount(minutes, 'minute'));
    var until = new Date(expiresAt).toLocaleString(language, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    $('left').textContent = words.left.replace('{time}', parts.join(' '));
    $('expiry').textContent = words.until.replace('{time}', until);
  }

  function render(key) {
    $('car').textContent = key.vehicle_display_name || words.car;
    $('label').textContent = key.label || words.key;
    var allowed = COMMANDS.filter(function (command) { return key.scopes.indexOf(command.id) !== -1; });
    canWake = allowed.some(function (command) { return WAKING[command.id]; });
    $('keys').textContent = '';
    $('more').textContent = '';
    allowed.forEach(function (command) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = command.label;
      button.className = command.id;
      button.addEventListener('click', function () { send(command, button); });
      $(command.onCar ? 'keys' : 'more').appendChild(button);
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
      if (response.status === 429) return close(words.waitTitle, words.waitText, true);
      if (!response.ok) throw new Error();
      return response.json().then(render);
    }).catch(function () {
      close(words.failedTitle, words.failedText, true);
    });
  }

  function send(command, button) {
    if (busy) return;
    busy = true;
    var buttons = Array.prototype.slice.call(document.querySelectorAll('#keys button, #more button'));
    $('bay').classList.remove('done');
    buttons.forEach(function (item) { item.disabled = true; });
    button.classList.add('busy');
    say(words.sending);
    var slow = setTimeout(function () { say(words.slow); }, 4000);
    fetch(api + '/command', {
      method: 'POST', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: command.id })
    }).then(function (response) {
      if (response.status === 404) return ended();
      if (response.status === 429) return say(words.tooOften, 'bad');
      if (!response.ok) return say(words.askOwner, 'bad');
      return response.json().then(function (result) {
        if (result.accepted) {
          say(command.done);
          $('bay').classList.add('done');
        }
        else if (result.reason === 'vehicle_asleep' && canWake && !WAKING[command.id]) {
          say(words.wakeFirst, 'bad');
        } else say(FAILURES[result.reason] || FAILURES.tesla_rejected, 'bad');
      });
    }).catch(function () {
      say(words.lost, 'bad');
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

function page(language: Language): string {
  const words = TEMP_KEY_WORDS[language];
  return `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="format-detection" content="telephone=no">
<meta property="og:title" content="${words.title}">
<meta property="og:description" content="${words.description}">
<title>${words.title}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<p id="loading" role="status">${words.loading}</p>
<section id="key" hidden>
<p id="who"><strong id="car"></strong> <span id="label"></span></p>
<h1 id="left"></h1>
<p id="expiry"></p>
</section>
<section id="closed" hidden>
<h1 id="closed-title"></h1>
<p id="closed-text"></p>
<button id="retry" type="button">${words.retry}</button>
</section>
<div id="bay" class="dark">
<div class="stop left"></div><div class="stop right"></div>
${TEMP_KEY_CAR_SVG}
<div id="keys"></div>
</div>
<section id="actions" hidden>
<div id="more"></div>
<p id="status" role="status"></p>
</section>
<noscript>${words.noscript}</noscript>
<footer>${words.footer} <a href="/privacy">${words.privacy}</a></footer>
</main>
<script type="application/json" id="words">${JSON.stringify(words)}</script>
<script>${SCRIPT}</script>
</body>
</html>`;
}

/** The page in each language. The words are data for the script, so one policy covers every page. */
export const TEMP_KEY_PAGES = Object.fromEntries(LANGUAGES.map((language) => [language, page(language)])) as Record<Language, string>;

const hash = (source: string) => `'sha256-${createHash('sha256').update(source).digest('base64')}'`;

/** Only this page's own style and script run, it talks only to this API, and no site can frame its buttons. */
export const TEMP_KEY_PAGE_CSP = [
  "default-src 'none'", `style-src ${hash(STYLE)}`, `script-src ${hash(SCRIPT)}`, "font-src data:", "connect-src 'self'",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');
