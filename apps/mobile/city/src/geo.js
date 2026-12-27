import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';

/** Vector tiles in the OpenMapTiles schema at their deepest zoom. */
export const ZOOM = 14;
const TILES = 2 ** ZOOM;
/** How far from the road the car's light reaches, in metres. */
export const REACH = 220;

const RIGHT = 4.5;
const DRIVABLE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'busway', 'raceway']);

/** Metres on the ground around the first point: x east, z south. */
export function frame([lat, lng]) {
  const size = (40075016.686 / TILES) * Math.cos((lat * Math.PI) / 180);
  const tx = (v) => ((v + 180) / 360) * TILES;
  const ty = (v) => ((1 - Math.asinh(Math.tan((v * Math.PI) / 180)) / Math.PI) / 2) * TILES;
  const ox = tx(lng), oy = ty(lat);
  return {
    size,
    toLocal: ([a, b]) => [(tx(b) - ox) * size, (ty(a) - oy) * size],
    corner: (x, y) => [(x - ox) * size, (y - oy) * size],
    tileAt: ([x, z]) => [Math.floor(x / size + ox), Math.floor(z / size + oy)],
  };
}

/** Tile keys within `margin` metres of the points, in the order the points reach them. */
export function tilesAlong(points, f, margin) {
  const keys = new Set();
  for (const [x, z] of points) {
    for (const dx of [0, -margin, margin]) for (const dz of [0, -margin, margin]) keys.add(f.tileAt([x + dx, z + dz]).join('/'));
  }
  return [...keys];
}

export function readTile(bytes, key, f) {
  const tile = new VectorTile(new Pbf(bytes));
  const [x, y] = key.split('/').map(Number);
  const [ox, oz] = f.corner(x, y);
  const each = (name, fn) => {
    const layer = tile.layers[name];
    for (let i = 0; layer && i < layer.length; i += 1) {
      const feature = layer.feature(i);
      fn(feature, f.size / layer.extent, layer.extent);
    }
  };
  const local = (ring, k) => ring.map((p) => [ox + p.x * k, oz + p.y * k]);
  const out = { key, buildings: [], roads: [], names: [], water: [], parks: [] };
  each('building', (b, k, extent) => {
    if (b.type !== 3 || b.properties.hide_3d) return;
    const [x0, y0, x1, y1] = b.bbox();
    // A building on the edge is in both tiles; the one that holds its middle draws it, unless both only have a part.
    const cut = x0 < -40 || y0 < -40 || x1 > extent + 40 || y1 > extent + 40;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    if (!cut && (mx < 0 || my < 0 || mx >= extent || my >= extent)) return;
    for (const rings of polygons(b.loadGeometry())) {
      out.buildings.push({ rings: rings.map((r) => local(r, k)), height: Number(b.properties.render_height) || 5, base: Number(b.properties.render_min_height) || 0 });
    }
  });
  each('transportation', (r, k, extent) => {
    if (r.type !== 2) return;
    const cls = r.properties.class;
    if (!DRIVABLE.has(cls)) return;
    // Cut exactly at the tile's edge, so the two halves of a road meet in one point.
    for (const line of r.loadGeometry()) for (const part of clip(line, extent)) out.roads.push({ cls, oneway: Number(r.properties.oneway) || 0, line: local(part, k) });
  });
  each('transportation_name', (r, k) => {
    const name = r.properties['name:ko'] ?? r.properties.name;
    if (r.type === 2 && name) for (const line of r.loadGeometry()) out.names.push({ name, line: local(line, k) });
  });
  for (const [layer, list] of [['water', out.water], ['park', out.parks]]) {
    each(layer, (w, k) => {
      if (w.type === 3) for (const rings of polygons(w.loadGeometry())) list.push(rings.map((r) => local(r, k)));
    });
  }
  return out;
}

const area = (ring) => ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p.x * q.y - q.x * p.y; }, 0);

/** Groups rings into polygons: an outer ring winds one way, its holes the other. */
function polygons(rings) {
  const out = [];
  for (const raw of rings) {
    const ring = raw.slice(0, -1);
    if (ring.length < 3) continue;
    if (area(ring) > 0 || !out.length) out.push([ring]);
    else out.at(-1).push(ring);
  }
  return out;
}

function clip(line, extent) {
  const parts = [];
  let part = null;
  for (let i = 0; i + 1 < line.length; i += 1) {
    const a = line[i], b = line[i + 1], dx = b.x - a.x, dy = b.y - a.y;
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, a.x], [dx, extent - a.x], [-dy, a.y], [dy, extent - a.y]]) {
      if (p === 0) { if (q < 0) t1 = -1; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p);
    }
    if (t0 > t1) { part = null; continue; }
    const from = { x: a.x + dx * t0, y: a.y + dy * t0 }, to = { x: a.x + dx * t1, y: a.y + dy * t1 };
    if (!part || t0 > 0) parts.push((part = [from]));
    part.push(to);
    if (t1 < 1) part = null;
  }
  return parts;
}

/** Points in square cells, for asking what is near. */
export class Near {
  constructor(cell) { this.cell = cell; this.map = new Map(); }
  key(i, j) { return i * 73856093 + j; }
  add(x, z, value) {
    const k = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell));
    const list = this.map.get(k);
    if (list) list.push(value); else this.map.set(k, [value]);
  }
  *around(x, z, radius) {
    const c = this.cell;
    for (let i = Math.floor((x - radius) / c); i <= Math.floor((x + radius) / c); i += 1) {
      for (let j = Math.floor((z - radius) / c); j <= Math.floor((z + radius) / c); j += 1) yield* this.map.get(this.key(i, j)) ?? [];
    }
  }
}

function onSegment(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz;
  const t = len2 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2)) : 0;
  const q = [a[0] + dx * t, a[1] + dz * t];
  return { t, q, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}

const COST = { motorway: 0.85, trunk: 0.85, primary: 0.9, secondary: 0.95, tertiary: 1, minor: 1.15, service: 1.6 };

/** The roads as a graph. A side street that ends on a road without a shared point is joined to it. */
export class Roads {
  constructor() { this.nodes = []; this.edges = []; this.ids = new Map(); this.grid = new Near(60); this.links = []; }

  node([x, z]) {
    const i = Math.round(x / 1.5), j = Math.round(z / 1.5);
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const id = this.ids.get(`${i + a},${j + b}`);
      if (id !== undefined) return id;
    }
    this.nodes.push([x, z]);
    this.links.push([]);
    this.ids.set(`${i},${j}`, this.nodes.length - 1);
    return this.nodes.length - 1;
  }

  edge(a, b, cls) {
    if (a === b) return;
    const p = this.nodes[a], q = this.nodes[b], length = Math.hypot(p[0] - q[0], p[1] - q[1]);
    const id = this.edges.push({ a, b, length, cost: length * (COST[cls] ?? 1.3) }) - 1;
    this.links[a].push(id);
    this.links[b].push(id);
    const steps = Math.max(1, Math.ceil(length / 50));
    for (let i = 0; i <= steps; i += 1) this.grid.add(p[0] + ((q[0] - p[0]) * i) / steps, p[1] + ((q[1] - p[1]) * i) / steps, id);
  }

  static of(roads) {
    const g = new Roads(), ends = new Set();
    for (const { line, cls } of roads) {
      const ids = line.map((p) => g.node(p));
      for (let i = 0; i + 1 < ids.length; i += 1) g.edge(ids[i], ids[i + 1], cls);
      ends.add(ids[0]).add(ids.at(-1));
    }
    for (const n of ends) {
      const p = g.nodes[n];
      const near = new Set(g.grid.around(p[0], p[1], 60));
      for (const id of near) {
        const e = g.edges[id];
        if (e.a === n || e.b === n) continue;
        const hit = onSegment(p, g.nodes[e.a], g.nodes[e.b]);
        if (hit.d > 2.5) continue;
        for (const end of [e.a, e.b]) g.edge(n, end, 'tertiary');
        break;
      }
    }
    return g;
  }

  candidates(p, radius, count) {
    const best = new Map();
    for (const id of new Set(this.grid.around(p[0], p[1], radius + 30))) {
      const e = this.edges[id], hit = onSegment(p, this.nodes[e.a], this.nodes[e.b]);
      if (hit.d <= radius) best.set(id, { id, ...hit });
    }
    return [...best.values()].sort((a, b) => a.d - b.d).slice(0, count);
  }

  /** Shortest ways from one spot on the network to several others, no longer than `limit`. */
  ways(from, targets, limit) {
    const e = this.edges[from.id], cost = new Map(), back = new Map(), heap = new Heap();
    const reach = (n, c, prev) => { if (c < (cost.get(n) ?? Infinity) && c <= limit) { cost.set(n, c); back.set(n, prev); heap.push(c, n); } };
    reach(e.a, e.cost * from.t, -1);
    reach(e.b, e.cost * (1 - from.t), -1);
    const open = new Set(targets.flatMap((t) => [this.edges[t.id].a, this.edges[t.id].b]));
    while (heap.size && open.size) {
      const [c, n] = heap.pop();
      if (c > cost.get(n)) continue;
      open.delete(n);
      for (const id of this.links[n]) { const l = this.edges[id]; reach(l.a === n ? l.b : l.a, c + l.cost, n); }
    }
    return targets.map((to) => {
      const l = this.edges[to.id];
      if (to.id === from.id) return { cost: Math.abs(to.t - from.t) * l.cost, path: [from.q, to.q] };
      const a = (cost.get(l.a) ?? Infinity) + l.cost * to.t, b = (cost.get(l.b) ?? Infinity) + l.cost * (1 - to.t);
      if (Math.min(a, b) === Infinity) return null;
      const path = [to.q];
      for (let n = a < b ? l.a : l.b; n !== -1; n = back.get(n)) path.push(this.nodes[n]);
      path.push(from.q);
      return { cost: Math.min(a, b), path: path.reverse() };
    });
  }

  /**
   * The car reports a spot every ten seconds or so, which cuts corners. This finds the road it drove in
   * between: for each spot a few roads nearby, and through them the chain that fits best (Viterbi).
   * Returns one line of [x, z, t].
   */
  match(points) {
    const out = [];
    let layer = null, chain = [];
    const flush = () => {
      if (!layer) return;
      let i = layer.reduce((best, c, k) => (c.score < layer[best].score ? k : best), 0);
      const parts = [];
      for (let k = chain.length - 1; k > 0; k -= 1) { const c = chain[k][i]; parts.push(c); i = c.from; }
      const first = chain[0][i];
      out.push([...first.q, first.time]);
      for (const c of parts.reverse()) {
        let length = 0;
        const steps = c.path.map((p, k) => (length += k ? Math.hypot(p[0] - c.path[k - 1][0], p[1] - c.path[k - 1][1]) : 0));
        c.path.forEach((p, k) => { if (k) out.push([p[0], p[1], length ? c.since + ((c.time - c.since) * steps[k]) / length : c.time]); });
      }
      layer = null;
      chain = [];
    };
    for (const [x, z, time] of points) {
      const spots = this.candidates([x, z], 45, 6).map((c) => ({ ...c, time, score: (c.d / 12) ** 2 }));
      if (!spots.length) { flush(); out.push([x, z, time]); continue; }
      if (layer) {
        const last = chain.at(-1), before = last[0].at, straight = Math.hypot(x - before[0], z - before[1]);
        const next = spots.map((s) => ({ ...s, best: Infinity }));
        last.forEach((from, i) => {
          this.ways(from, spots, straight * 2.2 + 250).forEach((way, k) => {
            if (!way) return;
            const score = from.score + spots[k].score + Math.abs(way.cost - straight) / 18;
            if (score < next[k].best) Object.assign(next[k], { best: score, from: i, path: way.path, since: from.time });
          });
        });
        const reached = next.filter((s) => s.best < Infinity).map((s) => ({ ...s, score: s.best, at: [x, z] }));
        if (reached.length) { layer = reached; chain.push(reached); continue; }
        flush();
      }
      layer = spots.map((s) => ({ ...s, at: [x, z] }));
      chain = [layer];
    }
    flush();
    return out;
  }
}

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(c, v) {
    const a = this.a;
    let i = a.push([c, v]) - 1;
    for (let p = (i - 1) >> 1; i > 0 && a[p][0] > a[i][0]; i = p, p = (i - 1) >> 1) [a[p], a[i]] = [a[i], a[p]];
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        let c = 2 * i + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c += 1;
        if (a[c][0] >= a[i][0]) break;
        [a[c], a[i]] = [a[i], a[c]];
        i = c;
      }
    }
    return top;
  }
}

/** A line of [x, z, t] as even steps with rounded corners. */
export class Route {
  static STEP = 5;
  constructor(line) {
    const pts = line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.05);
    const even = [];
    let carry = 0;
    for (let i = 0; i + 1 < pts.length; i += 1) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (; carry < len; carry += Route.STEP) { const t = carry / len; even.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
      carry -= len;
    }
    if (!even.length) even.push(pts[0]);
    even.push(pts.at(-1));
    const soft = (r) => even.map((_, i) => {
      const sum = [0, 0]; let w = 0;
      const reach = Math.min(r, i, even.length - 1 - i);
      for (let k = -reach; k <= reach; k += 1) { const g = r + 1 - Math.abs(k); sum[0] += even[i + k][0] * g; sum[1] += even[i + k][1] * g; w += g; }
      return [sum[0] / w, sum[1] / w];
    });
    // The map draws a road by its middle; Korea drives on the right.
    const right = (list) => list.map((p, i) => {
      const a = list[Math.max(0, i - 2)], b = list[Math.min(list.length - 1, i + 2)], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
      return [p[0] - (dz / len) * RIGHT, p[1] + (dx / len) * RIGHT];
    });
    this.points = right(soft(3)).map((p, i) => [p[0], p[1], even[i][2]]);
    this.wide = right(soft(14));
    this.s = [0];
    for (let i = 1; i < this.points.length; i += 1) this.s.push(this.s[i - 1] + Math.hypot(this.points[i][0] - this.points[i - 1][0], this.points[i][1] - this.points[i - 1][1]));
    this.length = this.s.at(-1);
    // Metres per second between the car's own reports, evened out over about 100 m.
    this.speed = this.points.map((_, i) => {
      const a = Math.max(0, i - 10), b = Math.min(this.points.length - 1, i + 10), t = this.points[b][2] - this.points[a][2];
      return t > 0 ? (this.s[b] - this.s[a]) / t : 0;
    });
  }

  index(s) {
    let lo = 0, hi = this.s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.s[m] <= s) lo = m; else hi = m; }
    const span = this.s[hi] - this.s[lo];
    return [lo, hi, span ? Math.min(1, Math.max(0, (s - this.s[lo]) / span)) : 0];
  }

  /** Where the car is after `s` metres: x, z, heading, seconds since the epoch and speed. */
  at(s) {
    const [i, j, t] = this.index(s), mix = (a, b) => a + (b - a) * t;
    const p = this.points[i], q = this.points[j], n = this.wide.length - 1;
    const a = this.wide[Math.max(0, i - 3)], b = this.wide[Math.min(n, j + 3)], a1 = this.wide[Math.max(0, i - 2)], b1 = this.wide[Math.min(n, j + 4)];
    const dx = mix(b[0] - a[0], b1[0] - a1[0]), dz = mix(b[1] - a[1], b1[1] - a1[1]);
    return { x: mix(p[0], q[0]), z: mix(p[1], q[1]), dx, dz, time: mix(p[2], q[2]), speed: mix(this.speed[i], this.speed[j]) };
  }
}

/** Distance from a spot to a route, and how far along it that is. */
export class Along {
  constructor(routes, step = 20) {
    this.grid = new Near(150);
    for (const r of routes) {
      const every = Math.max(1, Math.round(step / Route.STEP));
      r.points.forEach((p, i) => { if (i % every === 0 || i === r.points.length - 1) this.grid.add(p[0], p[1], [p[0], p[1], r.s[i]]); });
    }
  }
  nearest(x, z, radius) {
    let best = null, d2 = radius * radius;
    // Most spots are close to the road, so look nearby first.
    for (const r of radius > 200 ? [200, radius] : [radius]) {
      for (const p of this.grid.around(x, z, r)) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < d2) { d2 = d; best = p; } }
      if (best && d2 <= r * r) break;
    }
    return best && { d: Math.sqrt(d2), s: best[2] };
  }
}
