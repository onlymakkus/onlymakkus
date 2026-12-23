// Baut aus einem Kurs die sichtbare Welt: Obsidian-Plattformen, Pads, Ringe, Laser, Tore, Portal und die Türme am Horizont.
// Alles Gleichartige steckt in einem InstancedMesh, ein ganzer Kurs braucht dadurch nur rund ein Dutzend Zeichenaufrufe.
import * as THREE from 'three';
import { glow, seeded, shared, SKY, swarm } from './glow.js';
import { beam, laserAngle, swing, TUNING as T } from './physics.js';

const CYAN = '#38dcff', ICE = '#cfe6ff', AMBER = '#ffab2e', RED = '#ff3546';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const at = (mesh, i, x, y, z, yaw = 0, scale = ONE) => mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw), scale));

/** Quader (Oberkante bei y = 0) und darunter ein gebrochener Splitter. aPart trennt beide im Shader. */
function slab() {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0).toNonIndexed();
  const pos = [...box.attributes.position.array], nor = [...box.attributes.normal.array], part = new Array(36).fill(0);
  const ring = (r, y, turn, n = 7) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832 + turn, k = 1 + 0.16 * Math.sin(i * 2.7 + turn * 5); return [Math.cos(a) * r * k, y - 0.1 * Math.sin(i * 1.9 + turn), Math.sin(a) * r * k]; });
  const rings = [ring(0.43, 0.02, 0.2), ring(0.3, -0.42, 0.5), ring(0.13, -0.8, 0.7)], tip = [0.04, -1.15, -0.03];
  const tri = (...v) => { for (const p of v) { pos.push(...p); nor.push(0, -1, 0); part.push(1); } };
  for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) {
    const a = rings[k][i], b = rings[k][(i + 1) % 7], c = rings[k + 1][i], d = rings[k + 1][(i + 1) % 7];
    tri(a, b, d); tri(a, d, c);
  }
  for (let i = 0; i < 7; i++) tri(rings[2][i], rings[2][(i + 1) % 7], tip);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  return g;
}

const obsidian = () => new THREE.ShaderMaterial({
  uniforms: shared, transparent: true, side: THREE.DoubleSide,
  vertexShader: `
    attribute float aPart; attribute vec3 iColor; attribute vec4 iSize; attribute vec4 iState;
    varying vec3 vPos, vWorld; varying float vDepth; flat varying vec3 vSize, vN, vColor, vAxis; flat varying float vPart; flat varying vec4 vState;
    void main() {
      vec3 p = aPart > 0.5 ? vec3(position.x * iSize.x, -iSize.y + position.y * iSize.w, position.z * iSize.z) : position * iSize.xyz;
      vPos = p + vec3(0.0, aPart > 0.5 ? 0.0 : iSize.y * 0.5, 0.0); vSize = iSize.xyz * 0.5; vPart = aPart; vColor = iColor; vState = iState; vAxis = abs(normal);
      vDepth = aPart > 0.5 ? -position.y : 0.0;
      vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
      vN = normalize(mat3(instanceMatrix) * normal); vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  // iState: x Blinken 0..1, y Deckkraft, z Kantenstärke, w Zufall
  fragmentShader: `
    uniform float uTime, uFog; ${SKY}
    varying vec3 vPos, vWorld; varying float vDepth; flat varying vec3 vSize, vN, vColor, vAxis; flat varying float vPart; flat varying vec4 vState;
    float line(float d, float w) { float f = fwidth(d) + 1e-5; float half_ = max(w, f * 0.75); return (1.0 - smoothstep(half_ - f * 0.5, half_ + f, d)) * min(1.0, w / half_ * 1.7); }
    void main() {
      if (vState.y < 0.02) discard;
      vec3 V = normalize(cameraPosition - vWorld), N = vN;
      if (vPart > 0.5) { vec3 n = cross(dFdx(vWorld), dFdy(vWorld)); N = n / max(length(n), 1e-9); }
      if (dot(N, V) < 0.0) N = -N;
      // Muscheliger Bruch: flache Bögen um einen Punkt neben der Fläche, nur in der Spiegelung zu sehen
      if (vPart < 0.5) {
        vec2 q = vAxis.y > 0.5 ? vPos.xz : vAxis.x > 0.5 ? vPos.zy : vPos.xy;
        vec2 o = q - vec2(sin(vState.w * 40.0), cos(vState.w * 27.0)) * (vSize.xz + 1.2);
        float r = length(o), arc = sin(r * 2.3 + sin(r * 0.9 + atan(o.y, o.x) * 3.0) * 1.6);
        N = normalize(N + vec3(o.x, 0.0, o.y) / (r + 0.1) * arc * 0.085);
      }
      float fres = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.0);
      vec3 R = reflect(-V, N);
      vec3 body = vec3(0.021, 0.024, 0.032) + vec3(0.02, 0.022, 0.028) * max(N.y, 0.0);
      vec3 c = body + skyColor(R) * (0.24 + 1.1 * fres);
      c += vec3(0.75, 0.86, 1.0) * pow(max(dot(R, normalize(vec3(-0.4, 0.75, -0.5))), 0.0), 60.0) * 0.3;
      float a = 0.86 + 0.14 * fres;
      vec3 neon = vColor * (1.0 + vState.x * 1.6);
      if (vPart < 0.5) {
        vec3 e = vSize - abs(vPos);
        float da = vAxis.x > 0.5 ? e.z : e.x, db = vAxis.y > 0.5 ? e.z : e.y;
        float top = vAxis.y > 0.5 ? step(0.5, vN.y) : 0.0;
        float d = max(min(da, db), 0.0);
        // Oben hell, senkrechte Kanten halb, unten schwach
        float weight = top > 0.5 ? 1.0 : (db < da ? (vPos.y > 0.0 ? 1.0 : 0.22) : 0.42);
        float edge = line(d, 0.045) * weight * vState.z, halo = exp(-d * 4.5) * (top > 0.5 ? 0.2 : 0.07) * vState.z;
        c += neon * (edge * 1.9 + halo);
        c += neon * vState.x * 0.15;
        a = max(a, edge);
      } else {
        c += vColor * vState.z * exp(-vDepth * 5.0) * 0.05;
        a = 0.93;
      }
      float dist = distance(cameraPosition, vWorld), clear = exp(-uFog * uFog * dist * dist);
      // Fast von der Seite gesehene Flächen liefern einzelne Ausreißer, die das Nachleuchten zu hellen Flecken aufbläst
      c = mix(skyColor(-V), clamp(c, 0.0, 6.0), clear);
      gl_FragColor = vec4(c, a * vState.y);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

const EDGE = { glass: CYAN, mover: ICE, crumble: AMBER, wall: CYAN };

export class World {
  constructor(course) {
    this.course = course;
    this.group = new THREE.Group();
    this.materials = [];
    this.#slabs();
    this.#pads(); this.#rings(); this.#lasers(); this.#gates();
  }
  #add(mesh, order = 2) { mesh.renderOrder = order; this.group.add(mesh); if (!this.materials.includes(mesh.material)) this.materials.push(mesh.material); return mesh; }

  // ---------- Plattformen, Torpfeiler, Lasernaben, ferne Türme ----------
  #slabs() {
    const { course } = this, rnd = seeded(course.id), list = [];
    const put = (x, y, z, yaw, w, h, l, { depth = 0.001, color = CYAN, edge = 1, opacity = 1 } = {}) => list.push({ x, y, z, yaw, size: [w, h, l, depth], color, edge, opacity, seed: rnd() }) - 1;

    // Türme weit draußen, außer Reichweite des Kurses
    const mid = course.route.reduce((m, p) => [m[0] + p.x, m[1] + p.z], [0, 0]).map((v) => v / course.route.length);
    this.center = new THREE.Vector3(mid[0], 0, mid[1]);
    this.size = Math.max(...course.route.map((p) => Math.hypot(p.x - mid[0], p.z - mid[1])));
    for (let i = 0; i < 64; i++) {
      const a = rnd() * 6.2832, r = this.size + 55 + rnd() ** 1.4 * 150, w = 7 + rnd() * 16, top = -28 + rnd() ** 2 * 85;
      put(mid[0] + Math.cos(a) * r, top, mid[1] + Math.sin(a) * r, rnd() * 3, w, 90 + top, w * (0.6 + rnd() * 0.8), { color: rnd() < 0.18 ? AMBER : course.sky.wave, edge: 0.55 });
    }
    // Hinten beginnen: so liegt beim Blick nach vorn immer das Nähere über dem Ferneren
    this.slot = [];
    const gates = new Map(course.gates.map((g) => [g.block, g]));
    for (let i = course.blocks.length - 1; i >= 0; i--) {
      const b = course.blocks[i];
      const goal = b.id === course.finish.block;
      this.slot[b.id] = put(b.x, b.y, b.z, b.yaw, b.hx * 2, b.th, b.hz * 2, {
        depth: b.kind === 'wall' ? 0.001 : (b.crumble ? 0.5 : 1.3) + Math.min(b.hx, b.hz) * (b.crumble ? 0.4 : 0.95), color: goal ? '#ffffff' : EDGE[b.kind],
      });
      const g = gates.get(b.id);
      if (g) {
        const w = Math.min(b.hx, 3.6) - 0.35, rx = Math.cos(g.yaw), rz = -Math.sin(g.yaw);
        for (const s of [-1, 1]) put(g.x + rx * w * s, g.y + 4.6, g.z + rz * w * s, g.yaw, 0.42, 4.6, 0.7);
        put(g.x, g.y + 5.05, g.z, g.yaw, w * 2 + 1.1, 0.45, 0.7);
        g.half = w;
      }
    }
    for (const l of course.lasers) put(l.x, l.y + (l.fan ? 0.4 : 0.28), l.z, l.yaw, 0.8, l.fan ? 0.8 : l.y - l.base + 0.28, 0.8, { color: RED });

    const g = slab(), n = list.length, color = new THREE.Color();
    const cols = new Float32Array(n * 3), sizes = new Float32Array(n * 4);
    this.state = new Float32Array(n * 4);
    this.slabs = new THREE.InstancedMesh(g, obsidian(), n);
    list.forEach((o, i) => {
      color.set(o.color).toArray(cols, i * 3); sizes.set(o.size, i * 4);
      this.state.set([0, o.opacity, o.edge, o.seed], i * 4);
      at(this.slabs, i, o.x, o.y, o.z, o.yaw);
    });
    g.setAttribute('iColor', new THREE.InstancedBufferAttribute(cols, 3));
    g.setAttribute('iSize', new THREE.InstancedBufferAttribute(sizes, 4));
    this.stateAttr = new THREE.InstancedBufferAttribute(this.state, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iState', this.stateAttr);
    this.slabs.frustumCulled = false;
    this.#add(this.slabs, 1);
  }

  #pads() {
    const { pads, blocks } = this.course;
    this.disc = this.#add(swarm(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), glow(`
      float r = length(vUv - 0.5) * 2.0, w = fract(r * 2.4 - uTime * 1.5);
      a = (smoothstep(1.0, 0.94, r) * smoothstep(0.84, 0.9, r) * 1.5 + smoothstep(0.55, 1.0, w) * (1.0 - r) * 0.75 + smoothstep(0.24, 0.0, r) * 0.5) * (0.7 + vState * 1.6);
      c = mix(c, vec3(1.0), smoothstep(0.3, 0.0, r) * 0.6);`), pads.length, CYAN));
    this.column = this.#add(swarm(new THREE.CylinderGeometry(1, 0.9, 1, 28, 1, true).translate(0, 0.5, 0), glow(`
      float s = fract(vUv.y * 2.0 - uTime * 0.9);
      a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.2) * (0.2 + 0.3 * smoothstep(0.8, 1.0, s)) * (1.0 + vState * 3.0);`), pads.length, CYAN), 4);
    pads.forEach((p, i) => { const b = blocks[p.block]; this.#padAt(i, p, b.x, b.y, b.z); });
  }
  #padAt(i, p, x, y, z) {
    at(this.disc, i, x + p.ox, y + 0.03, z + p.oz, 0, S.set(p.r, 1, p.r));
    at(this.column, i, x + p.ox, y + 0.03, z + p.oz, 0, S.set(p.r * 0.92, 2.6, p.r * 0.92));
    this.disc.instanceMatrix.needsUpdate = this.column.instanceMatrix.needsUpdate = true;
  }

  #rings() {
    const { rings } = this.course;
    this.hoop = this.#add(swarm(new THREE.TorusGeometry(1.75, 0.085, 8, 56), glow('a = 1.0 - 0.8 * vState; c = mix(c, vec3(1.0), 0.25) * 1.5;'), rings.length, '#3f8cff'));
    this.film = this.#add(swarm(new THREE.CircleGeometry(1.72, 40), glow(`
      float r = length(vUv - 0.5) * 2.0;
      a = (0.1 + 0.55 * pow(r, 7.0) + 0.3 * smoothstep(0.75, 1.0, fract(r * 1.6 + uTime * 0.8)) * r) * (1.0 - vState);`), rings.length, '#3f8cff'), 4);
    rings.forEach((r, i) => { at(this.hoop, i, r.x, r.y, r.z, r.yaw); at(this.film, i, r.x, r.y, r.z, r.yaw); });
  }

  #lasers() {
    const n = this.course.lasers.reduce((s, l) => s + l.arms, 0), geo = (r) => new THREE.CylinderGeometry(r, r, 1, 8, 1, true).translate(0, 0.5, 0);
    this.core = this.#add(swarm(geo(0.055), glow('c = mix(c, vec3(1.0, 0.85, 0.8), 0.35) * 1.9;'), n, RED), 4);
    this.halo = this.#add(swarm(geo(0.34), glow('float f = abs(dot(vN, vView)); a = pow(f, 3.0) * (0.42 + 0.08 * sin(uTime * 40.0 + vUv.y * 30.0));', { side: THREE.FrontSide }), n, RED), 4);
    // Roter Kreis: so weit reicht ein flach kreisender Laser
    const flat = this.course.lasers.filter((l) => !l.fan);
    this.reach = this.#add(swarm(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), glow('float r = length(vUv - 0.5) * 2.0; a = smoothstep(1.0, 0.985, r) * smoothstep(0.955, 0.98, r) * 0.5 + pow(r, 6.0) * 0.07;'), flat.length, RED));
    flat.forEach((l, i) => at(this.reach, i, l.x, l.base + 0.02, l.z, 0, S.set(l.length, 1, l.length)));
  }

  #gates() {
    const { gates, finish } = this.course;
    this.field = this.#add(swarm(new THREE.PlaneGeometry(1, 1), glow(`
      float scan = smoothstep(0.93, 1.0, fract(vUv.y * 6.0 - uTime * 0.6)), side = pow(abs(vUv.x - 0.5) * 2.0, 5.0);
      a = (0.05 + scan * 0.16 + side * 0.22) * (1.0 - 0.75 * vState) + vState * 0.05 * side;`), gates.length, CYAN), 4);
    gates.forEach((g, i) => at(this.field, i, g.x, g.y + 2.3, g.z, g.yaw, S.set(g.half * 2, 4.6, 1)));
    const { x, y, z, yaw } = finish;
    this.portal = this.#add(swarm(new THREE.TorusGeometry(2.55, 0.12, 10, 72), glow('a = 1.0 - 0.5 * vState; c = mix(c, vec3(1.0), 0.5 - 0.4 * vState) * (1.7 - vState);'), 1, CYAN));
    this.swirl = this.#add(swarm(new THREE.CircleGeometry(2.5, 56), glow(`
      vec2 p = (vUv - 0.5) * 2.0; float r = length(p), t = atan(p.y, p.x);
      float arms = sin(t * 3.0 + r * 9.0 - uTime * 3.2) * 0.5 + 0.5;
      a = smoothstep(1.0, 0.97, r) * (0.16 + pow(arms, 4.0) * 0.6 * r + pow(r, 8.0) * 0.7) * (1.0 - 0.85 * vState);
      c = mix(c, vec3(1.0, 0.72, 0.3), pow(arms, 3.0) * (1.0 - r) * 0.9);`), 1, CYAN), 4);
    this.mast = this.#add(swarm(new THREE.CylinderGeometry(1.1, 1.1, 1, 20, 1, true).translate(0, 0.5, 0), glow('float f = abs(dot(vN, vView)); a = pow(f, 2.5) * (1.0 - vUv.y) * 0.3;'), 1, this.course.sky.wave), 4);
    at(this.portal, 0, x, y + 2.75, z, yaw); at(this.swirl, 0, x, y + 2.75, z, yaw); at(this.mast, 0, x, y + 5, z, 0, S.set(1, 90, 1));
  }

  /** Einmal je Bild. t ist die Spielzeit, passend zur Physik. */
  update(sim, t, clock) {
    const { course, state, slabs } = this;
    for (const b of course.blocks) {
      const i = this.slot[b.id], live = sim.blocks[b.id];
      if (b.move) {
        const s = swing(b.move, t), x = b.x + b.move.dir[0] * s, y = b.y + b.move.dir[1] * s, z = b.z + b.move.dir[2] * s;
        at(slabs, i, x, y, z, b.yaw);
        course.pads.forEach((p, k) => { if (p.block === b.id) this.#padAt(k, p, x, y, z); });
      } else if (b.crumble) {
        let blink = 0, alpha = 1, drop = 0, turn = 0;
        if (live.touched !== null) {
          const age = t - live.touched;
          if (age < T.crumble) { blink = 0.35 + 0.65 * +(Math.sin(age * age * 70 + age * 22) > 0); drop = 0.05 * Math.sin(age * 90); }
          else { const f = age - T.crumble; drop = -14 * f * f; turn = f * 1.3; alpha = Math.max(0, 1 - f * 1.7); }
          if (age > T.crumbleBack - 0.35) { drop = 0; turn = 0; alpha = 1 - (T.crumbleBack - age) / 0.35; }
        }
        at(slabs, i, b.x, b.y + drop, b.z, b.yaw + turn * 0.2);
        state[i * 4] = blink; state[i * 4 + 1] = Math.min(1, Math.max(0, alpha));
      }
    }
    slabs.instanceMatrix.needsUpdate = true; this.stateAttr.needsUpdate = true;

    let k = 0;
    for (const l of course.lasers) for (let i = 0; i < l.arms; i++, k++) {
      const d = beam(l, laserAngle(l, t) + (i / l.arms) * Math.PI * 2);
      M.compose(P.set(l.x, l.y, l.z), Q.setFromUnitVectors(Y, DIR.set(...d)), S.set(1, l.length, 1));
      this.core.setMatrixAt(k, M); this.halo.setMatrixAt(k, M);
    }
    this.core.instanceMatrix.needsUpdate = this.halo.instanceMatrix.needsUpdate = true;

    course.rings.forEach((_, i) => { const used = t - sim.rings[i], v = used < T.ringBack ? 1 : 0; this.hoop.setState(i, v); this.film.setState(i, v); });
    course.gates.forEach((g, i) => this.field.setState(i, g.index <= sim.gate ? 1 : 0));
    course.pads.forEach((_, i) => { const v = Math.max(0, 1 - (clock - (this.hit?.[i] ?? -9)) * 2.5); this.disc.setState(i, v); this.column.setState(i, v); });
  }
  /** Nach dem Zieleinlauf steht die Kamera dicht am Portal, darum leuchtet es dann schwächer */
  arrive(on) { this.portal.setState(0, +on); this.swirl.setState(0, +on); }
  padHit(pad, clock) { (this.hit ??= {})[this.course.pads.indexOf(pad)] = clock; }

  dispose() {
    this.group.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); });
    for (const m of this.materials) m.dispose();
  }
}
/** Himmelskuppel: Sterne, Glut am Horizont, darüber die Signalkurve, unten ein Raster im Nichts */
export function createSky() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform vec3 uWave; ${SKY}
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir), c = skyColor(d);
        float az = atan(d.x, -d.z);
        if (d.y > 0.0) {
          vec2 g = vec2(az * 34.0 * sqrt(1.0 - d.y * d.y * 0.8), d.y * 42.0), id = floor(g), f = fract(g) - 0.5;
          float h = hash(id); vec2 o = vec2(hash(id + 7.0), hash(id + 13.0)) * 0.7 - 0.35;
          c += vec3(0.8, 0.88, 1.0) * step(0.86, h) * smoothstep(0.085, 0.0, length(f - o)) * (0.35 + 0.65 * fract(h * 57.0)) * smoothstep(0.02, 0.3, d.y) * (0.75 + 0.25 * sin(uTime * 2.0 + h * 90.0));
        }
        // Signalkurve: läuft langsam um den ganzen Horizont, an zwei Stellen schlägt sie stark aus
        float env = 0.1 + pow(0.5 + 0.5 * sin(az * 2.0 + 0.6), 6.0), t = uTime * 0.35;
        float w = 0.13 + env * 0.075 * (sin(az * 38.0 + t * 5.0) * 0.6 + sin(az * 61.0 - t * 7.0) * 0.4) * (0.75 + 0.25 * sin(az * 9.0 + t));
        float slope = fwidth(w) + fwidth(d.y), l = abs(d.y - w);
        c += uWave * (smoothstep(slope * 1.4, 0.0, l) * 0.75 + exp(-l * 60.0) * 0.1) * (0.25 + env * 0.75);
        if (d.y < -0.02) {
          vec2 p = cameraPosition.xz + d.xz * (70.0 + cameraPosition.y) / -d.y;
          vec2 q = abs(fract(p / 24.0) - 0.5), fw = fwidth(p / 24.0);
          vec2 e = smoothstep(fw * 1.5, vec2(0.0), 0.5 - q) * min(vec2(1.0), 0.05 / max(fw, vec2(0.001)));
          vec2 cell = floor(p / 24.0 + 0.5);
          float runX = smoothstep(0.93, 1.0, fract(p.x / 190.0 - uTime * 0.12 + hash(vec2(cell.y, 3.0)))), runZ = smoothstep(0.93, 1.0, fract(p.y / 190.0 + uTime * 0.1 + hash(vec2(cell.x, 9.0))));
          float far = smoothstep(-0.02, -0.4, d.y);
          c += uWave * (max(e.x, e.y) * 0.045 + e.y * runX * 0.7 + e.x * runZ * 0.7) * far;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}
