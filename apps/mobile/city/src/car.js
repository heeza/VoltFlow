import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const std = (color, roughness, metalness = 0, o = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...o });

function soft(color, w, h) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.2, 'rgba(255,255,255,.4)'); r.addColorStop(0.55, 'rgba(255,255,255,.07)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), color, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  s.scale.set(w, h, 1);
  s.renderOrder = 22;
  return s;
}

/** A pool of light on the road: `shape(a, b)` is its strength from -1 to 1 both ways. */
function pool(w, h, color, shape) {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) data.set([255, 255, 255, 255 * Math.min(1, Math.max(0, shape((i / (n - 1)) * 2 - 1, (j / (n - 1)) * 2 - 1)))], (j * n + i) * 4);
  const map = new T.DataTexture(data, n, n);
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const m = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, depthTest: false }));
  m.renderOrder = 6;
  return m;
}

/** The owner's car, one unit a metre, its nose towards -x and its middle on the origin. */
export async function buildCar(bytes, paintColor, renderer) {
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  const parts = {};
  gltf.scene.traverse((o) => { if (o.isMesh) parts[o.name] = o.geometry; });
  const paint = new T.MeshPhysicalMaterial({ color: paintColor, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03 });
  const mats = {
    paint, mirror_paint: paint, glass: std('#05080a', 0.04, 0.2), roof: std('#05080a', 0.05, 0.2), trim: std('#0b0f0e', 0.2), clad: std('#1c2220', 0.6), well: std('#030404', 1), gap: std('#030404', 1),
    lamp: std('#0a0e0d', 0.1), drl: new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.75, 1.9) }), red: new T.MeshBasicMaterial({ color: new T.Color(1.9, 0.03, 0.02) }),
    tyre: std('#0c0e0d', 0.9), wheel_dark: std('#16191a', 0.4, 0.4), wheel_bright: std('#aab2b2', 0.25, 0.9), mirror_dark: std('#0b0f0e', 0.2),
  };
  const car = new T.Group(), wheels = [];
  for (const side of [1, -1]) {
    const half = new T.Group();
    for (const [name, g] of Object.entries(parts)) {
      const m = mats[name.replace('body_', '')];
      if (m && !/^(tyre|wheel)/.test(name)) half.add(new T.Mesh(g, m));
    }
    for (const x of [0.9, 3.94]) {
      const w = new T.Group();
      w.position.set(x, 0.355, -0.815);
      for (const k of ['tyre', 'wheel_dark', 'wheel_bright']) w.add(new T.Mesh(parts[k], mats[k]));
      half.add(w);
      wheels.push(w);
    }
    half.scale.z = side;
    half.position.x = -2.488;
    car.add(half);
  }
  car.traverse((o) => { if (o.isMesh) { o.renderOrder = 20; o.material.side = T.DoubleSide; o.material.transparent = true; } });
  for (const z of [-0.74, 0.74]) {
    const f = soft('#8fa3b5', 1.3, .6), t = soft('#a01208', 1.2, .5);
    f.position.set(-2.4, 0.8, z);
    t.position.set(2.5, 1.02, z * 0.85);
    car.add(f, t);
  }
  const shade = pool(6.4, 3.4, '#000', (a, b) => 1.25 * (1 - a ** 4) * (1 - b ** 4)), glow = pool(11, 7, '#1df2a0', (a, b) => Math.max(0, 1 - Math.hypot(a, b)) ** 2 * 0.25);
  const beam = pool(26, 11, '#fff0d2', (a, b) => { const y = (1 - a) / 2; return y > 0.98 ? 0 : (1 - y) ** 1.5 * Math.exp(-((b / (0.16 + 0.7 * y)) ** 2) * 2) * Math.min(1, y * 14) * .32; });
  for (const m of [glow, beam]) m.material.blending = T.AdditiveBlending;
  beam.position.x = -15.2;
  shade.renderOrder = 7;
  car.add(glow, beam, shade);

  // What the paint mirrors: warm streets on both sides, a cold sky above.
  const room = new T.Scene(), box = (w, h, d, x, y, z, c, k) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); room.add(m); };
  room.add(new T.Mesh(new T.SphereGeometry(30), new T.MeshBasicMaterial({ color: '#0b141b', side: T.BackSide })));
  for (let i = -3; i <= 3; i += 1) { box(1.6, 9, 0.5, i * 6, 4, -14, '#ffb469', 3.2); box(1.2, 7, 0.5, i * 6 + 2, 3, 14, '#ffc98f', 2.6); box(3.2, 0.3, 1.1, i * 6, 13, 0, '#cfe6ff', 6); }
  const pm = new T.PMREMGenerator(renderer), env = pm.fromScene(room, 0.02).texture;
  car.traverse((o) => { if (o.material?.isMeshStandardMaterial) { o.material.envMap = env; o.material.envMapIntensity = 1.5; } });
  return { car, wheels, beam, glow };
}
