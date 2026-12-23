// Lichtschweife, Funken und Speed-Lines. Alle Puffer sind fest angelegt, im Rennen entsteht kein Müll.
import * as THREE from 'three';
import { glow, v3 } from './glow.js';

const LEN = 34;

/** Leuchtband hinter einem Punkt am Gleiter, immer zur Kamera gedreht. */
export class Trail {
  constructor(color, width) {
    this.width = width;
    this.points = Array.from({ length: LEN }, () => v3(0, 0, 0));
    this.clock = 0;
    const g = new THREE.BufferGeometry(), index = [], uv = [], col = [], c = new THREE.Color(color);
    for (let i = 0; i < LEN; i++) {
      uv.push(0, i / (LEN - 1), 1, i / (LEN - 1)); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    this.buffer = new THREE.BufferAttribute(new Float32Array(LEN * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.buffer);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(LEN * 6), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    this.uniforms = { uAlpha: { value: 0 } };
    this.mesh = new THREE.Mesh(g, glow(`
      float x = abs(vUv.x * 2.0 - 1.0), y = 1.0 - vUv.y;
      float core = smoothstep(0.35, 0.0, x);
      c = mix(c, vec3(1.0, 0.92, 0.85), core * y * 0.6);
      a = (1.0 - x) * y * y * uAlpha;`, { head: 'uniform float uAlpha;', uniforms: this.uniforms }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  reset(at) { for (const p of this.points) p.copy(at); }
  update(at, camera, dt, alpha) {
    this.uniforms.uAlpha.value = alpha;
    this.mesh.visible = alpha > 0.01;
    // Neue Stützstelle alle 1/75 s, dazwischen wandert nur die Spitze
    this.clock += dt * 75;
    while (this.clock >= 1) { this.clock -= 1; const last = this.points.pop(); this.points.unshift(last.copy(at)); }
    this.points[0].copy(at);
    const a = this.buffer.array;
    for (let i = 0; i < LEN; i++) {
      const p = this.points[i], q = this.points[Math.min(LEN - 1, i + 1)], o = this.points[Math.max(0, i - 1)];
      SIDE.subVectors(o, q).cross(EYE.subVectors(camera, p));
      const l = SIDE.length(); if (l > 1e-5) SIDE.multiplyScalar((this.width * (1 - (i / LEN) * 0.75)) / l);
      a[i * 6] = p.x - SIDE.x; a[i * 6 + 1] = p.y - SIDE.y; a[i * 6 + 2] = p.z - SIDE.z;
      a[i * 6 + 3] = p.x + SIDE.x; a[i * 6 + 4] = p.y + SIDE.y; a[i * 6 + 5] = p.z + SIDE.z;
    }
    this.buffer.needsUpdate = true;
  }
}
const SIDE = v3(0, 0, 0), EYE = v3(0, 0, 0);

/** Funken als kurze Striche in Flugrichtung: ein Zeichenaufruf für alle. */
export class Sparks {
  constructor(max = 260) {
    this.max = max; this.next = 0; this.alive = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.span = new Float32Array(max).fill(1); this.rgb = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    this.p = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.c = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.p); g.setAttribute('color', this.c);
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
  }
  emit(at, base, spread, color, life) {
    const i = this.next; this.next = (i + 1) % this.max;
    for (let k = 0; k < 3; k++) {
      this.pos[i * 3 + k] = at.getComponent(k) + (Math.random() - 0.5) * 0.5;
      this.vel[i * 3 + k] = base.getComponent(k) + (Math.random() - 0.5) * spread;
      this.rgb[i * 3 + k] = color[k];
    }
    this.life[i] = this.span[i] = life * (0.5 + Math.random() * 0.8);
  }
  update(dt) {
    const { pos, vel, life, span, rgb } = this, p = this.p.array, c = this.c.array;
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const on = life[i] > 0, j = i * 3, o = i * 6;
      if (on) {
        any = true; life[i] -= dt; vel[j + 1] -= 26 * dt;
        for (let k = 0; k < 3; k++) pos[j + k] += vel[j + k] * dt;
      }
      const f = Math.max(0, life[i] / span[i]);
      for (let k = 0; k < 3; k++) {
        p[o + k] = pos[j + k]; p[o + 3 + k] = pos[j + k] - vel[j + k] * (on ? 0.022 : 0);
        c[o + k] = rgb[j + k] * f; c[o + 3 + k] = rgb[j + k] * f * 0.15;
      }
    }
    this.mesh.visible = any;
    if (any) { this.p.needsUpdate = true; this.c.needsUpdate = true; }
  }
}

/** Speed-Lines: feine Striche in einem Tunnel um die Kamera, die Mitte bleibt frei. */
export function createSpeedLines() {
  const pos = [], uv = [], col = [], index = [], n = 90;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.2832, r = 5.5 + Math.random() * 6, off = Math.random() * 60, w = 0.012 + Math.random() * 0.02;
    const tone = Math.random() < 0.25 ? [1, 0.55, 0.3] : [0.75, 0.86, 1];
    for (const [side, end] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      pos.push(Math.cos(a) * r - Math.sin(a) * w * side, Math.sin(a) * r + Math.cos(a) * w * side, off);
      uv.push((side + 1) / 2, end); col.push(...tone);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  const u = { uAmount: { value: 0 }, uRun: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true,
    vertexShader: `uniform float uAmount, uRun; varying vec3 vColor; varying float vA;
      void main() { float z = mod(position.z + uRun, 60.0) - 60.0; vA = smoothstep(-60.0, -34.0, z) * uv.y; vColor = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, z - (1.0 - uv.y) * (2.0 + uAmount * 9.0), 1.0); }`,
    fragmentShader: `uniform float uAmount; varying vec3 vColor; varying float vA;
      void main() { gl_FragColor = vec4(vColor, vA * uAmount * 0.5);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 9;
  return {
    mesh,
    update(dt, speed, amount) { u.uRun.value = (u.uRun.value + speed * dt * 1.1) % 60; u.uAmount.value = amount; mesh.visible = amount > 0.01; },
  };
}

