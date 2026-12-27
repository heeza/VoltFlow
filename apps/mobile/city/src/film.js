/** The film of one drive: how fast it moves along the road and where the camera stands. */
export const INTRO = 4.2, OUTRO = 7;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/**
 * Shots by share of the drive. `az` is the angle around the car (0 is behind it), `el` the height angle,
 * `dist` in metres, `size` how much larger than life the car is, so it stays visible from high up.
 */
const SHOTS = [
  { at: 0.00, az: 0.10, el: 0.20, dist: 34, size: 2.1 },
  { at: 0.10, az: -0.28, el: 0.19, dist: 38, size: 2.3 },
  { at: 0.22, az: -0.75, el: 0.42, dist: 90, size: 3.4 },
  { at: 0.34, az: -0.15, el: 0.70, dist: 330, size: 7 },
  { at: 0.46, az: 0.30, el: 0.30, dist: 70, size: 3 },
  { at: 0.56, az: 0.10, el: 0.17, dist: 36, size: 2.2 },
  { at: 0.67, az: 0.95, el: 0.36, dist: 105, size: 3.8 },
  { at: 0.79, az: 0.35, el: 0.62, dist: 290, size: 6.5 },
  { at: 0.91, az: -0.10, el: 0.26, dist: 60, size: 2.8 },
  { at: 1.00, az: 0.00, el: 0.20, dist: 40, size: 2.3 },
];

function shot(p) {
  let i = 0;
  while (i < SHOTS.length - 2 && SHOTS[i + 1].at < p) i += 1;
  const a = SHOTS[i], b = SHOTS[i + 1], t = smooth(clamp((p - a.at) / (b.at - a.at)));
  return { az: mix(a.az, b.az, t), el: mix(a.el, b.el, t), dist: a.dist * (b.dist / a.dist) ** t, size: mix(a.size, b.size, t) };
}

export class Film {
  constructor(route) {
    this.route = route;
    this.run = clamp(24 + (route.length / 1000) * 1.8, 20, 70);
    // Slow stretches of the real drive stay a little slower in the film, but a red light does not stop it.
    const pace = [0];
    const near = route.speed.map((_, i) => { let v = 0, n = 0; for (let k = Math.max(0, i - 40); k <= Math.min(route.speed.length - 1, i + 40); k += 8) { v += route.speed[k]; n += 1; } return v / n; });
    for (let i = 1; i < route.s.length; i += 1) {
      const s = route.s[i], ends = smooth(clamp(Math.min(s, route.length - s) / Math.min(500, route.length / 4)));
      pace.push(pace[i - 1] + (s - route.s[i - 1]) / ((0.45 + Math.sqrt(near[i] / 14)) * mix(0.16, 1, ends)));
    }
    this.pace = pace.map((v) => v / pace.at(-1));
    this.length = INTRO + this.run + OUTRO;
    const xs = route.points.map((p) => p[0]), zs = route.points.map((p) => p[1]);
    this.middle = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    this.from = route.points[0];
    this.to = route.points.at(-1);
    // The view at the end looks along the drive, so a long one fits a tall screen.
    const far = route.points.reduce((a, b) => (Math.hypot(b[0] - this.from[0], b[1] - this.from[1]) > Math.hypot(a[0] - this.from[0], a[1] - this.from[1]) ? b : a));
    this.along = Math.atan2(far[0] - this.from[0], -(far[1] - this.from[1]));
    const c = Math.cos(this.along), n = Math.sin(this.along);
    const deep = route.points.map((p) => (p[0] - this.middle[0]) * n - (p[1] - this.middle[1]) * c), side = route.points.map((p) => (p[0] - this.middle[0]) * c + (p[1] - this.middle[1]) * n);
    this.deep = Math.max(...deep) - Math.min(...deep);
    this.side = Math.max(...side) - Math.min(...side);
  }

  /** Metres driven at a moment of the film. */
  driven(time) {
    const p = clamp((time - INTRO) / this.run), a = this.pace;
    let lo = 0, hi = a.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= p) lo = m; else hi = m; }
    const span = a[hi] - a[lo];
    return mix(this.route.s[lo], this.route.s[hi], span ? clamp((p - a[lo]) / span) : 0);
  }

  timeAt(s) {
    const [i, j, t] = this.route.index(s);
    return INTRO + mix(this.pace[i], this.pace[j], t) * this.run;
  }

  /** Camera, look-at point, field of view, car size and how far the air is clear. */
  camera(time, aspect, turn = { az: 0, el: 0, zoom: 1 }) {
    const s = this.driven(time), car = this.route.at(s);
    const sh = shot(clamp(s / this.route.length));
    // From high up the camera turns with the direction of the road ahead, not with every bend.
    const reach = clamp(sh.dist * 1.6, 60, 600), a = this.route.at(clamp(s - reach * 0.4, 0, this.route.length)), b = this.route.at(clamp(s + reach, 0, this.route.length));
    const flat = Math.hypot(b.x - a.x, b.z - a.z) > 20;
    const heading = flat ? Math.atan2(b.x - a.x, -(b.z - a.z)) : Math.atan2(car.dx, -car.dz);
    const intro = 1 - smooth(clamp(time / INTRO)), outro = smooth(clamp((time - INTRO - this.run) / (OUTRO * 0.62)));
    const wide = this.overview(aspect);
    let az = heading + sh.az, el = sh.el, dist = sh.dist, size = sh.size;
    let look = [car.x + (car.dx / (Math.hypot(car.dx, car.dz) || 1)) * dist * 0.12, size * 0.9 + dist * 0.035, car.z + (car.dz / (Math.hypot(car.dx, car.dz) || 1)) * dist * 0.12];
    if (intro > 0) { dist *= 38 ** intro; el = mix(el, 0.95, intro); az += intro * 1.5; }
    if (outro > 0) {
      let d = this.along + 0.12 * ((time - INTRO - this.run) / OUTRO) - az;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      az += d * outro;
      el = mix(el, wide.el, outro);
      dist *= (wide.dist / dist) ** outro;
      // The camera first rises and only then slides over the middle, so the car does not run out of the picture.
      const slide = clamp((dist - sh.dist) / (wide.dist - sh.dist));
      look = [mix(look[0], this.middle[0], slide), look[1] * (1 - slide), mix(look[2], this.middle[1], slide)];
      size = mix(size, 5, outro);
    }
    az += turn.az;
    el = clamp(el + turn.el, 0.07, 1.45);
    dist *= turn.zoom;
    return {
      // Lamps go on where the headlights reach, further ahead when the camera sees further.
      front: s + clamp(dist * 1.5, 70, 420) * smooth(clamp(s / 300)),
      s, car, size, dist, look, intro, outro,
      eye: [look[0] - Math.sin(az) * Math.cos(el) * dist, look[1] + Math.sin(el) * dist, look[2] + Math.cos(az) * Math.cos(el) * dist],
      air: 1 / clamp(1000 + dist * 3.4, 1100, 90000),
    };
  }

  overview(aspect) {
    const v = Math.tan((this.fov(aspect) * Math.PI) / 360), el = 0.92;
    return { el, dist: Math.max(1100, (this.deep * Math.sin(el) * 0.5) / v * 1.45 + this.deep * 0.35, (this.side * 0.62) / (v * aspect) + this.deep * 0.4) };
  }

  fov(aspect) { return aspect < 1 ? 58 : 44; }
}
