// Aussehen und Bewegung der drei Bosse. Die Regeln stehen in bosses.js, hier wird nur gezeichnet.
import * as THREE from 'three';
import { Forge, obsidian, Rig, v3 } from './glass.js';

const DARK = '#15171e', PLATE = '#1f222c', STEEL = '#343945';
const V = v3(), W = v3(), UP = v3(0, 1, 0), Q = new THREE.Quaternion();

/** Gemeinsames: Glut beim Ausholen, Aufblitzen bei Treffern, Zerspringen am Ende */
class Figure {
  constructor(def, rim) {
    this.def = def; this.root = new THREE.Group();
    this.skin = obsidian(rim ?? def.accent, { rimPower: rim ? 0.75 : 0.42, rough: 0.3 });
    this.heat = 1; this.pieces = null; this.time = 0;
  }
  temper(dt, b) {
    this.time += dt;
    const a = b.anim, winding = a.t < a.wind && a.wind > 0 && b.state === 'act' ? (a.t / a.wind) ** 2 : 0;
    let want = 1 + b.phase * 0.22 + winding * 2.6;
    if (b.state === 'stagger') want = 0.35 + 0.25 * Math.sin(this.time * 22);
    if (b.state === 'shift') want = 1.2 + 1.8 * Math.abs(Math.sin(this.time * 9));
    this.heat += (want - this.heat) * Math.min(1, dt * 14);
    this.skin.userData.uHeat.value = this.heat;
    this.skin.userData.uFlash.value = b.flinch * 0.32;
  }
  /** Löst die Figur in ihre Platten auf, die nach außen fliegen */
  shatter() {
    this.root.updateMatrixWorld(true);
    const list = [];
    this.root.traverse((o) => { if (o.isMesh && o.visible) list.push(o); });
    this.pieces = list.map((mesh) => {
      const p = new THREE.Mesh(mesh.geometry, mesh.material);
      mesh.geometry.computeBoundingSphere();
      const c = mesh.geometry.boundingSphere.center.clone();
      mesh.matrixWorld.decompose(p.position, p.quaternion, p.scale);
      const from = c.applyMatrix4(mesh.matrixWorld);
      const v = v3(from.x - this.root.position.x, 0, from.z - this.root.position.z).normalize().multiplyScalar(2 + Math.random() * 6);
      v.y = 3 + Math.random() * 7;
      return { mesh: p, v, spin: v3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5), scale: p.scale.clone() };
    });
    this.root.clear();
    this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0);
    this.root.add(...this.pieces.map((p) => p.mesh));
    this.fall = 0;
  }
  crumble(dt) {
    this.fall += dt;
    for (const { mesh, v, spin, scale } of this.pieces) {
      v.y -= 7 * dt; mesh.position.addScaledVector(v, dt);
      if (mesh.position.y < 0.2 && Math.hypot(mesh.position.x, mesh.position.z) < 22) { mesh.position.y = 0.2; v.y *= -0.35; v.x *= 0.7; v.z *= 0.7; spin.multiplyScalar(0.6); }
      mesh.rotation.x += spin.x * dt; mesh.rotation.y += spin.y * dt; mesh.rotation.z += spin.z * dt;
      mesh.scale.copy(scale).multiplyScalar(Math.max(0.001, 1 - Math.max(0, this.fall - 1.1) / 1.6));
    }
    this.skin.userData.uHeat.value = Math.max(0, 2.6 - this.fall * 1.5);
    this.skin.userData.uFlash.value = Math.max(0, 0.9 - this.fall * 2);
  }
  dispose() { this.root.traverse((o) => { o.geometry?.dispose(); if (o.material && o.material !== this.skin) o.material.dispose(); }); this.skin.dispose(); }
}

// ───────────── WARDEN-01 ─────────────
const wardenPad = (s) => (f) => {
  // Schulterpanzer aus drei schwebenden Platten
  f.ink(PLATE).slab([s * 0.35, 0.62, 0], [1.75, 0.5, 2], { turn: [0, 0, -s * 0.32], top: 0.7, lean: [s * 0.1, 0] });
  f.slab([s * 0.62, 0.08, 0], [1.4, 0.42, 1.75], { turn: [0, 0, -s * 0.5], top: 0.86 });
  f.slab([s * 0.8, -0.42, 0], [1.05, 0.36, 1.45], { turn: [0, 0, -s * 0.66], top: 0.9 });
  f.ink(DARK).slab([s * 0.55, 1.25, -0.25], [0.42, 1.3, 0.5], { turn: [-0.35, 0, -s * 0.5], top: 0.12 });
  f.ink('#ff8a1e', 2).slab([s * 0.62, 0.36, 0.55], [1.2, 0.05, 0.08], { turn: [0, 0, -s * 0.42] });
};
const wardenArm = () => (f) => { f.ink(DARK).slab([0, 0, 0], [0.85, 0.8, 0.9]).slab([0, -0.75, 0], [0.72, 1.35, 0.8], { top: 0.85 }); };
const wardenFore = (s) => (f) => {
  f.ink(PLATE).slab([0, -0.7, 0], [0.98, 1.35, 1.06], { bottom: 0.72 });
  f.slab([s * 0.3, -0.42, -0.12], [0.6, 1.1, 0.9], { turn: [0, 0, s * 0.12], top: [0.8, 0.5], lean: [s * 0.2, -0.3] });
  f.ink(DARK).slab([0, -1.5, 0.02], [0.68, 0.5, 0.74]);
  f.ink('#ff8a1e', 2.2).slab([s * 0.5, -0.7, 0.2], [0.05, 0.9, 0.08]);
};
const wardenLeg = (s) => (f) => {
  f.ink(DARK).slab([0, -0.75, 0], [0.92, 1.55, 1.05], { bottom: 0.76 });
  f.ink(PLATE).slab([s * 0.32, -0.55, 0.12], [0.62, 1.35, 1.2], { turn: [0, 0, s * 0.1], bottom: [0.7, 0.6] });
  f.slab([0, -1.68, 0.38], [0.82, 0.62, 0.52], { top: 0.7, bottom: 0.6 });
};
const wardenShin = (s) => (f) => {
  f.ink(PLATE).slab([0, -0.86, 0.08], [0.95, 1.6, 1.1], { bottom: 0.74, lean: [0, 0.1] });
  f.ink(DARK).slab([0, -1.78, 0.32], [0.98, 0.46, 1.75], { top: [0.8, 0.6], lean: [0, -0.25] });
  f.ink('#ff8a1e', 2).slab([0, -0.85, 0.66], [0.07, 1.1, 0.06], { turn: [0.08, 0, 0] });
};
const BLADE = 6.6;
const warden = {
  hips: { at: [0, 3.95, 0], make: (f) => {
    f.ink(DARK).slab([0, 0.1, 0], [1.7, 0.7, 1.2], { bottom: 0.8 });
    f.ink(PLATE);
    for (const x of [-0.62, 0, 0.62]) f.slab([x, -0.75, 0.62 - Math.abs(x) * 0.2], [0.56, 1.5 - Math.abs(x) * 0.5, 0.14], { turn: [-0.1, x * 0.35, x * 0.12], bottom: [0.45, 1] });
    for (const x of [-0.55, 0.55]) f.slab([x, -0.8, -0.66], [0.9, 1.9, 0.16], { turn: [0.14, 0, x * 0.14], bottom: [0.5, 1] });
    f.ink('#ff8a1e', 2.4).gem([0, 0.18, 0.68], [0.2, 0.26, 0.12], { sides: 4 });
  } },
  torso: { on: 'hips', at: [0, 0.4, 0], make: (f) => {
    f.ink(DARK).slab([0, 0.45, 0], [1.35, 1, 1], { top: 1.2 });
    f.ink(PLATE).slab([0, 1.6, 0], [2.7, 1.6, 1.55], { top: [1.08, 0.86], bottom: [0.62, 0.8], cut: 0.3 });
    // Brustplatten mit Spalt, dahinter der Kern
    for (const s of [-1, 1]) {
      f.ink(STEEL).slab([s * 0.74, 1.72, 0.74], [1.15, 1.25, 0.34], { turn: [-0.12, s * 0.36, s * 0.08], bottom: [0.55, 0.8] });
      f.ink(PLATE).slab([s * 0.42, 0.7, 0.6], [0.66, 0.5, 0.3], { turn: [0.1, s * 0.3, 0], bottom: 0.75 });
      f.slab([s * 0.6, 1.75, -0.85], [1, 1.7, 0.3], { turn: [0.1, -s * 0.3, s * 0.1], top: 0.7 });
      f.ink('#ff8a1e', 1.8).slab([s * 1.08, 1.2, 0.86], [0.05, 0.7, 0.05], { turn: [0, 0, s * 0.45] });
    }
    f.ink('#ffc25a', 3).gem([0, 1.68, 0.86], [0.26, 0.62, 0.2], { sides: 4 });
    f.ink(PLATE).slab([0, 2.5, -0.12], [1.5, 0.45, 1.25], { top: 0.6 });
  } },
  head: { on: 'torso', at: [0, 2.72, 0.12], make: (f) => {
    f.ink(PLATE).slab([0, 0.42, 0], [0.82, 1.02, 0.98], { top: [0.62, 0.7], bottom: [0.72, 0.8] });
    f.ink(STEEL).slab([0, 0.28, 0.46], [0.6, 0.86, 0.2], { turn: [0.14, 0, 0], bottom: [0.3, 1] });
    f.ink('#ffb03a', 4).slab([0, 0.5, 0.56], [0.52, 0.075, 0.1]);
    f.ink(DARK);
    for (const s of [-1, 1]) f.slab([s * 0.48, 0.98, -0.18], [0.2, 1.35, 0.34], { turn: [-0.45, 0, -s * 0.34], top: 0.06 });
    f.slab([0, 1.08, -0.1], [0.14, 0.9, 0.9], { turn: [-0.3, 0, 0], top: [0.4, 0.15] });
  } },
  padR: { on: 'torso', at: [-1.72, 2.05, 0], make: wardenPad(-1) }, padL: { on: 'torso', at: [1.72, 2.05, 0], make: wardenPad(1) },
  armR: { on: 'torso', at: [-1.72, 2, 0], make: wardenArm(-1) }, foreR: { on: 'armR', at: [0, -1.45, 0], make: wardenFore(-1) },
  sword: { on: 'foreR', at: [0, -1.5, 0.1], make: (f) => {
    f.ink(DARK).slab([0, 0, -0.2], [0.2, 0.22, 1.7]).slab([0, 0, -1.15], [0.34, 0.34, 0.3]);
    f.ink(STEEL).slab([0, 0, 0.78], [0.3, 2.1, 0.34], { top: [0.6, 0.5], bottom: [0.6, 0.5] });
    f.ink(PLATE).slab([0, 0, 0.8 + BLADE / 2], [BLADE, 0.62, 0.15], { turn: [0, -Math.PI / 2, 0], cut: 0.1 });
    f.ink('#ff9a24', 3.2);
    for (const s of [-1, 1]) f.slab([0, s * 0.36, 0.95 + BLADE / 2], [BLADE * 0.98, 0.1, 0.07], { turn: [0, -Math.PI / 2, 0], cut: 0.1 });
    f.slab([0, 0, 0.7 + BLADE / 2], [BLADE * 0.82, 0.06, 0.18], { turn: [0, -Math.PI / 2, 0], cut: 0.1 });
    f.gem([0, 0, 0.9 + BLADE], [0.05, 0.36, 0.6], { sides: 4 });
    f.gem([0, 0, 0.78], [0.22, 0.24, 0.3], { sides: 4 });
  } },
  armL: { on: 'torso', at: [1.72, 2, 0], make: wardenArm(1) }, foreL: { on: 'armL', at: [0, -1.45, 0], make: wardenFore(1) },
  legR: { on: 'hips', at: [-0.78, -0.15, 0], make: wardenLeg(-1) }, shinR: { on: 'legR', at: [0, -1.65, 0], make: wardenShin(-1) },
  legL: { on: 'hips', at: [0.78, -0.15, 0], make: wardenLeg(1) }, shinL: { on: 'legL', at: [0, -1.65, 0], make: wardenShin(1) },
};
const LUNGE = { legL: [-0.75], shinL: [0.65], legR: [0.55], shinR: [0.35] };
const wardenClips = {
  sweepR: { wind: { torso: [0.05, -0.55], hips: [0, -0.2], armR: [-1.15, -1.75], foreR: [-0.35], sword: [1.15], armL: [-0.7, -0.5], foreL: [-1.1], ...LUNGE, root: [0, -0.35] }, hit: { torso: [0.28, 0.85], hips: [0, 0.35], armR: [-1.28, 1.05], foreR: [-0.1], sword: [1.45], armL: [0.7, 0, 0.6], foreL: [-0.5], ...LUNGE, root: [0, -0.5] } },
  sweepL: { wind: { torso: [0.1, 0.95], hips: [0, 0.4], armR: [-1.3, 1.25], foreR: [-0.75], sword: [1.1], armL: [0.4, 0, 0.5], foreL: [-0.6], ...LUNGE, root: [0, -0.35] }, hit: { torso: [0.2, -0.8], hips: [0, -0.35], armR: [-1.32, -1.15], foreR: [-0.05], sword: [1.45], armL: [-0.6, -0.3, 0.3], foreL: [-0.9], ...LUNGE, root: [0, -0.5] } },
  smash: { wind: { torso: [-0.3, -0.15], armR: [-2.75, -0.1], foreR: [-0.55], sword: [0.75], armL: [-2.4, -0.3], foreL: [-0.9], head: [-0.15], root: [0, 0.15] }, hit: { torso: [0.62, 0.12], armR: [-0.42, 0.12], foreR: [-0.1], sword: [1.2], armL: [-0.5, -0.2], foreL: [-0.5], ...LUNGE, root: [0, -0.75] } },
  leap: { wind: { torso: [0.35], armR: [-2.7], foreR: [-0.7], sword: [0.6], armL: [0.5, 0, 0.5], legL: [-1.15], shinL: [1.5], legR: [-0.7], shinR: [1.5], root: [0, -0.5] }, hit: { torso: [0.75], armR: [-0.5], foreR: [0], sword: [1.15], armL: [0.6, 0, 0.7], legL: [-1.2], shinL: [1.2], legR: [0.3], shinR: [1.3], root: [0, -1.35] } },
  thrust: { wind: { torso: [0.1, -0.75], armR: [0.55, -0.35], foreR: [-1.75], sword: [1.35], armL: [-1.3, 0.2], foreL: [-0.2], ...LUNGE, root: [0, -0.45] }, hit: { torso: [0.4, 0.55], armR: [-1.15, 0.1], foreR: [0], sword: [1.5], armL: [0.8, 0, 0.3], legL: [-1.1], shinL: [0.8], legR: [0.8], shinR: [0.3], root: [0, -0.8] } },
  plant: { wind: { torso: [-0.25], armR: [-2.3, 0.25], foreR: [-0.7], sword: [2.9], armL: [-2.3, -0.25], foreL: [-0.7], root: [0, 0.2] }, hit: { torso: [0.5], armR: [-0.95, 0.35], foreR: [-0.5], sword: [2.85], armL: [-0.95, -0.35], foreL: [-0.5], legL: [-1], shinL: [1.3], legR: [0.2], shinR: [1.2], root: [0, -1.1] } },
  roar: { wind: { torso: [0.5], head: [0.4], armR: [-0.5, 0.4], foreR: [-1], armL: [-0.5, -0.4], foreL: [-1], root: [0, -0.5] }, hit: { torso: [-0.4], head: [-0.4], armR: [-0.5, -0.5, -1.15], foreR: [-0.3], sword: [0.8], armL: [-0.5, 0.5, 1.15], foreL: [-0.4], root: [0, 0.1] } },
  stagger: { wind: { torso: [0.75, 0.15], head: [0.5], armR: [-0.35, 0, -0.3], foreR: [-0.3], sword: [0.9], armL: [-0.9, 0.1], foreL: [-0.6], legL: [-1.45], shinL: [1.5], legR: [-0.1], shinR: [1.75], root: [0, -1.6] } },
};
wardenClips.stagger.hit = wardenClips.stagger.wind;

class Warden extends Figure {
  constructor(def) {
    super(def);
    this.rig = new Rig(warden, this.skin); this.root.add(this.rig.group);
    this.step = 0; this.pace = 0;
    this.blade = { node: this.rig.joints.sword, from: v3(0, 0, 2.6), to: v3(0, 0, 0.9 + BLADE) };
  }
  update(dt, b) {
    if (this.pieces) return this.crumble(dt);
    this.temper(dt, b);
    const r = this.rig, t = this.time, moved = this.at ? Math.hypot(b.x - this.at.x, b.z - this.at.z) / Math.max(dt, 1e-3) : 0;
    this.at = { x: b.x, z: b.z };
    this.pace += ((b.walk > 0 ? Math.min(1, moved / 3) : 0) - this.pace) * Math.min(1, dt * 8);
    this.step += dt * 4.6 * this.pace;
    const s = Math.sin(this.step), c = Math.cos(this.step), k = this.pace, breath = Math.sin(t * 1.6);
    r.set('root', 0, -0.12 + breath * 0.04 - Math.abs(c) * 0.14 * k);
    r.set('hips', 0, s * 0.12 * k); r.set('torso', 0.1 + breath * 0.02 + 0.08 * k, -0.12 - s * 0.14 * k); r.set('head', -0.05, 0.1);
    r.set('armR', -0.15 + s * 0.14 * k, -0.1, -0.24); r.set('foreR', -0.5); r.set('sword', 0.85 + breath * 0.02, 0, 0);
    r.set('armL', -0.1 - s * 0.3 * k, 0, 0.24); r.set('foreL', -0.45);
    r.set('legR', -0.18 + s * 0.55 * k, 0, -0.1); r.set('shinR', 0.26 + Math.max(0, -c) * 0.7 * k);
    r.set('legL', -0.18 - s * 0.55 * k, 0, 0.1); r.set('shinL', 0.26 + Math.max(0, c) * 0.7 * k);
    // Die Schulterplatten schweben: sie folgen den Armen nur ein Stück
    const ar = r.joints.armR.rotation, al = r.joints.armL.rotation;
    r.set('padR', ar.x * 0.22, ar.y * 0.2, Math.max(-0.5, ar.z * 0.6)); r.set('padL', al.x * 0.22, al.y * 0.2, Math.min(0.5, al.z * 0.6));
    r.update(dt, b.anim, wardenClips[b.anim.name]);
    if (b.anim.name === 'stagger') r.group.rotation.z = Math.sin(t * 7) * 0.012; else r.group.rotation.z = 0;
    this.root.position.set(b.x, b.y, b.z); this.root.rotation.y = b.dir;
  }
}

// ───────────── PRISMA-CORE ─────────────
class Prisma extends Figure {
  constructor(def) {
    super(def, '#ff8aa0');
    this.body = new THREE.Group(); this.root.add(this.body);
    const f = new Forge();
    f.ink('#ff2f55', 2.6).gem([0, 0, 0], [1.02, 1.9, 1.02], { sides: 4 }).ink('#ffd0d8', 3.4).gem([0, 0, 0], [0.55, 2.35, 0.55], { sides: 4, turn: [0, 0.785, 0] });
    this.core = new THREE.Mesh(f.geometry(), this.skin); this.body.add(this.core);
    // Acht Glasplatten, die sich beim Laden öffnen
    this.shell = [];
    const R = 2.2, H = 3;
    for (let i = 0; i < 8; i++) {
      const up = i < 4 ? 1 : -1, a = (i % 4) * 1.5708, p = [v3(0, H * up, 0), v3(Math.sin(a) * R, 0, Math.cos(a) * R), v3(Math.sin(a + 1.5708) * R, 0, Math.cos(a + 1.5708) * R)];
      const mid = p[0].clone().add(p[1]).add(p[2]).divideScalar(3), n = v3().crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0])).normalize();
      if (n.dot(mid) < 0) n.negate();
      const layer = (s, off) => p.map((q) => q.clone().sub(mid).multiplyScalar(s).addScaledVector(n, off));
      const g = new Forge();
      g.ink(i % 2 ? '#262a36' : '#1c1f29').hull([layer(0.88, -0.16), layer(0.93, 0), layer(0.8, 0.12)]);
      g.ink('#ff4668', 2.2);
      const inner = layer(0.52, 0.13); // dreieckige Leuchtlinie auf der Platte
      for (let k = 0; k < 3; k++) { const q = inner[k], w = inner[(k + 1) % 3], m = q.clone().add(w).divideScalar(2), d = w.clone().sub(q), len = d.length(); d.normalize(); const side = v3().crossVectors(d, n).multiplyScalar(0.028), out = n.clone().multiplyScalar(0.03); g.hull([[-1, 1].map((e) => m.clone().addScaledVector(d, -len / 2).addScaledVector(side, e)).concat([m.clone().addScaledVector(d, -len / 2).add(out)]), [-1, 1].map((e) => m.clone().addScaledVector(d, len / 2).addScaledVector(side, e)).concat([m.clone().addScaledVector(d, len / 2).add(out)])]); }
      const mesh = new THREE.Mesh(g.geometry(), this.skin);
      this.body.add(mesh); this.shell.push({ mesh, mid, n });
    }
    const o = new Forge();
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832, r = 3.05 + (i % 3) * 0.14; o.ink(i % 5 ? '#20232d' : '#ff4668', i % 5 ? 0 : 2).gem([Math.sin(a) * r, Math.sin(i * 2.4) * 0.16, Math.cos(a) * r], [0.16, 0.2 + (i % 4) * 0.09, 0.09], { sides: 4, turn: [0.2 * i, a, 0.4] }); }
    this.belt = new THREE.Mesh(o.geometry(), this.skin); this.body.add(this.belt);
    const s = new Forge();
    s.ink(PLATE).gem([0, 0, 0], [0.42, 1.95, 0.13], { sides: 4, up: 0.72 }).ink('#ff5a76', 3).gem([0, 0.35, 0], [0.1, 1.25, 0.17], { sides: 4, up: 0.6 });
    s.ink(STEEL).slab([0, 0.95, 0], [1, 0.16, 0.2], { turn: [0, 0, 0] });
    const g = s.geometry();
    this.sats = b4(() => new THREE.Mesh(g, this.skin)); this.root.add(...this.sats);
    this.open = 0; this.spin = 0; this.tip = 0;
  }
  update(dt, b) {
    if (this.pieces) return this.crumble(dt);
    this.temper(dt, b);
    const a = b.anim, busy = b.state === 'act' && a.t < a.wind + a.hit + a.rest, cast = busy && a.name !== 'idle';
    const want = b.state === 'stagger' ? 0.55 : b.state === 'shift' ? 1.1 + 0.3 * Math.sin(this.time * 30) : cast ? (a.t < a.wind ? 0.75 * (a.t / a.wind) : 0.6 + 0.12 * Math.sin(this.time * 12)) : 0.1 + 0.05 * Math.sin(this.time * 2);
    this.open += (want - this.open) * Math.min(1, dt * 10);
    this.spin += dt * (b.state === 'stagger' ? 0.15 : cast ? 3.4 : 0.8);
    this.tip += ((b.state === 'stagger' ? 1 : 0) - this.tip) * Math.min(1, dt * 6);
    for (const { mesh, mid, n } of this.shell) mesh.position.copy(mid).addScaledVector(n, this.open);
    this.core.rotation.y = -this.spin * 1.7; this.body.rotation.set(this.tip * 0.5, this.spin, this.tip * 0.35);
    this.belt.rotation.set(0.25 * Math.sin(this.time * 0.7), -this.spin * 2.2, 0.2);
    this.root.position.set(0, 0, 0);
    this.body.position.set(b.x, 3.35 + Math.sin(this.time * 1.3) * 0.22 - this.tip * 1.15, b.z);
    b.limbs.forEach((l, i) => {
      const m = this.sats[i]; m.position.set(l.x, l.y + (l.down ? 0.3 : 0), l.z);
      const aim = l.busy > 0 || a.name === 'aim' && cast;
      const lean = b.state === 'stagger' ? 1.4 : a.name === 'aim' && cast ? 1.5708 : aim ? 0 : 0.3;
      const yaw = a.name === 'aim' && cast ? Math.atan2(b.player.x - l.x, b.player.z - l.z) : Math.atan2(l.x - b.x, l.z - b.z) + (l.busy > 0 ? this.time * 9 * (l.down ? 0 : 1) : 0);
      // Spitze ist unten: beim Zielen kippt sie nach vorn
      m.rotation.order = 'YXZ'; m.rotation.y = yaw; m.rotation.x += (-lean - m.rotation.x) * Math.min(1, dt * 12);
    });
  }
}
const b4 = (fn) => Array.from({ length: 4 }, fn);

// ───────────── TITAN-IX ─────────────
const titanLeg = (s) => (f) => {
  f.ink(DARK).slab([0, -1.5, 0], [1.8, 3, 2], { top: 1.1, bottom: 0.8 });
  f.ink(PLATE).slab([s * 0.75, -1.1, 0.1], [1.2, 2.6, 2.5], { turn: [0, 0, s * 0.1], top: 0.9, bottom: [0.6, 0.7] });
  f.slab([0, -1.3, 1.05], [1.7, 2.1, 0.5], { turn: [-0.08, 0, 0], bottom: [0.6, 1] });
  f.ink('#ff3a1c', 1.8).slab([s * 1.34, -1.1, 0.4], [0.08, 1.6, 0.1], { turn: [0, 0, s * 0.1] });
};
const titanShin = (s) => (f) => {
  f.ink(DARK).slab([0, -1.45, -0.15], [1.8, 2.9, 1.9], { bottom: 1.05 });
  f.ink(STEEL).slab([0, 0, 0.75], [1.9, 1.15, 1], { top: 0.7, bottom: 0.7 });
  f.ink(PLATE).slab([s * 0.95, -1.55, 0.1], [0.75, 2.9, 2.5], { top: [0.7, 0.75] }).slab([-s * 0.95, -1.55, 0.1], [0.75, 2.6, 2.3], { top: [0.7, 0.75] });
  f.slab([0, -3.05, 0.45], [2.7, 0.95, 3.7], { top: [0.8, 0.66], lean: [0, -0.4] });
  f.ink(DARK); for (const x of [-0.85, 0, 0.85]) f.slab([x, -3.2, 2.25], [0.72, 0.62, 1.1], { top: [0.8, 0.5], lean: [0, -0.25] });
  f.ink('#ff3a1c', 1.6).slab([0, -2.62, 1.5], [1.7, 0.08, 0.08]);
};
const titanShoulder = (s) => (f) => {
  f.ink(PLATE).slab([s * 0.5, 0.7, 0], [3.4, 1.1, 3.6], { turn: [0, 0, -s * 0.22], top: 0.72 });
  f.slab([s * 1.1, -0.25, 0], [2.6, 0.85, 3], { turn: [0, 0, -s * 0.42], top: 0.88 });
  f.ink(DARK); for (const z of [-0.95, 0.1, 1.1]) f.slab([s * 0.8, 1.9, z], [0.6, 2 - Math.abs(z) * 0.5, 0.7], { turn: [z * 0.2, 0, -s * 0.3], top: 0.08 });
  f.ink('#ff3a1c', 2).slab([s * 1.0, 0.18, 1.62], [2.3, 0.09, 0.12], { turn: [0, 0, -s * 0.32] });
};
const titan = {
  hips: { at: [0, 6.7, 0], make: (f) => {
    f.ink(DARK).slab([0, 0, 0], [5.6, 1.4, 2.6], { bottom: 0.8 });
    f.ink(PLATE).slab([0, -0.8, 1.2], [1.7, 2.2, 0.5], { turn: [-0.1, 0, 0], bottom: [0.4, 1] }).slab([0, -0.7, -1.2], [2.2, 2.3, 0.5], { turn: [0.12, 0, 0], bottom: [0.5, 1] });
    f.ink('#ff3a1c', 1.8).slab([0, 0.15, 1.34], [2.8, 0.1, 0.1]);
  } },
  torso: { on: 'hips', at: [0, 0.7, 0], make: (f) => {
    f.ink(DARK).slab([0, 0.9, 0], [3.2, 2, 2.2], { top: 1.25 });
    f.ink(PLATE).slab([0, 3.5, -0.35], [6.6, 3.6, 2.9], { top: [1, 0.85], bottom: [0.6, 0.85], cut: 0.32 });
    for (const s of [-1, 1]) {
      f.ink(STEEL).slab([s * 2.25, 3.9, 1.15], [2.2, 2.5, 0.8], { turn: [-0.14, s * 0.34, s * 0.12], bottom: [0.6, 0.8] });
      f.ink(PLATE).slab([s * 1.25, 1.55, 1], [1.4, 0.75, 0.7], { turn: [0, s * 0.3, -s * 0.12] }).slab([s * 1.1, 0.7, 0.95], [1.1, 0.65, 0.6], { turn: [0, s * 0.3, -s * 0.12] });
      f.ink('#ff3a1c', 1.8).slab([s * 2.9, 2.7, 1.45], [0.09, 1.5, 0.1], { turn: [0, 0, s * 0.5] });
      f.ink(DARK); for (let i = 0; i < 3; i++) f.slab([s * (0.9 + i * 0.75), 4.9 - i * 0.35, -1.9], [0.6, 3.2 - i * 0.7, 0.7], { turn: [0.6, 0, -s * (0.18 + i * 0.16)], top: 0.06, lean: [0, -0.3] });
    }
    f.ink(PLATE).slab([0, 5.55, -0.1], [3, 0.8, 2.2], { top: 0.7 });
  } },
  coreGem: { on: 'torso', at: [0, 3.35, 1.25], make: (f) => { f.ink('#ff4a20', 2.6).gem([0, 0, 0], [0.95, 1.35, 0.6], { sides: 6 }).ink('#ffd9b0', 3.6).gem([0, 0, 0.12], [0.4, 0.75, 0.62], { sides: 6 }); } },
  gateR: { on: 'torso', at: [-1.15, 3.35, 1.3], make: (f) => { f.ink(STEEL).slab([0.6, 0, 0.42], [1.15, 2.8, 0.4], { turn: [0, -0.12, 0], cut: 0.35 }); } },
  gateL: { on: 'torso', at: [1.15, 3.35, 1.3], make: (f) => { f.ink(STEEL).slab([-0.6, 0, 0.42], [1.15, 2.8, 0.4], { turn: [0, 0.12, 0], cut: 0.35 }); } },
  head: { on: 'torso', at: [0, 5.95, 0.35], make: (f) => {
    f.ink(PLATE).slab([0, 0.7, 0], [1.55, 1.6, 1.8], { top: [0.7, 0.75], bottom: [0.8, 0.8] });
    f.ink(STEEL).slab([0, 0.35, 0.9], [1.05, 1.2, 0.35], { turn: [0.16, 0, 0], bottom: [0.4, 1] });
    f.ink('#ff5a30', 4); for (const s of [-1, 1]) f.slab([s * 0.36, 0.86, 1.02], [0.42, 0.12, 0.14], { turn: [0, 0, s * 0.3] });
    f.ink(DARK); for (const s of [-1, 1]) f.slab([s * 0.8, 1.55, -0.2], [0.4, 1.9, 0.55], { turn: [-0.3, 0, -s * 0.42], top: 0.06 });
  } },
  shoulderR: { on: 'torso', at: [-3.75, 4.5, 0], make: titanShoulder(-1) }, shoulderL: { on: 'torso', at: [3.75, 4.5, 0], make: titanShoulder(1) },
  legR: { on: 'hips', at: [-3, -0.3, 0.2], make: titanLeg(-1) }, shinR: { on: 'legR', at: [0, -2.9, 0], make: titanShin(-1) },
  gemR: { on: 'shinR', at: [0, -1.55, 1.12], make: (f) => { f.ink('#ff5a20', 3).gem([0, 0, 0], [0.55, 1.05, 0.5], { sides: 5 }); } },
  legL: { on: 'hips', at: [3, -0.3, 0.2], make: titanLeg(1) }, shinL: { on: 'legL', at: [0, -2.9, 0], make: titanShin(1) },
  gemL: { on: 'shinL', at: [0, -1.55, 1.12], make: (f) => { f.ink('#ff5a20', 3).gem([0, 0, 0], [0.55, 1.05, 0.5], { sides: 5 }); } },
};
const KNEEL = { torso: [0.62], head: [0.35], legL: [-1.5], shinL: [1.95], legR: [-0.55], shinR: [1.95], root: [0, -3.1, -0.4] };
const titanClips = {
  stompL: { wind: { legL: [-1.15, 0, 0.1], shinL: [1.35], hips: [0, 0.1, -0.09], torso: [-0.1, -0.15, -0.08], root: [-0.5, 0.1] }, hit: { legL: [-0.2], shinL: [0.2], hips: [0, 0, 0.05], torso: [0.2, 0.1], root: [0, -0.35] } },
  stompR: { wind: { legR: [-1.15, 0, -0.1], shinR: [1.35], hips: [0, -0.1, 0.09], torso: [-0.1, 0.15, 0.08], root: [0.5, 0.1] }, hit: { legR: [-0.2], shinR: [0.2], hips: [0, 0, -0.05], torso: [0.2, -0.1], root: [0, -0.35] } },
  slamL: { wind: { torso: [-0.2, -0.4] }, hit: { torso: [0.42, 0.32], head: [0.2], root: [0, -0.4] } },
  slamR: { wind: { torso: [-0.2, 0.4] }, hit: { torso: [0.42, -0.32], head: [0.2], root: [0, -0.4] } },
  laser: { wind: { torso: [-0.22], head: [-0.2], root: [0, 0.1] }, hit: { torso: [0.1], root: [0, -0.2] } },
  roar: { wind: { torso: [0.4], head: [0.4], root: [0, -0.4] }, hit: { torso: [-0.32], head: [-0.45], root: [0, 0.1] } },
  stagger: { wind: KNEEL, hit: KNEEL },
};
const SEGMENTS = 5;
class Titan extends Figure {
  constructor(def) {
    super(def);
    this.rig = new Rig(titan, this.skin); this.root.add(this.rig.group);
    // Arme: schwebende Glieder zwischen Schulter und Faust
    const f = new Forge();
    f.ink(PLATE).slab([0, 0, 0], [1.35, 1.25, 1.5], { cut: 0.34 }).ink('#ff3a1c', 1.8).slab([0, -0.72, 0], [0.5, 0.2, 0.5]);
    this.chain = new THREE.InstancedMesh(f.geometry(), this.skin, SEGMENTS * 2); this.chain.frustumCulled = false;
    this.fists = [1, -1].map((s) => {
      const g = new Forge();
      g.ink(PLATE).slab([0, 0.2, 0], [2.5, 2.1, 2.6], { cut: 0.3, bottom: 0.9 }).ink(STEEL).slab([0, 1.25, 0], [2.1, 0.7, 2.2], { top: 0.75 });
      g.ink(DARK); for (let i = 0; i < 4; i++) g.slab([(i - 1.5) * 0.62, -0.6, 1.1], [0.54, 1.2, 0.85], { bottom: 0.8 });
      g.slab([-s * 1.3, -0.25, 0.4], [0.6, 1.2, 0.8], { turn: [0, 0, s * 0.25] });
      g.ink('#ff4a20', 2.4).slab([0, 0.35, 1.32], [1.7, 0.14, 0.1]).gem([0, 1.62, 0], [0.6, 0.35, 0.6], { sides: 6 });
      return new THREE.Mesh(g.geometry(), this.skin);
    });
    this.inner = new THREE.Group(); this.inner.add(this.chain, ...this.fists);
    this.root.add(this.inner);
    this.open = 0; this.step = 0; this.pace = 0;
  }
  update(dt, b) {
    if (this.pieces) return this.crumble(dt);
    this.temper(dt, b);
    const r = this.rig, j = r.joints, t = this.time, breath = Math.sin(t * 1.1);
    this.pace += ((b.walk > 0 && b.dist > b.near ? 1 : 0) - this.pace) * Math.min(1, dt * 4);
    this.step += dt * 2.7 * this.pace;
    const s = Math.sin(this.step), k = this.pace;
    r.set('root', -s * 0.35 * k, breath * 0.06 - 0.1); r.set('hips', 0, s * 0.08 * k, -s * 0.03 * k);
    r.set('torso', 0.06 + breath * 0.015, -s * 0.1 * k); r.set('head', 0.12, 0);
    r.set('legR', -0.08 + s * 0.3 * k); r.set('shinR', 0.12 + Math.max(0, Math.cos(this.step)) * 0.3 * k);
    r.set('legL', -0.08 - s * 0.3 * k); r.set('shinL', 0.12 + Math.max(0, -Math.cos(this.step)) * 0.3 * k);
    r.set('shoulderR', 0, 0, breath * 0.02); r.set('shoulderL', 0, 0, -breath * 0.02);
    r.update(dt, b.anim, titanClips[b.anim.name]);
    // Der Kern liegt frei, wenn er kniet oder den Laser lädt
    const want = b.state === 'stagger' ? 1 : b.anim.name === 'laser' && b.anim.t < b.anim.wind + b.anim.rest ? 0.8 : 0;
    this.open += (want - this.open) * Math.min(1, dt * 7);
    j.gateL.position.x = 1.15 + this.open * 0.95; j.gateR.position.x = -1.15 - this.open * 0.95; j.gateL.rotation.y = this.open * 0.8; j.gateR.rotation.y = -this.open * 0.8;
    j.coreGem.rotation.y = t * (1 + this.open * 3); j.coreGem.scale.setScalar(0.85 + this.open * 0.25 + Math.sin(t * 6) * 0.03);
    j.gemL.visible = b.parts.left.hp > 0; j.gemR.visible = b.parts.right.hp > 0;
    this.root.position.set(b.x, 0, b.z); this.root.rotation.y = b.dir;
    this.root.updateMatrixWorld();
    // Fäuste und Glieder in Weltkoordinaten
    this.inner.matrixAutoUpdate = false; this.inner.matrix.copy(this.root.matrixWorld).invert(); this.inner.matrixWorldNeedsUpdate = true;
    b.limbs.forEach((l, i) => {
      const fist = this.fists[i], from = V.setFromMatrixPosition(j[i ? 'shoulderR' : 'shoulderL'].matrixWorld);
      fist.position.set(l.x, l.y, l.z); fist.rotation.y = l.down ? fist.rotation.y : b.dir;
      const s1 = i ? -1 : 1, side = b.at(0, s1), ex = side.x - b.x, ez = side.z - b.z;
      for (let n = 0; n < SEGMENTS; n++) {
        const u = (n + 0.8) / (SEGMENTS + 0.7), bow = Math.sin(u * Math.PI) * 1.7;
        O.position.set(from.x + (l.x - from.x) * u + ex * bow, from.y + (l.y + 1.2 - from.y) * u + Math.sin(t * 2 + n) * 0.06 + bow * 0.25, from.z + (l.z - from.z) * u + ez * bow);
        W.set(from.x - l.x, from.y - l.y - 1.2, from.z - l.z).normalize();
        O.quaternion.copy(Q.setFromUnitVectors(UP, W)); O.scale.setScalar(1 - Math.abs(u - 0.45) * 0.4); O.updateMatrix();
        this.chain.setMatrixAt(i * SEGMENTS + n, O.matrix);
      }
    });
    this.chain.instanceMatrix.needsUpdate = true;
  }
}
const O = new THREE.Object3D();

export const createFigure = (def) => new { warden: Warden, prisma: Prisma, titan: Titan }[def.id](def);
