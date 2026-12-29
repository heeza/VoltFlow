import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Along, frame, readTile, Roads, Route, tilesAlong } from './geo.js';
import { buildGround, buildSky, buildTile, buildTrail, shared } from './world.js';
import { buildCar } from './car.js';
import { Film, INTRO } from './film.js';
import { Sound } from './sound.js';
import { tileSource } from './tiles.js';
import { languageOf, WORDS } from './words.js';

const $ = (id) => document.getElementById(id);
const wait = () => new Promise((r) => setTimeout(r));
/** Metres at both ends that a saved film leaves out: they often show where someone lives. */
const PRIVATE = 350;

const canvas = $('view');
const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, 2, 70000);
const composer = new EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 2 }));
const bloom = new UnrealBloomPass(new T.Vector2(4, 4), 0.42, 0.45, 0.55);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(bloom);
composer.addPass(new OutputPass());
const moon = new T.DirectionalLight('#bcd6ff', 1.6), street = new T.HemisphereLight('#8fa6b8', '#c98a4a', 1.1);
moon.position.set(-0.4, 1, 0.5);
scene.add(buildSky(), buildGround(), moon, street);

let size = [1, 1], density = Math.min(devicePixelRatio || 1, 2);
function resize(w = innerWidth, h = innerHeight, ratio = density) {
  size = [w, h];
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
  bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
  camera.aspect = w / h;
}
addEventListener('resize', () => { if (!recording) resize(); });
resize();

let film = null, route = null, trail = null, car = null, tiles = [], lit = [], known = 0, names = [], sound = null;
let time = 0, playing = false, loud = true, recording = null, held = false, last = 0, finished = false;
const turn = { az: 0, el: 0, zoom: 1 };

/** Opens a drive: `{ points: [[lat, lng, iso]], past: [points], paint, title, sample }`. */
async function open(drive) {
  $('title').textContent = drive.title ?? '';
  // The app says how much room its back button and the phone's own bars take.
  for (const [name, px] of Object.entries(drive.inset ?? {})) document.documentElement.style.setProperty(`--${name}`, `${px}px`);
  $('sample').hidden = !drive.sample;
  // A page inside another page may not hand over files.
  $('save').hidden = !window.CityHost && window !== window.top;
  $('start').hidden = true;
  const f = frame(drive.points[0]);
  const local = (points) => points.map((p) => [...f.toLocal(p), Date.parse(p[2]) / 1000]).filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 3);
  const points = local(drive.points), source = await tileSource(drive.tiles);
  const keys = tilesAlong(points, f, 430);
  let done = 0, missing = 0;
  const load = async (key) => {
    const bytes = await source(key).catch(() => null);
    progress((done += 1) / keys.length * 0.6);
    if (!bytes) { missing += 1; return null; }
    return readTile(bytes, key, f);
  };
  const read = [];
  for (let i = 0; i < keys.length; i += 6) { read.push(...(await Promise.all(keys.slice(i, i + 6).map(load))).filter(Boolean)); await wait(); }
  $('nomap').hidden = missing < keys.length;
  const network = Roads.of(read.flatMap((t) => t.roads));
  await wait();
  route = new Route(network.match(points));
  // Earlier drives count only where they come near this one; the rest of them is not on the screen.
  const inside = new Along([route], 100);
  const past = drive.past.map(local).flatMap((p) => stretches(p, inside)).map((p) => new Route(network.match(p)));
  film = new Film(route);
  const way = new Along([route]), before = new Along(past, 40);
  for (const [i, t] of read.entries()) {
    const { group, lights, known: again } = buildTile(t, way, before);
    scene.add(group);
    tiles.push(group);
    lit.push(...lights);
    known += again;
    names.push(...t.names);
    progress(0.6 + ((i + 1) / read.length) * 0.4);
    await wait();
  }
  lit.sort((a, b) => a - b);
  names = streets(route, names);
  trail = buildTrail(route);
  scene.add(trail);
  car = await buildCar(await bytesOf(drive.car), drive.paint ?? '#e9edeb', renderer);
  scene.add(car.car);
  document.body.dataset.state = 'ready';
  $('start').hidden = false;
  $('start').focus({ preventScroll: true });
  draw(0);
  requestAnimationFrame(tick);
}

const bytesOf = async (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

/** The parts of an earlier drive within a kilometre and a half of this one. */
function stretches(points, inside) {
  const out = [];
  let part = [];
  for (const p of points) {
    if (inside.nearest(p[0], p[1], 1500)) part.push(p);
    else if (part.length) { out.push(part); part = []; }
  }
  if (part.length) out.push(part);
  return out.filter((p) => p.length > 1);
}

/** The name of the street the car is on, every 25 m. */
function streets(r, list) {
  const way = new Along([r], 25), votes = [];
  for (const { name, line } of list) {
    for (let i = 0; i + 1 < line.length; i += 1) {
      const [a, b] = [line[i], line[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 20);
      for (let k = 0; k <= n; k += 1) {
        const x = a[0] + ((b[0] - a[0]) * k) / (n || 1), z = a[1] + ((b[1] - a[1]) * k) / (n || 1), hit = way.nearest(x, z, 28);
        if (!hit) continue;
        const at = r.at(hit.s), along = Math.abs((at.dx * (b[0] - a[0]) + at.dz * (b[1] - a[1])) / ((Math.hypot(at.dx, at.dz) || 1) * (len || 1)));
        if (along < 0.8) continue;
        const slot = Math.round(hit.s / 25);
        votes[slot] ??= {};
        votes[slot][name] = (votes[slot][name] ?? 0) + 1 / (4 + hit.d);
      }
    }
  }
  return Array.from({ length: Math.ceil(r.length / 25) + 1 }, (_, i) => {
    const sum = {};
    for (let k = i - 4; k <= i + 4; k += 1) for (const [n, v] of Object.entries(votes[k] ?? {})) sum[n] = (sum[n] ?? 0) + v;
    return Object.entries(sum).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  });
}

function progress(p) { $('bar').style.transform = `scaleX(${p})`; }

function count(s) {
  let lo = 0, hi = lit.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (lit[m] <= s) lo = m + 1; else hi = m; }
  return lo;
}

let say, number, clock, km;
/** Puts the page into one language: the phone's at first, then the one the app is set to. */
function speak(tag) {
  const language = languageOf(tag);
  say = WORDS[language];
  number = new Intl.NumberFormat(language);
  km = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  clock = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' });
  document.documentElement.lang = language;
  document.title = say.page;
  for (const e of document.querySelectorAll('[data-say]')) e.textContent = say[e.dataset.say];
  for (const e of document.querySelectorAll('[data-label]')) e.setAttribute('aria-label', say[e.dataset.label]);
}
speak(navigator.language);
const text = (id, value) => { const e = $(id); if (e.textContent !== value) e.textContent = value; };

function draw(now) {
  const c = film.camera(time, camera.aspect, turn);
  camera.fov = film.fov(camera.aspect);
  camera.near = Math.max(1, c.dist * 0.04);
  camera.updateProjectionMatrix();
  camera.position.set(...c.eye);
  camera.lookAt(...c.look);
  // Room for the words at the bottom: the car stands a little above the middle.
  camera.setViewOffset(size[0], size[1], camera.aspect > 1.2 ? -size[0] * 0.14 : 0, size[1] * (camera.aspect < 1 ? 0.07 + c.outro * 0.06 : 0.03), size[0], size[1]);
  shared.car.value = c.s + (c.outro > 0 ? c.outro * 400 : 0);
  shared.front.value = Math.max(c.front, shared.car.value);
  shared.glass.value = c.dist < 500 ? 1 : 0;
  shared.air.value = c.air;
  shared.time.value = now / 1000;
  shared.eye.value.set(...c.eye);
  shared.look.value.set(c.car.x, c.size, c.car.z);
  trail.material.uniforms.width.value = Math.max(5, c.dist * 0.02 + c.size * 1.1);
  trail.material.uniforms.loud.value = 0.5 + Math.min(1.3, c.dist / 900) * Math.min(1, 9000 / c.dist) ** 0.8;
  trail.material.uniforms.lead.value = c.outro > 0 ? 0 : c.size * 2.3;
  const k = c.size;
  car.car.position.set(c.car.x, 0, c.car.z);
  car.car.scale.setScalar(k);
  car.car.rotation.y = Math.atan2(c.car.dz, -c.car.dx);
  for (const w of car.wheels) w.rotation.z = (c.s / k / 0.355) % (Math.PI * 2);
  car.car.visible = !recording || (c.s > PRIVATE && c.s < route.length - PRIVATE);
  composer.render();

  const n = count(c.front), driving = time > INTRO * 0.8 && time < INTRO + film.run;
  text('count', number.format(n));
  text('street', names[Math.round(c.s / 25)] || '');
  text('clock', clock.format(c.car.time * 1000));
  text('km', `${km.format(c.s / 1000)} km`);
  $('road').style.setProperty('--p', c.s / route.length);
  if (document.activeElement !== $('seek') || !held) $('seek').value = Math.round((time / film.length) * 1000);
  document.body.classList.toggle('driving', driving);
  if (sound) sound.update(playing, loud, driving ? 0.3 + Math.min(0.7, c.car.speed / 25) : 0, c.s / route.length);
  if (recording) recording.paint(c, n);
}

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!touches.size) { const k = Math.exp(-dt * (playing ? 0.9 : 0)); turn.az *= k; turn.el *= k; turn.zoom = 1 + (turn.zoom - 1) * k; }
  if (playing && !held) {
    time = Math.min(film.length, time + dt);
    if (time >= film.length) end();
  }
  if (document.visibilityState === 'visible') draw(now);
  adapt(dt);
  requestAnimationFrame(tick);
}

/** Fewer pixels when the phone cannot keep up. */
let slow = 0;
function adapt(dt) {
  if (recording || !playing) return;
  slow = dt > 0.028 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 40 && density > 1) { density = Math.max(1, density - 0.35); slow = 0; resize(); }
}

function play(on = !playing) {
  if (on && time >= film.length) time = 0;
  playing = on;
  finished = false;
  document.body.dataset.state = on ? 'playing' : 'paused';
  $('play').setAttribute('aria-label', on ? say.pause : say.play);
  if (on && !sound && window.AudioContext) sound = new Sound();
  sound?.ctx.resume();
}

function end() {
  playing = false;
  if (recording) { recording.stop(); return; }
  finished = true;
  document.body.dataset.state = 'done';
  text('endcount', number.format(count(Infinity)));
  // Only the latest drives are looked at, so the words do not say "for the first time".
  $('endknown').textContent = !known ? '' : known > lit.length * 0.95 ? say.knownMost : say.fresh.replace('{n}', number.format(lit.length - known));
  $('again').focus({ preventScroll: true });
}

const touches = new Map();
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); });
canvas.addEventListener('pointermove', (e) => {
  const from = touches.get(e.pointerId);
  if (!from || recording) return;
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  const before = touches.size === 2 ? spread() : 0;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2) turn.zoom = Math.min(8, Math.max(0.35, (turn.zoom * before) / Math.max(20, spread())));
  else { turn.az -= (e.clientX - from[0]) * 0.006; turn.el = Math.min(1.2, Math.max(-0.7, turn.el + (e.clientY - from[1]) * 0.004)); }
});
for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, (e) => touches.delete(e.pointerId));
canvas.addEventListener('wheel', (e) => { e.preventDefault(); turn.zoom = Math.min(8, Math.max(0.35, turn.zoom * Math.exp(e.deltaY * 0.001))); }, { passive: false });

$('start').onclick = () => { $('start').hidden = true; play(true); };
$('play').onclick = () => play();
$('again').onclick = () => { time = 0; play(true); };
$('mute').onclick = () => { loud = !loud; $('mute').setAttribute('aria-pressed', String(!loud)); $('mute').setAttribute('aria-label', loud ? say.mute : say.unmute); };
const seek = $('seek');
seek.addEventListener('pointerdown', () => { held = true; });
for (const name of ['pointerup', 'pointercancel', 'change']) seek.addEventListener(name, () => { held = false; });
seek.addEventListener('input', () => { time = (seek.value / 1000) * film.length; $('start').hidden = true; if (finished || document.body.dataset.state === 'ready') { finished = false; document.body.dataset.state = playing ? 'playing' : 'paused'; } });
addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); play(); } });

/** Films the whole drive again at 720 x 1280, without the streets around both ends. */
$('save').onclick = () => {
  const type = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t));
  if (!type) { note(say.noFilm); return; }
  if (route.length < PRIVATE * 2 + 500) { note(say.tooShort); return; }
  const sheet = document.createElement('canvas'), g = sheet.getContext('2d');
  sheet.width = 720;
  sheet.height = 1280;
  const stream = sheet.captureStream(30);
  if (!sound && window.AudioContext) sound = new Sound();
  sound?.ctx.resume();
  if (sound && loud) for (const t of sound.tape.stream.getAudioTracks()) stream.addTrack(t);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 }), parts = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  recorder.onstop = async () => {
    recording = null;
    trail.material.uniforms.ends.value = 0;
    resize();
    time = film.length;
    end();
    await deliver(new Blob(parts, { type: type.split(';')[0] }));
  };
  const close = () => { if (recorder.state !== 'inactive') recorder.stop(); };
  recording = {
    stop: close,
    paint(c, n) {
      g.drawImage(canvas, 0, 0, 720, 1280);
      const shade = g.createLinearGradient(0, 900, 0, 1280);
      shade.addColorStop(0, 'rgba(3,7,9,0)');
      shade.addColorStop(1, 'rgba(3,7,9,.8)');
      g.fillStyle = shade;
      g.fillRect(0, 900, 720, 380);
      g.fillStyle = '#fff';
      g.font = '900 124px "Wanted Sans"';
      g.letterSpacing = '-6px';
      const words = number.format(n), wide = g.measureText(words).width;
      g.fillText(words, 48, 1150);
      g.font = '800 40px "Wanted Sans"';
      g.letterSpacing = '-1px';
      g.fillText(say.unit, 56 + wide, 1150);
      g.font = '700 32px "Wanted Sans"';
      g.fillText(say.lit, 50, 1202);
      g.fillStyle = 'rgba(255,255,255,.62)';
      g.font = '700 24px "Wanted Sans"';
      g.fillText(`VoltFlow${$('sample').hidden ? '' : `  ${say.sampleShort}`}`, 50, 1240);
      g.font = '600 18px "Wanted Sans"';
      g.letterSpacing = '0px';
      g.fillText(`${say.map} © OpenMapTiles.org © OpenStreetMap contributors`, 50, 1264);
      if (c.outro === 1 && time >= film.length) close();
    },
  };
  trail.material.uniforms.ends.value = PRIVATE;
  turn.az = turn.el = 0;
  turn.zoom = 1;
  resize(720, 1280, 1);
  // The film starts where the private stretch ends, without the flight down to the start.
  time = film.timeAt(PRIVATE + 60);
  recorder.start(1000);
  play(true);
  document.body.dataset.state = 'saving';
};
$('stop').onclick = () => { if (!recording) return; const r = recording; r.cancelled = true; cancelled = true; r.stop(); };
let cancelled = false;

async function deliver(blob) {
  if (cancelled) { cancelled = false; return; }
  const name = `voltflow-city.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
  if (window.CityHost) {
    // The app takes the film in pieces: one message cannot hold it all.
    const bytes = new Uint8Array(await blob.arrayBuffer()), piece = 384 * 1024;
    for (let i = 0; i < bytes.length; i += piece) {
      let raw = '';
      for (let k = i; k < Math.min(i + piece, bytes.length); k += 8192) raw += String.fromCharCode(...bytes.subarray(k, Math.min(k + 8192, i + piece, bytes.length)));
      window.CityHost.postMessage(JSON.stringify({ film: btoa(raw), name, last: i + piece >= bytes.length }));
      await wait();
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  note(say.saved);
}

function note(words) { $('note').textContent = words; $('note').hidden = false; clearTimeout(note.timer); note.timer = setTimeout(() => { $('note').hidden = true; }, 5000); }

window.city = {
  /** Ends the film being saved here; the tests use it. */
  finish: () => recording?.stop(),
  bloom, trail: () => trail, car: () => car,
  speak,
  open: (drive) => open({ past: [], ...window.CITY_ASSETS, ...drive }).catch((error) => { console.error(error); document.body.dataset.state = 'failed'; }),
  /** For pictures and tests: shows one moment and holds it. */
  hold: (t) => { playing = false; time = t * film.length; $('start').hidden = true; document.body.dataset.state = 'paused'; draw(performance.now()); return { s: shared.car.value, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
  get info() { return { length: route.length, seconds: film.length, buildings: lit.length, known, points: route.points.length }; },
};
if (window.CITY_DRIVE) window.city.open(window.CITY_DRIVE);
window.CityHost?.postMessage(JSON.stringify({ ready: true }));
