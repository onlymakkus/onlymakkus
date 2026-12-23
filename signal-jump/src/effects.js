// Schweif, Funken, Druckwellen und Speed-Lines. Alle Puffer sind fest angelegt, im Lauf entsteht kein Müll.
import * as THREE from 'three';
import { glow, swarm } from './glow.js';

const LEN = 30, v3 = () => new THREE.Vector3(), SIDE = v3(), EYE = v3();

/** Leuchtband, das einem Punkt am Runner nachweht und sich immer zur Kamera dreht */
export class Trail {
  constructor(width, sag = 0) {
    this.width = width; this.sag = sag; this.clock = 0;
    this.points = Array.from({ length: LEN }, v3);
    const g = new THREE.BufferGeometry(), index = [], uv = [];
    for (let i = 0; i < LEN; i++) { uv.push(0, i / (LEN - 1), 1, i / (LEN - 1)); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    this.buffer = new THREE.BufferAttribute(new Float32Array(LEN * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.buffer);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(LEN * 6), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    this.uniforms = { uAlpha: { value: 0 }, uTint: { value: new THREE.Color('#38dcff') } };
    const m = glow(`
      float x = min(1.0, abs(vUv.x * 2.0 - 1.0)), y = clamp(1.0 - vUv.y, 0.0, 1.0);
      c = mix(uTint, vec3(1.0), smoothstep(0.4, 0.0, x) * y * 0.6);
      a = (1.0 - x * x) * y * sqrt(y) * uAlpha * (0.8 + 0.2 * sin(vUv.y * 40.0 - uTime * 18.0));`, { head: 'uniform float uAlpha; uniform vec3 uTint;', uniforms: this.uniforms });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  reset(at) { for (const p of this.points) p.copy(at); }
  update(at, camera, dt, alpha, tint, clock) {
    this.uniforms.uAlpha.value = alpha; this.uniforms.uTint.value.lerp(tint, 1 - Math.exp(-14 * dt));
    this.clock += dt * 60;
    while (this.clock >= 1) { this.clock--; const last = this.points.pop(); this.points.unshift(last.copy(at)); }
    this.points[0].copy(at);
    const a = this.buffer.array;
    for (let i = 0; i < LEN; i++) {
      const p = this.points[i], q = this.points[Math.min(LEN - 1, i + 1)], o = this.points[Math.max(0, i - 1)];
      if (i) { p.y -= this.sag * dt * (i / LEN); p.x += Math.sin(clock * 9 + i * 0.5) * this.sag * dt * 0.35; }
      SIDE.subVectors(o, q).cross(EYE.subVectors(camera, p));
      const l = SIDE.length(); if (l > 1e-5) SIDE.multiplyScalar((this.width * (1 - (i / LEN) * 0.6)) / l);
      a[i * 6] = p.x - SIDE.x; a[i * 6 + 1] = p.y - SIDE.y; a[i * 6 + 2] = p.z - SIDE.z;
      a[i * 6 + 3] = p.x + SIDE.x; a[i * 6 + 4] = p.y + SIDE.y; a[i * 6 + 5] = p.z + SIDE.z;
    }
    this.buffer.needsUpdate = true;
  }
}

/** Funken als kurze Striche in Flugrichtung, ein Zeichenaufruf für alle */
export class Sparks {
  constructor(max = 320) {
    this.max = max; this.next = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.rgb = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.pull = new Float32Array(max);
    const g = new THREE.BufferGeometry(), attr = () => new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.p = attr(); this.c = attr();
    g.setAttribute('position', this.p); g.setAttribute('color', this.c);
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  emit(x, y, z, vx, vy, vz, color, life, pull = 22) {
    const i = this.next, j = i * 3; this.next = (i + 1) % this.max;
    this.pos.set([x, y, z], j); this.vel.set([vx, vy, vz], j); this.rgb.set([color.r, color.g, color.b], j);
    this.life[i] = this.span[i] = life * (0.6 + Math.random() * 0.7); this.pull[i] = pull;
  }
  /** n Funken aus einem Punkt: spread seitlich, lift nach oben */
  burst(n, x, y, z, { spread = 5, lift = 4, base = [0, 0, 0], color, life = 0.45, pull, ring = 0.2 }) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, r = Math.sqrt(Math.random()), c = Math.cos(a), s = Math.sin(a);
      this.emit(x + c * r * ring, y + Math.random() * 0.15, z + s * r * ring, base[0] + c * r * spread, base[1] + lift * (0.3 + Math.random()), base[2] + s * r * spread, color, life, pull);
    }
  }
  clear() { this.life.fill(0); }
  update(dt) {
    const { pos, vel, life, span, rgb, pull } = this, p = this.p.array, c = this.c.array;
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const on = life[i] > 0, j = i * 3, o = i * 6;
      if (on) { any = true; life[i] -= dt; vel[j + 1] -= pull[i] * dt; for (let k = 0; k < 3; k++) pos[j + k] += vel[j + k] * dt; }
      const f = Math.max(0, life[i] / span[i]);
      for (let k = 0; k < 3; k++) {
        p[o + k] = pos[j + k]; p[o + 3 + k] = pos[j + k] - vel[j + k] * (on ? 0.028 : 0);
        c[o + k] = rgb[j + k] * f * 1.6; c[o + 3 + k] = rgb[j + k] * f * 0.2;
      }
    }
    this.mesh.visible = any;
    if (any) this.p.needsUpdate = this.c.needsUpdate = true;
  }
}

/** Druckwellen: flache Ringe, die aufgehen und verschwinden */
export class Waves {
  constructor(max = 8) {
    this.list = Array.from({ length: max }, () => ({ age: 9, life: 1 })); this.next = 0;
    this.mesh = swarm(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), glow('float r = length(vUv - 0.5) * 2.0; a = smoothstep(1.0, 0.95, r) * pow(r, 7.0) * vState;'), max, '#bff3ff');
    this.mesh.renderOrder = 4;
    this.dummy = new THREE.Object3D();
  }
  add(x, y, z, size = 1.6, life = 0.4) { Object.assign(this.list[this.next], { x, y, z, size, life, age: 0 }); this.next = (this.next + 1) % this.list.length; }
  clear() { for (const w of this.list) w.age = 9; }
  update(dt) {
    let any = false;
    this.list.forEach((w, i) => {
      w.age += dt;
      const f = Math.min(1, w.age / w.life), on = f < 1; any ||= on;
      this.dummy.position.set(w.x ?? 0, (w.y ?? 0) + 0.05, w.z ?? 0); this.dummy.scale.setScalar(on ? 0.3 + (1 - (1 - f) ** 3) * w.size : 0.0001);
      this.dummy.updateMatrix(); this.mesh.setMatrixAt(i, this.dummy.matrix); this.mesh.setState(i, on ? (1 - f) * 0.9 : 0);
    });
    this.mesh.visible = any;
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Speed-Lines beim Dash: feine Striche in einem Tunnel um die Kamera, die Mitte bleibt frei */
export function createSpeedLines() {
  const pos = [], uv = [], index = [], n = 80;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.2832, r = 4.5 + Math.random() * 6, off = Math.random() * 60, w = 0.012 + Math.random() * 0.02;
    for (const [side, end] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(Math.cos(a) * r - Math.sin(a) * w * side, Math.sin(a) * r + Math.cos(a) * w * side, off); uv.push((side + 1) / 2, end); }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const u = { uAmount: { value: 0 }, uRun: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform float uAmount, uRun; varying float vA;
      void main() { float z = mod(position.z + uRun, 60.0) - 60.0; vA = smoothstep(-60.0, -30.0, z) * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, z - (1.0 - uv.y) * (2.0 + uAmount * 8.0), 1.0); }`,
    fragmentShader: 'uniform float uAmount; varying float vA; void main() { gl_FragColor = vec4(0.8, 0.93, 1.0, vA * uAmount * 0.55); }',
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 9;
  return { mesh, update(dt, amount) { u.uRun.value = (u.uRun.value + dt * 90) % 60; u.uAmount.value = amount; mesh.visible = amount > 0.01; } };
}
