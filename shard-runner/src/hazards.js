// Warnzonen am Boden, Schockwellen und Strahlen. Bernstein mit Bögen = parierbar, Rot mit Schraffur = ausweichen.
import * as THREE from 'three';
import { FX_LAYER, glow } from './glass.js';

const AMBER = new THREE.Color('#ffa21a'), RED = new THREE.Color('#ff1f34');

class Pool {
  constructor(count, make) { this.group = new THREE.Group(); this.items = Array.from({ length: count }, () => { const it = make(); it.mesh.visible = false; it.mesh.frustumCulled = false; this.group.add(it.mesh); return it; }); }
  show(list, set) { this.items.forEach((it, i) => { const d = list[i]; it.mesh.visible = !!d; if (d) set(it, d); }); }
}

export class Hazards {
  constructor() {
    this.group = new THREE.Group();
    const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.zones = new Pool(26, () => {
      const u = { uShape: { value: 0 }, uSize: { value: new THREE.Vector3() }, uT: { value: 0 }, uHit: { value: 0 }, uTone: { value: new THREE.Color() }, uParry: { value: 0 } };
      // q = Meter in der Zone: x zur Seite, y nach vorn. d = Abstand zum Rand
      const mesh = new THREE.Mesh(quad, glow(`
        float d, run;
        if (uShape < 0.5) {
          vec2 q = vP.xz * uSize.x * 1.03; float r = length(q), an = abs(atan(q.x, q.y));
          d = uSize.x - r; float left = uSize.y - an;
          if (uSize.y < 3.1) d = min(d, left < 1.57 ? r * sin(left) : r);
          run = r / uSize.x;
        } else { vec2 q = vec2(vP.x * (uSize.y * 0.5 + 0.1), (vP.z * 0.5 + 0.5) * uSize.x); d = min(uSize.y * 0.5 - abs(q.x), min(q.y, uSize.x - q.y)); run = q.y / uSize.x; }
        float px = fwidth(d) * 1.2, in_ = smoothstep(0.0, px, d);
        float rim = in_ * smoothstep(0.11 + px, 0.05, d), soft = in_ * exp(-d * 1.5);
        vec2 w = uShape < 0.5 ? vP.xz * uSize.x : vec2(vP.x * uSize.y * 0.5, vP.z * 0.5 * uSize.x);
        float hatch = uParry > 0.5 ? abs(fract(run * uSize.x / 0.9) - 0.5) * 0.9 : abs(fract((w.x + w.y) / 1.0) - 0.5) * 0.7;
        float lines = in_ * smoothstep(0.05 + px, 0.03, hatch) * (uParry > 0.5 ? 0.3 : 0.4);
        float grown = uT * uT * (3.0 - 2.0 * uT), fill = in_ * step(run, grown), front = in_ * smoothstep(0.045, 0.0, abs(run - grown)) * step(uT, 0.995);
        float blink = uT > 0.72 ? 0.65 + 0.35 * sin(uT * 95.0) : 1.0;
        a = (rim * 1.1 + soft * 0.16 + lines * (0.4 + uT * 0.6) + fill * 0.055 + front * 0.6 + in_ * 0.015) * (0.55 + 0.45 * smoothstep(0.0, 0.15, uT)) * blink;
        c = uTone * (1.0 + 0.35 * uT);
        if (uHit > 0.0) { float f = 1.0 - uHit; a = (in_ * 0.3 * f + soft * 0.35 + lines * 0.6 + rim) * f; c = mix(uTone * 1.25, vec3(1.0, 0.92, 0.84) * 1.15, f * f * 0.5); }
        a = clamp(a, 0.0, 1.0);`, { uniforms: u, head: 'uniform float uShape, uT, uHit, uParry; uniform vec3 uSize, uTone;' }));
      mesh.renderOrder = 1; mesh.layers.set(FX_LAYER);
      return { mesh, u };
    });

    // Schockwelle: Vorhang aus Licht und ein Band am Boden dahinter
    const pos = [], uv = [], idx = [], nor = [], n = 128;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 6.28318, s = Math.sin(a), c = Math.cos(a);
      for (const [kind, v] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { pos.push(s, kind ? 0 : v, c); uv.push(i / n, kind * 2 + v); nor.push(s, 0, c); }
      if (i) for (const k of [0, 2]) { const o = i * 4 + k, p = o - 4; idx.push(p, p + 1, o, p + 1, o + 1, o); }
    }
    const wall = new THREE.BufferGeometry();
    wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wall.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); wall.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); wall.setIndex(idx);
    this.waves = new Pool(9, () => {
      const u = { uR: { value: 1 }, uA: { value: 1 } };
      const mesh = new THREE.Mesh(wall, glow(`
        float v = vUv.y;
        if (v < 1.001) { float n = 0.55 + 0.45 * sin(vUv.x * 210.0 + uTime * 16.0) * sin(vUv.x * 91.0 - uTime * 9.0); a = pow(1.0 - v, 1.7) * (0.5 + 0.6 * n) + smoothstep(0.12, 0.0, v); c = mix(vec3(1.0, 0.1, 0.13), vec3(1.0, 0.62, 0.45), pow(1.0 - v, 6.0)) * 1.15; }
        else { v -= 2.0; a = pow(v, 2.2) * 0.5; c = vec3(1.0, 0.12, 0.15); }
        a *= uA;`, { uniforms: u, head: 'uniform float uR, uA;', vertex: 'if (uv.y < 1.5) { pos.xz *= uR; pos.y *= 1.05; } else { pos.xz *= max(0.0, uR - (1.0 - (uv.y - 2.0)) * 2.4); pos.y = 0.07; }' }));
      return { mesh, u };
    });

    // Strahl: Röhre entlang +z, Lichtstreifen am Boden und beim Titan der Fächer hinauf zum Kern
    const tube = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const strip = new THREE.PlaneGeometry(2, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    const fan = new THREE.BufferGeometry();
    fan.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, 0, 0, 0.1, 0, 0, 1], 3)); fan.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0], 2)); fan.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
    this.beams = new Pool(6, () => {
      const u = { uOn: { value: 0 } }, head = 'uniform float uOn;', mesh = new THREE.Group();
      const ray = new THREE.Mesh(tube, glow('float f = abs(dot(normalize(vN), vV)); float s = 0.85 + 0.15 * sin(vP.z * 160.0 - uTime * 50.0); c = mix(vec3(1.0, 0.05, 0.1) * 0.95, vec3(1.0, 0.82, 0.74) * 1.15, smoothstep(0.8, 0.98, f) * uOn); a = pow(f, 1.4) * s * mix(0.65, 1.0, uOn);', { uniforms: u, head }));
      const band = new THREE.Mesh(strip, glow('float x = abs(vUv.x * 2.0 - 1.0); c = vec3(1.0, 0.13, 0.17); a = mix(smoothstep(0.1, 0.0, abs(x - 0.33)) * (0.6 + 0.4 * sin(uTime * 26.0)), exp(-x * 2.6) * (1.0 - x) * 0.6, uOn);', { uniforms: u, head }));
      const sheet = new THREE.Mesh(fan, glow('c = mix(vec3(1.0, 0.1, 0.12), vec3(1.0, 0.7, 0.5), pow(vUv.y, 3.0)); a = (0.07 + 0.32 * pow(vUv.y, 2.0) + 0.05 * sin(vUv.x * 60.0 + uTime * 30.0)) * (0.2 + 0.8 * uOn);', { uniforms: u, head }));
      band.layers.set(FX_LAYER); for (const m of [ray, band, sheet]) { m.frustumCulled = false; mesh.add(m); }
      return { mesh, u, ray, band, sheet };
    });
    this.group.add(this.zones.group, this.waves.group, this.beams.group);
  }

  update(fight) {
    this.zones.show(fight.zones, ({ mesh, u }, z) => {
      const line = z.shape === 'line';
      u.uShape.value = line ? 1 : 0; u.uSize.value.set(line ? z.len : z.r, line ? z.w : z.half, 0);
      u.uT.value = Math.min(1, z.t / z.warn); u.uHit.value = z.t > z.warn ? Math.min(1, (z.t - z.warn) / 0.35 + 0.001) : 0;
      u.uTone.value.copy(z.parry ? AMBER : RED); u.uParry.value = z.parry ? 1 : 0;
      mesh.rotation.y = z.dir ?? 0;
      if (line) { mesh.scale.set(z.w / 2 + 0.1, 1, z.len / 2); mesh.position.set(z.x + Math.sin(z.dir) * z.len / 2, 0.05, z.z + Math.cos(z.dir) * z.len / 2); }
      else { mesh.scale.set(z.r * 1.03, 1, z.r * 1.03); mesh.position.set(z.x, 0.05, z.z); }
    });
    this.waves.show(fight.waves, ({ mesh, u }, w) => { mesh.position.set(w.x, 0, w.z); u.uR.value = w.r; u.uA.value = Math.min(1, (w.max - w.r) / 5) * Math.min(1, w.r / 1.5); });
    this.beams.show(fight.beams, ({ mesh, u, ray, band, sheet }, b) => {
      const on = b.t >= b.warn, age = b.t - b.warn, grow = on ? Math.min(1, age / 0.1) * Math.min(1, Math.max(0, (b.dur + 0.2 - age) / 0.2)) : 0;
      u.uOn.value = on ? 1 : 0;
      mesh.position.set(b.x, 0, b.z); mesh.rotation.y = b.dir;
      const r = on ? (b.w / 2) * grow * (1 + 0.06 * Math.sin(b.t * 60)) + 0.01 : 0.035;
      ray.scale.set(r, r, b.len); ray.position.y = 0.95;
      band.scale.set(b.w * 1.5, 1, b.len); band.position.y = 0.06; band.visible = !on || grow > 0.3;
      sheet.visible = b.top > 0; sheet.scale.set(1, b.top || 1, b.len);
    });
  }
}
