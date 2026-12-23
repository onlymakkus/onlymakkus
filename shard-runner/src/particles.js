// Funken, Splitter, Lichtringe, Klingenspuren und Projektile. Alle Puffer sind fest, im Kampf entsteht kein Müll.
import * as THREE from 'three';
import { TUNING } from './combat.js';
import { Forge, FX_LAYER, glow, v3 } from './glass.js';

const O = new THREE.Object3D(), C = new THREE.Color(), D = v3();

/** Funken als kurze Striche in Flugrichtung */
export class Sparks {
  constructor(max = 520) {
    this.max = max; this.next = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.rgb = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.pull = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.p = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.p); g.setAttribute('color', this.c);
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** n Funken ab `at`, Tempo in alle Richtungen plus `push` */
  burst(at, n, color, { speed = 9, up = 3, life = 0.45, push = null, fall = 20, spread = 0.15 } = {}) {
    C.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.next, j = i * 3; this.next = (i + 1) % this.max;
      const a = Math.random() * 6.2832, h = Math.random() * 2 - 1, r = Math.sqrt(1 - h * h), v = speed * (0.25 + Math.random() * 0.9), hot = Math.random() * 0.4;
      D.set(Math.cos(a) * r, h, Math.sin(a) * r);
      this.pos[j] = at.x + D.x * spread; this.pos[j + 1] = Math.max(0.05, at.y + D.y * spread); this.pos[j + 2] = at.z + D.z * spread;
      this.vel[j] = D.x * v + (push?.x ?? 0); this.vel[j + 1] = D.y * v + up; this.vel[j + 2] = D.z * v + (push?.z ?? 0);
      this.rgb[j] = C.r * 1.2 + hot; this.rgb[j + 1] = C.g * 1.2 + hot; this.rgb[j + 2] = C.b * 1.2 + hot;
      this.life[i] = this.span[i] = life * (0.4 + Math.random() * 0.9); this.pull[i] = fall;
    }
  }
  update(dt) {
    const { pos, vel, life, span, rgb, pull } = this, p = this.p.array, c = this.c.array;
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const j = i * 3, o = i * 6, on = life[i] > 0;
      if (on) {
        any = true; life[i] -= dt; vel[j + 1] -= pull[i] * dt;
        const drag = Math.exp(-1.6 * dt); vel[j] *= drag; vel[j + 2] *= drag;
        for (let k = 0; k < 3; k++) pos[j + k] += vel[j + k] * dt;
        if (pos[j + 1] < 0.03 && pos[j] ** 2 + pos[j + 2] ** 2 < 480) { pos[j + 1] = 0.03; vel[j + 1] *= -0.4; }
      }
      const f = Math.max(0, life[i] / span[i]);
      for (let k = 0; k < 3; k++) { p[o + k] = pos[j + k]; p[o + 3 + k] = pos[j + k] - (on ? vel[j + k] * 0.03 : 0); c[o + k] = rgb[j + k] * f; c[o + 3 + k] = rgb[j + k] * f * 0.1; }
    }
    this.mesh.visible = any;
    if (any) { this.p.needsUpdate = true; this.c.needsUpdate = true; }
  }
}

/** Obsidian-Splitter, die fallen, abprallen und liegen bleiben */
export class Debris {
  constructor(skin, max = 90) {
    const f = new Forge(); f.ink('#262a36').gem([0, 0, 0], [0.5, 1, 0.3], { sides: 4, up: 0.64 }).ink('#ff7a2a', 1.4).slab([0, 0, 0.12], [0.05, 0.8, 0.2]);
    this.max = max; this.next = 0; this.list = Array.from({ length: max }, () => ({ life: 0, p: v3(), v: v3(), r: new THREE.Euler(), s: v3(), size: 0 }));
    this.mesh = new THREE.InstancedMesh(f.geometry(), skin, max); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  burst(at, n, { speed = 7, size = 0.22, up = 5 } = {}) {
    for (let k = 0; k < n; k++) {
      const d = this.list[this.next]; this.next = (this.next + 1) % this.max;
      const a = Math.random() * 6.2832, v = speed * (0.3 + Math.random());
      d.p.set(at.x + Math.cos(a) * 0.3, at.y, at.z + Math.sin(a) * 0.3); d.v.set(Math.cos(a) * v, up * (0.4 + Math.random()), Math.sin(a) * v);
      d.s.set(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7); d.size = size * (0.4 + Math.random() * 1.2); d.life = 1.1 + Math.random() * 1.1;
    }
  }
  update(dt) {
    let any = false;
    this.list.forEach((d, i) => {
      if (d.life > 0) {
        any = true; d.life -= dt; d.v.y -= 22 * dt; d.p.addScaledVector(d.v, dt);
        if (d.p.y < 0.06 && Math.hypot(d.p.x, d.p.z) < TUNING.arena + 1) { d.p.y = 0.06; d.v.y *= -0.38; d.v.x *= 0.62; d.v.z *= 0.62; d.s.multiplyScalar(0.55); }
        d.r.x += d.s.x * dt; d.r.y += d.s.y * dt; d.r.z += d.s.z * dt;
      }
      O.position.copy(d.p); O.rotation.copy(d.r); O.scale.setScalar(d.life > 0 ? d.size * Math.min(1, d.life * 2.5) : 0); O.updateMatrix(); this.mesh.setMatrixAt(i, O.matrix);
    });
    this.mesh.visible = any; if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Kurze Lichtzeichen: `star` (Einschlag), `ring` (stehend zur Kamera) oder `floor` (flach am Boden) */
export class Flashes {
  constructor(count = 14) {
    const g = new THREE.PlaneGeometry(2, 2);
    this.group = new THREE.Group();
    this.list = Array.from({ length: count }, () => {
      const u = { uT: { value: 1 }, uKind: { value: 0 }, uTone: { value: new THREE.Color() }, uSeed: { value: 0 } };
      const mesh = new THREE.Mesh(g, glow(`
        vec2 q = vUv * 2.0 - 1.0; float d = length(q), an = atan(q.y, q.x), f = 1.0 - uT;
        if (uKind < 0.5) {
          float rays = pow(abs(cos(an * 2.0 + uSeed)), 26.0) + 0.55 * pow(abs(cos(an * 3.0 + uSeed * 2.3)), 40.0);
          float len = 1.0 - pow(uT, 2.0) * 0.4;
          a = (rays * smoothstep(len, 0.0, d) * 0.9 + smoothstep(0.34 * f + 0.02, 0.0, d) * 1.6) * f * smoothstep(1.0, 0.75, d);
        } else {
          float R = 0.12 + 0.84 * (1.0 - pow(f, 2.6)), w = 0.015 + 0.09 * f;
          a = (smoothstep(w, 0.0, abs(d - R)) + smoothstep(0.3, 0.0, R - d) * step(d, R) * 0.28) * f;
        }
        c = mix(uTone, vec3(1.0), f * f * 0.45) * 1.05;`, { uniforms: u, head: 'uniform float uT, uKind, uSeed; uniform vec3 uTone;' }));
      mesh.visible = false; mesh.layers.set(FX_LAYER); mesh.frustumCulled = false; this.group.add(mesh);
      return { mesh, u, t: 1, span: 1, kind: '' };
    });
    this.next = 0;
  }
  fire(kind, at, size, color, span = 0.3) {
    const f = this.list[this.next]; this.next = (this.next + 1) % this.list.length;
    f.kind = kind; f.t = 0; f.span = span; f.u.uKind.value = kind === 'star' ? 0 : 1; f.u.uTone.value.set(color); f.u.uSeed.value = Math.random() * 3;
    f.mesh.position.set(at.x, kind === 'floor' ? 0.08 : at.y, at.z); f.mesh.scale.setScalar(size); f.mesh.rotation.set(-Math.PI / 2, 0, 0);
  }
  update(dt, camera) {
    for (const f of this.list) {
      f.t += dt / f.span; f.mesh.visible = f.t < 1; f.u.uT.value = Math.min(1, f.t);
      if (f.mesh.visible && f.kind !== 'floor') f.mesh.quaternion.copy(camera.quaternion);
    }
  }
}

/** Leuchtband, das eine Klinge hinter sich herzieht. Zwischenstücke werden gerundet. */
const LEN = 16, FINE = 4;
export class BladeTrail {
  constructor(color, power = 1) {
    this.pts = Array.from({ length: LEN }, () => ({ a: v3(), b: v3(), on: 0 })); this.fresh = true; this.power = power;
    const rows = (LEN - 1) * FINE + 1, g = new THREE.BufferGeometry(), uv = [], idx = [];
    for (let i = 0; i < rows; i++) { uv.push(i / (rows - 1), 0, i / (rows - 1), 1); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    this.rows = rows; this.attr = new THREE.BufferAttribute(new Float32Array(rows * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.attr); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(rows * 6).fill(0.577), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.u = { uAlpha: { value: 0 }, uTone: { value: new THREE.Color(color) } };
    this.mesh = new THREE.Mesh(g, glow('float y = vUv.y, f = 1.0 - vUv.x; float e = smoothstep(0.8, 1.0, y); c = mix(uTone, vec3(1.0), e * f * 0.6) * (1.0 + e); a = (0.02 + 0.2 * y * y * y + e * 0.6) * f * f * uAlpha;', { uniforms: this.u, head: 'uniform float uAlpha; uniform vec3 uTone;' }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.alpha = 0; this.clock = 0;
  }
  update(dt, blade, on) {
    this.alpha += ((on ? this.power : 0) - this.alpha) * Math.min(1, dt * (on ? 40 : 9));
    const { pts } = this, head = pts[0];
    blade.node.updateWorldMatrix(true, false);
    A.copy(blade.from).applyMatrix4(blade.node.matrixWorld); B.copy(blade.to).applyMatrix4(blade.node.matrixWorld);
    if (this.fresh) { for (const p of pts) { p.a.copy(A); p.b.copy(B); } this.fresh = false; }
    this.clock += dt;
    if (this.clock > 1 / 90) { this.clock = 0; const last = pts.pop(); pts.unshift(last); last.a.copy(A); last.b.copy(B); } else { head.a.copy(A); head.b.copy(B); }
    this.mesh.visible = this.alpha > 0.02; this.u.uAlpha.value = this.alpha;
    if (!this.mesh.visible) return;
    const out = this.attr.array;
    for (let i = 0, o = 0; i < this.rows; i++) {
      const k = Math.min(LEN - 2, Math.floor(i / FINE)), t = i / FINE - k, q = [pts[Math.max(0, k - 1)], pts[k], pts[k + 1], pts[Math.min(LEN - 1, k + 2)]];
      for (const s of ['a', 'b']) for (const x of ['x', 'y', 'z']) out[o++] = curve(q[0][s][x], q[1][s][x], q[2][s][x], q[3][s][x], t);
    }
    this.attr.needsUpdate = true;
  }
}
const A = v3(), B = v3();
const curve = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Projektile: ein Zeichenaufruf für alle, dazu Lichtpunkte am Boden für die Tiefe */
const MAX = 440, AMBER = new THREE.Color('#ffa51f'), RED = new THREE.Color('#ff2338'), CYAN = new THREE.Color('#2fc8ff');
export class Shots {
  constructor() {
    const ball = glow(`
      float f = abs(dot(normalize(vN), vV)); float core = smoothstep(0.86, 0.97, f), rim = smoothstep(0.5, 0.05, f);
      c = vTone * (0.62 + 0.55 * rim) + mix(vTone, vec3(1.0), 0.65) * core * 0.75; a = 1.0;`, { head: 'varying vec3 vTone;', vertex: 'vTone = instanceColor;', additive: false });
    ball.depthWrite = true;
    const spot = glow('float d = length(vUv * 2.0 - 1.0); c = vTone; a = smoothstep(1.0, 0.0, d) * 0.5 + smoothstep(0.1, 0.0, abs(d - 0.62)) * 0.55;', { head: 'varying vec3 vTone;', vertex: 'vTone = instanceColor;' });
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.balls = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 2), ball, MAX); this.spots = new THREE.InstancedMesh(flat, spot, MAX);
    this.group = new THREE.Group(); this.group.add(this.balls, this.spots);
    for (const m of [this.balls, this.spots]) { m.frustumCulled = false; for (let i = 0; i < MAX; i++) m.setColorAt(i, RED); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    this.balls.layers.set(FX_LAYER); this.spots.layers.set(FX_LAYER); this.spots.renderOrder = 2;
  }
  update(bullets) {
    const n = Math.min(MAX, bullets.length); this.balls.count = this.spots.count = n; this.group.visible = n > 0;
    for (let i = 0; i < n; i++) {
      const s = bullets[i], tone = s.mine ? CYAN : s.parry ? AMBER : RED, long = s.lance ? 6 : s.mine ? 2.6 : 1.35;
      O.rotation.set(0, Math.atan2(s.vx, s.vz), 0); O.position.set(s.x, s.y, s.z); O.scale.set(s.r * (s.lance ? 0.3 : 0.9), s.r * (s.lance ? 0.3 : 0.9), s.r * long); O.updateMatrix(); this.balls.setMatrixAt(i, O.matrix); this.balls.setColorAt(i, tone);
      O.position.y = 0.06; O.scale.set(s.r * 1.7, 1, s.r * 1.7); O.updateMatrix(); this.spots.setMatrixAt(i, O.matrix); this.spots.setColorAt(i, tone);
    }
    if (n) for (const m of [this.balls, this.spots]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}
