import * as T from 'three';
import { REACH } from './geo.js';

const FLOOR = 3.4, WINDOW = 3.1;
/** The far away, and the light that hangs over a city at night. */
const AIR = `
uniform float air;
vec3 skyAt(float up){return mix(vec3(.0085,.0165,.0240),vec3(.0012,.0026,.0062),pow(clamp(up*1.7,0.,1.),.55));}
vec3 inAir(vec3 c,float dist){float f=1.-exp(-pow(dist*air,1.5));return clamp(mix(c,skyAt(0.),f),0.,3.);}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}`;

const shared = { car: { value: 0 }, front: { value: 0 }, air: { value: 1 / 1500 }, time: { value: 0 }, eye: { value: new T.Vector3() }, look: { value: new T.Vector3() }, grow: { value: 1 }, glass: { value: 1 } };
export { shared };

const material = (o) => new T.ShaderMaterial({ ...o, uniforms: { ...shared, ...o.uniforms }, fragmentShader: `${AIR}\n${o.fragmentShader}` });

/**
 * A building is dark until the car has passed it. `near` is the metres driven when the car is next to it,
 * the distance from the road, 1 when an earlier drive lit it already, and a seed.
 */
const building = material({
  // Counted as see-through only so that it is drawn after the roads, which ignore depth.
  transparent: true, side: T.DoubleSide,
  vertexShader: `
    attribute vec4 near;attribute vec3 cell;attribute vec3 face;
    uniform float front,grow;varying vec4 vNear;varying vec3 vCell,vAt,vFace;varying float vDist;
    void main(){vNear=near;vCell=cell;vFace=face;
      float up=mix(1.,smoothstep(-900.-near.y,-330.-near.y,front-near.x),grow);
      vec3 p=position;p.y*=mix(.04,1.,up*up*(3.-2.*up));vAt=p;
      vec4 v=modelViewMatrix*vec4(p,1.);vDist=length(v.xyz);gl_Position=projectionMatrix*v;}`,
  fragmentShader: `
    uniform float front,time,glass;uniform vec3 eye,look;varying vec4 vNear;varying vec3 vCell,vAt,vFace;varying float vDist;
    void main(){
      // Whatever stands between the camera and the car turns to glass.
      vec2 a=eye.xz,b=look.xz-a,q=vAt.xz-a;float t=dot(q,b)/max(dot(b,b),1.),gap=length(q-b*clamp(t,0.,1.));
      if(glass>.5&&t<.97&&vAt.y<mix(eye.y,look.y,clamp(t,0.,1.))+14.){float k=smoothstep(19.,8.,gap)*smoothstep(1.,.8,t);if(k>hash(floor(gl_FragCoord.xy*.5)))discard;}
      float seed=vNear.w,since=front-vNear.x-vNear.y*.55;
      float reach=step(vNear.y,${REACH}.),passed=reach*smoothstep(0.,40.,since);
      // What an earlier drive lit on this road still glows a little, and wakes up when the car comes by again.
      float before=vNear.z*mix(1.,.30,reach),on=max(before,passed);
      float sky=.5+.5*vFace.x;
      vec3 c=mix(vec3(.0035,.0065,.0095),vec3(.0125,.0200,.0270),sky)*(.65+.35*fract(seed*7.));
      c*=mix(.55,1.25,clamp(vAt.y/90.,0.,1.));
      if(vFace.z<.5){
        vec2 g=vCell.xy,id=floor(g),w=fract(g);vec2 px=fwidth(g);float blur=clamp(max(px.x,px.y)*1.5-.25,0.,1.);
        float office=step(.62,fract(seed*13.7));
        vec2 hole=mix(vec2(.26,.30),vec2(.07,.24),office);
        vec2 e=smoothstep(hole-px,hole+px,w)*smoothstep(hole-px,hole+px,1.-w);float pane=e.x*e.y;
        float r=hash(id+seed*91.),r2=hash(id*1.7+seed*37.);
        float share=mix(.46,.60,office);
        float lit=step(1.-share,r);
        float wake=max(before,reach*smoothstep(0.,1.,(since-r2*170.)/14.));
        vec3 warm=mix(vec3(1.,.56,.22),vec3(1.,.80,.52),r2),cool=mix(vec3(.72,.88,1.),vec3(1.,.90,.72),r2);
        vec3 glow=mix(warm,cool,office*.75)*(.22+1.1*r2*r2*r2);
        float dusk=.9+.1*sin(time*.7+r*40.);
        vec3 one=glow*lit*pane*wake*dusk,all=mix(warm,cool,office*.75)*share*mix(.20,1.5,smoothstep(1200.,9000.,vDist))*mix(.55,.72,office)*on;
        c+=mix(one,all,blur)*vFace.y;
        c+=vec3(.006,.011,.015)*pane*(1.-lit*wake)*(1.-blur)*sky;
        // The street throws its light up the first floors.
        c+=vec3(1.,.50,.20)*on*.10*exp(-vAt.y/7.)*exp(-vNear.y/60.);
      }else{c*=.9;c+=vec3(.012,.009,.006)*on*(1.+9.*smoothstep(1200.,9000.,vDist));}
      // A pulse of the car's own colour climbs the wall as it lights up.
      float h=vCell.z,wave=since*.9-vAt.y;
      c+=reach*vec3(.10,.95,.62)*exp(-wave*wave/60.)*.17*(1.-vFace.z)*step(0.,since)*exp(-vNear.y/90.);
      gl_FragColor=vec4(inAir(c,vDist),1.);}`,
});

const road = material({
  depthWrite: false, depthTest: false, transparent: true, side: T.DoubleSide,
  vertexShader: `
    attribute vec4 near;attribute vec3 lane;attribute vec3 way;varying vec4 vNear;varying vec3 vLane,vWay;varying float vDist;varying vec3 vAt;
    void main(){vNear=near;vLane=lane;vWay=way;vAt=position;vec4 v=modelViewMatrix*vec4(position,1.);vDist=length(v.xyz);gl_Position=projectionMatrix*v;}`,
  fragmentShader: `
    uniform float front,time;uniform vec3 eye;varying vec4 vNear;varying vec3 vLane,vWay;varying float vDist;varying vec3 vAt;
    void main(){
      float half_=vLane.z,x=vLane.y*half_,edge=1.-smoothstep(.86,1.,abs(vLane.y));
      float since=front-vNear.x-vNear.y*.4,reach=step(vNear.y,${REACH}.),on=max(vNear.z*mix(1.,.35,reach),reach*smoothstep(0.,60.,since));
      vec3 c=vec3(.0065,.0100,.0125);float big=step(6.5,half_);
      float far=clamp(fwidth(vLane.x)/9.,0.,1.);
      // Lamps on both sides, a pool of light under each.
      float s=mod(vLane.x+step(0.,x)*17.,34.)-17.,side=abs(x)-half_*.86;
      float pool=exp(-(s*s/150.+side*side/20.));
      c+=on*vec3(1.,.62,.28)*(mix(pool*.16,.075,far)+.014)*mix(.45,1.,big);
      // White paint.
      float px=fwidth(x),line=0.;
      if(big>.5){float l=abs(mod(x+1.7,3.4)-1.7),dash=step(.45,fract(vLane.x/16.));line=(1.-smoothstep(.09,.09+px,l))*mix(dash,1.,step(half_-2.2,abs(x)))*step(abs(x),half_-.6);
        float mid=vWay.z>.5?1.-smoothstep(.10,.10+px,abs(x+half_-.7)):1.-smoothstep(.16,.16+px,abs(abs(x)-.22));c=mix(c,vec3(.75,.52,.08)*(.05+.35*on),mid*(1.-far)*.8);}
      c+=line*(1.-far)*vec3(.5,.54,.52)*(.035+.20*on);
      // Other cars: from behind you see red lamps, from the front white ones.
      if(big>.5){
        float way=vWay.z>.5?1.:sign(x),row=floor(abs(x)/3.4),v=11.+4.*hash(vec2(row,way)),u=(vLane.x-way*time*v)*way,slot=floor(u/46.),f=fract(u/46.)*46.;
        float is=step(.52,hash(vec2(slot,row*3.+way))),lx=abs(x)-(row+.5)*3.4;float away=step(0.,dot(vAt.xz-eye.xz,vWay.xy)*way);
        float tail=exp(-abs(f-30.)*mix(.9,.16,step(f,30.)))*exp(-lx*lx*2.6)*is*step(row,floor(half_/3.4)-1.);
        c+=on*tail*mix(vec3(.95,.84,.62),vec3(1.05,.045,.02),away)*(1.-far*.55);
      }
      gl_FragColor=vec4(inAir(c,vDist),edge*mix(.55,1.,on));}`,
});

const flat = (color, glint) => material({
  depthWrite: false, depthTest: false, side: T.DoubleSide,
  vertexShader: 'varying float vDist;varying vec3 vAt;void main(){vAt=position;vec4 v=modelViewMatrix*vec4(position,1.);vDist=length(v.xyz);gl_Position=projectionMatrix*v;}',
  fragmentShader: `uniform float time;uniform vec3 eye;varying float vDist;varying vec3 vAt;
    void main(){vec3 c=vec3(${color});${glint ? `
      vec2 p=vAt.xz*vec2(.05,.16);float w=sin(p.x*3.+time*.8+sin(p.y*2.1))*sin(p.y*4.7-time*1.1+sin(p.x*1.7));
      c+=vec3(.05,.042,.028)*pow(max(w,0.),6.)*exp(-vDist/2600.);c+=vec3(.004,.008,.012)*smoothstep(200.,2500.,vDist);` : ''}
      gl_FragColor=vec4(inAir(c,vDist),1.);}`,
});
const ground = flat('.0024,.0042,.0056'), park = flat('.0022,.0070,.0050'), water = flat('.0020,.0058,.0105', true);

const WIDTH = { motorway: 13, trunk: 13, primary: 14, secondary: 10.5, tertiary: 7, minor: 3.6, service: 2.4 };

/** Turns one tile into meshes, leaving out what is too far from the road for the camera to see. */
export function buildTile(tile, way, past) {
  const group = new T.Group();
  const lights = [];
  let known = 0;
  const mark = (x, z, reach) => {
    const hit = way.nearest(x, z, reach);
    return hit ? [hit.s, hit.d, past.nearest(x, z, REACH) ? 1 : 0] : null;
  };
  group.add(...flats(tile.parks, park, 1), ...flats(tile.water, water, 2), roads(tile.roads, mark));

  const v = { position: [], near: [], cell: [], face: [] };
  const push = (x, y, z, n, u, f, h, light, bright, roof) => { v.position.push(x, y, z); v.near.push(...n); v.cell.push(u, f, h); v.face.push(light, bright, roof); };
  for (const b of tile.buildings) {
    const ring = b.rings[0];
    let cx = 0, cz = 0, size = 0;
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; cx += p[0]; cz += p[1]; size += p[0] * q[1] - q[0] * p[1]; });
    cx /= ring.length; cz /= ring.length; size = Math.abs(size / 2);
    if (size < 14) continue;
    const near = mark(cx, cz, b.height > 45 ? 1500 : 430);
    // The odd shed or gate drawn over the road would stand in the car's way.
    if (!near || near[1] < 10) continue;
    const seed = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1;
    // The map knows no height for many houses; Korean low-rises have two to five floors.
    const height = b.height > 5 ? b.height : FLOOR * (2 + Math.floor(seed * (size > 90 ? 4 : 2)));
    const n = [...near, seed], bright = 0.75 + 0.5 * ((seed * 31) % 1);
    if (near[1] < REACH && !b.base) {
      lights.push(near[0] + near[1] * 0.55);
      known += near[2];
    }
    const floors = Math.max(1, Math.round((height - b.base) / FLOOR));
    for (const r of b.rings) {
      for (let i = 0; i < r.length; i += 1) {
        const p = r[i], q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (len < 0.3) continue;
        const cells = len < 2.2 ? 0.05 : Math.max(1, Math.round(len / WINDOW)), at = i * 17;
        const light = ((q[1] - p[1]) / len) * 0.8 + ((q[0] - p[0]) / len) * 0.3;
        const quad = [[p, b.base, 0, 0], [q, b.base, cells, 0], [q, height, cells, floors], [p, b.base, 0, 0], [q, height, cells, floors], [p, height, 0, floors]];
        for (const [c, y, u, f] of quad) push(c[0], y, c[1], n, u + at, f, height, light, bright, 0);
      }
    }
    const outline = b.rings.map((r) => r.map((p) => new T.Vector2(p[0], p[1])));
    const flatPoints = outline.flat();
    for (const tri of T.ShapeUtils.triangulateShape(outline[0], outline.slice(1))) {
      for (const k of tri) push(flatPoints[k].x, height, flatPoints[k].y, n, 0, 0, height, 0.6, bright, 1);
    }
  }
  if (v.position.length) {
    const mesh = new T.Mesh(geometry(v, { near: 4, cell: 3, face: 3 }), building);
    mesh.renderOrder = 10;
    group.add(mesh);
  }
  return { group, lights, known };
}

function geometry(v, sizes) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v.position, 3));
  for (const [name, size] of Object.entries(sizes)) g.setAttribute(name, new T.Float32BufferAttribute(v[name], size));
  return g;
}

function flats(list, mat, order) {
  const position = [];
  for (const rings of list) {
    const outline = rings.map((r) => r.map((p) => new T.Vector2(p[0], p[1]))), all = outline.flat();
    for (const tri of T.ShapeUtils.triangulateShape(outline[0], outline.slice(1))) for (const k of tri) position.push(all[k].x, 0, all[k].y);
  }
  if (!position.length) return [];
  const mesh = new T.Mesh(geometry({ position }, {}), mat);
  mesh.renderOrder = order;
  return [mesh];
}

function roads(list, mark) {
  const v = { position: [], near: [], lane: [], way: [] };
  const order = (r) => WIDTH[r.cls] ?? 3;
  for (const r of [...list].sort((a, b) => order(a) - order(b))) {
    const half = order(r) * (r.oneway ? 0.68 : 1), pts = [];
    r.line.forEach((p, i) => {
      if (i) { const q = r.line[i - 1], n = Math.floor(Math.hypot(p[0] - q[0], p[1] - q[1]) / 45); for (let k = 1; k <= n; k += 1) pts.push([q[0] + ((p[0] - q[0]) * k) / (n + 1), q[1] + ((p[1] - q[1]) * k) / (n + 1)]); }
      pts.push(p);
    });
    let u = 0, before = null;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
      if (i) u += Math.hypot(p[0] - a[0], p[1] - a[1]);
      const hit = mark(p[0], p[1], half > 6 ? 1500 : 600);
      const now = hit && { l: [p[0] - (dz / len) * half, p[1] + (dx / len) * half], r: [p[0] + (dz / len) * half, p[1] - (dx / len) * half], u, n: [...hit, 0], w: [dx / len, dz / len, r.oneway ? 1 : 0] };
      if (now && before) {
        for (const [c, k, side] of [[before.l, before, 1], [before.r, before, -1], [now.r, now, -1], [before.l, before, 1], [now.r, now, -1], [now.l, now, 1]]) {
          v.position.push(c[0], 0, c[1]); v.near.push(...k.n); v.lane.push(k.u, side, half); v.way.push(...k.w);
        }
      }
      before = now;
    }
  }
  const mesh = new T.Mesh(geometry(v, { near: 4, lane: 3, way: 3 }), road);
  mesh.renderOrder = 3;
  return mesh;
}

export function buildGround() {
  const mesh = new T.Mesh(new T.CircleGeometry(60000, 48).rotateX(-Math.PI / 2), ground);
  mesh.renderOrder = 0;
  mesh.frustumCulled = false;
  return mesh;
}

export function buildSky() {
  const sky = new T.Mesh(new T.SphereGeometry(1, 32, 24), material({
    side: T.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=(projectionMatrix*vec4(mat3(modelViewMatrix)*position*100.,1.));}',
    fragmentShader: `uniform float time;varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=skyAt(max(n.y,0.));
      vec2 g=vec2(atan(n.z,n.x)*90.,n.y*150.),id=floor(g),f=fract(g)-.5;float r=hash(id);
      if(r>.972&&n.y>.06)c+=vec3(.8,.9,1.)*exp(-dot(f,f)*60.)*(r-.972)*22.*(.7+.3*sin(time*2.+r*900.))*smoothstep(.06,.35,n.y);
      gl_FragColor=vec4(c,1.);}`,
  }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

/** The light the car leaves on the road. `ends` metres at both ends stay dark, so a shared film does not show a home. */
export function buildTrail(route) {
  const v = { position: [], side: [], trail: [] }, index = [];
  route.points.forEach((p, i) => {
    const a = route.points[Math.max(0, i - 1)], b = route.points[Math.min(route.points.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
    for (const k of [-1, 1]) { v.position.push(p[0], 0, p[1]); v.side.push((-dz / len) * k, (dx / len) * k, k); v.trail.push(route.s[i], route.speed[i] * 3.6); }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const g = geometry(v, { side: 3, trail: 2 });
  g.setIndex(index);
  const mat = material({
    transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: { width: { value: 2 }, ends: { value: 0 }, total: { value: route.length }, loud: { value: 1 }, lead: { value: 0 } },
    vertexShader: `attribute vec3 side;attribute vec2 trail;uniform float width;varying float k;varying vec2 vT;varying float vDist;
      void main(){k=side.z;vT=trail;vec3 p=position+vec3(side.x,0.,side.y)*width;vec4 v=modelViewMatrix*vec4(p,1.);vDist=length(v.xyz);gl_Position=projectionMatrix*v;}`,
    fragmentShader: `uniform float lead,car,ends,total,time,loud;varying float k;varying vec2 vT;varying float vDist;
      void main(){float s=vT.x;if(s>car-lead||s<ends||s>total-ends)discard;
        float core=exp(-k*k*26.),halo=exp(-k*k*3.6)-.027,fresh=exp(-(car-s)/240.);
        vec3 mint=vec3(.06,.95,.60),c=mint*halo*(.16+.30*fresh)+vec3(.72,1.,.88)*core*(.30+.30*fresh);
        c*=1.+.35*sin(s*.02-time*5.)*halo;
        gl_FragColor=vec4(c*loud*exp(-vDist*air*.25),1.);}`,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  return mesh;
}
