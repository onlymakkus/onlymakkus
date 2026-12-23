// Der Wächter: Figur, Haltungen, Umhang (kleine Stoffsimulation), Klingenbogen und Nachbilder beim Dash.
import * as THREE from 'three';
import { TUNING as T } from './combat.js';
import { FX_LAYER, glow, obsidian, Rig, shared, v3 } from './glass.js';

const DARK = '#181b23', PLATE = '#2a2f3b', CYAN = '#35cfff', ICE = '#c9f4ff';
const arm = (s) => (f) => {
  f.ink(PLATE).slab([s * 0.06, 0.03, 0], [0.27, 0.17, 0.3], { turn: [0, 0, -s * 0.3], top: 0.65 }).slab([s * 0.1, -0.08, 0], [0.2, 0.1, 0.25], { turn: [0, 0, -s * 0.45] });
  f.ink(DARK).slab([0, -0.17, 0], [0.13, 0.32, 0.14], { bottom: 0.85 });
  f.ink(CYAN, 2).slab([s * 0.13, 0.05, 0], [0.02, 0.02, 0.24], { turn: [0, 0, -s * 0.3] });
};
const fore = (s) => (f) => { f.ink(PLATE).slab([0, -0.15, 0], [0.15, 0.3, 0.16], { bottom: 0.72 }).ink(DARK).slab([0, -0.33, 0], [0.1, 0.1, 0.11]).ink(CYAN, 2).slab([s * 0.075, -0.14, 0], [0.015, 0.2, 0.025]); };
const leg = (s) => (f) => { f.ink(DARK).slab([0, -0.22, 0], [0.19, 0.46, 0.21], { bottom: 0.72 }).ink(PLATE).slab([s * 0.07, -0.16, 0.02], [0.11, 0.32, 0.22], { bottom: 0.6 }); };
const shin = (s) => (f) => { f.ink(PLATE).slab([0, -0.22, 0.01], [0.16, 0.42, 0.18], { bottom: 0.72 }).ink(DARK).slab([0, -0.47, 0.06], [0.15, 0.1, 0.32], { top: [0.8, 0.6], lean: [0, -0.05] }).ink(CYAN, 1.8).slab([0, -0.2, 0.1], [0.018, 0.26, 0.015]); };

const figure = {
  hips: { at: [0, 1.03, 0], make: (f) => {
    f.ink(DARK).slab([0, 0.02, 0], [0.3, 0.18, 0.21], { bottom: 0.85 }).ink(PLATE);
    for (const s of [-1, 1]) f.slab([s * 0.16, -0.13, 0], [0.09, 0.28, 0.24], { turn: [0, 0, s * 0.2], bottom: 0.7 });
    f.ink(CYAN, 2).slab([0, 0.06, 0.11], [0.16, 0.02, 0.02]);
  } },
  torso: { on: 'hips', at: [0, 0.1, 0], make: (f) => {
    f.ink(DARK).slab([0, 0.12, 0], [0.26, 0.24, 0.18], { top: 1.15 });
    f.ink(PLATE).slab([0, 0.38, 0], [0.46, 0.34, 0.27], { top: [1, 0.8], bottom: [0.65, 0.8], cut: 0.32 });
    f.slab([0, 0.56, -0.02], [0.24, 0.1, 0.2], { top: 0.7 });
    f.ink(ICE, 3).gem([0, 0.4, 0.14], [0.06, 0.09, 0.05], { sides: 6 }); // Energie-Kern
    f.ink(CYAN, 2.4).slab([0, 0.36, -0.145], [0.03, 0.32, 0.03]);
    for (const s of [-1, 1]) f.slab([s * 0.1, 0.46, -0.125], [0.15, 0.022, 0.03], { turn: [0, 0, s * 0.5] });
  } },
  head: { on: 'torso', at: [0, 0.64, 0.01], make: (f) => {
    f.ink(DARK).slab([0, 0.13, 0], [0.2, 0.26, 0.24], { top: [0.72, 0.8], bottom: [0.7, 0.7] });
    f.ink(PLATE).slab([0, 0.16, -0.05], [0.24, 0.25, 0.2], { top: [0.7, 0.6], lean: [0, -0.04] }).slab([0, 0.29, -0.09], [0.04, 0.16, 0.28], { turn: [-0.5, 0, 0], top: 0.3 });
    f.ink(CYAN, 4).slab([0, 0.14, 0.12], [0.15, 0.028, 0.03]);
  } },
  armR: { on: 'torso', at: [-0.27, 0.48, 0], make: arm(-1) }, foreR: { on: 'armR', at: [0, -0.32, 0], make: fore(-1) },
  blade: { on: 'foreR', at: [0, -0.33, 0.02], make: (f) => {
    f.ink(PLATE).slab([0, 0, 0], [0.045, 0.05, 0.3]).slab([0, 0, 0.17], [0.05, 0.2, 0.06], { top: 0.6, bottom: 0.6 });
    f.ink('#7fe4ff', 3.2).slab([0, 0, 0.98], [1.5, 0.085, 0.03], { turn: [0, -Math.PI / 2, 0], cut: 0.1 }).gem([0, 0, 1.73], [0.015, 0.045, 0.2], { sides: 4 });
  } },
  armL: { on: 'torso', at: [0.27, 0.48, 0], make: arm(1) }, foreL: { on: 'armL', at: [0, -0.32, 0], make: fore(1) },
  legR: { on: 'hips', at: [-0.11, -0.05, 0], make: leg(-1) }, shinR: { on: 'legR', at: [0, -0.46, 0], make: shin(-1) },
  legL: { on: 'hips', at: [0.11, -0.05, 0], make: leg(1) }, shinL: { on: 'legL', at: [0, -0.46, 0], make: shin(1) },
};
const STEP_L = { legL: [-0.95], shinL: [0.75], legR: [0.7], shinR: [0.45] }, STEP_R = { legR: [-0.95], shinR: [0.75], legL: [0.7], shinL: [0.45] };
const clips = {
  slash0: { wind: { torso: [0.1, -0.8], armR: [-1.2, -1.5], foreR: [-0.5], blade: [1], armL: [-0.7, 0.2], foreL: [-1], ...STEP_L, root: [0, -0.08] }, hit: { torso: [0.35, 0.85], armR: [-1.25, 1.15], foreR: [-0.1], blade: [1.4], armL: [0.8, 0, 0.5], foreL: [-0.6], ...STEP_L, root: [0, -0.16] } },
  slash1: { wind: { torso: [0.1, 0.9], armR: [-1.3, 1.3], foreR: [-0.7], blade: [1], armL: [0.5, 0, 0.4], foreL: [-0.8], ...STEP_R, root: [0, -0.08] }, hit: { torso: [0.25, -0.8], armR: [-1.5, -1.2], foreR: [0], blade: [1.4], armL: [-0.5, 0, 0.5], foreL: [-0.8], ...STEP_R, root: [0, -0.16] } },
  slash2: { wind: { torso: [-0.35, -0.2], armR: [-2.9], foreR: [-0.7], blade: [0.7], armL: [-2.6, -0.2], foreL: [-0.9], legL: [-0.4], shinL: [0.9], legR: [0.2], shinR: [0.8], root: [0, 0.25] }, hit: { torso: [0.75, 0.1], armR: [-0.75, 0.2], foreR: [0], blade: [1.3], armL: [-0.8, -0.3], foreL: [-0.3], ...STEP_L, root: [0, -0.3] } },
  lance: { wind: { torso: [0.05, -0.7], armR: [0.5, -0.4], foreR: [-1.8], blade: [1.4], armL: [-1.4, 0.2], foreL: [-0.1], ...STEP_L, root: [0, -0.12] }, hit: { torso: [0.35, 0.6], armR: [-1.45, 0.1], foreR: [0], blade: [1.5], armL: [0.9, 0, 0.3], foreL: [-0.4], ...STEP_L, root: [0, -0.24] } },
  parry: { wind: { torso: [0.05, 0.35], armR: [-1.25, 0.55], foreR: [-0.9], blade: [0.3, 0.9, 1.1], armL: [-1.3, -0.4], foreL: [-1.2], legL: [-0.4], shinL: [0.5], legR: [0.3], shinR: [0.4], root: [0, -0.14] } },
  dash: { wind: { torso: [0.6], head: [-0.45], armR: [0.9, 0, -0.35], foreR: [-0.4], blade: [0.8], armL: [0.8, 0, 0.35], foreL: [-0.5], legL: [-1.1], shinL: [1.2], legR: [0.8], shinR: [0.6], root: [0, -0.3] } },
  back: { wind: { torso: [-0.25], armR: [-0.9, 0.2], foreR: [-0.9], blade: [0.4], armL: [-0.7, 0, 0.6], foreL: [-0.6], legL: [-0.8], shinL: [0.4], legR: [-0.3], shinR: [1.1], root: [0, -0.22] } },
  hurt: { wind: { torso: [-0.5, 0.4], head: [-0.4], armR: [0.4, 0, -0.9], armL: [0.3, 0, 0.9], legL: [-0.5], shinL: [0.6], legR: [0.2], shinR: [0.7], root: [0, -0.15] } },
  dead: { wind: { torso: [0.85, 0.2], head: [0.7], armR: [-0.4, 0, -0.2], foreR: [-0.2], armL: [-0.7, 0, 0.2], legL: [-0.7], shinL: [2.2], legR: [0.05], shinR: [1.65], root: [0, -0.52] } },
  cheer: { wind: { torso: [-0.12, -0.2], head: [-0.2], armR: [-2.9, 0, -0.25], foreR: [-0.1], blade: [1.45], armL: [-0.1, 0, 0.4], foreL: [-0.7] } },
};
for (const c of Object.values(clips)) c.hit ??= c.wind;

// ---------- Umhang ----------
const COLS = 7, ROWS = 11, REST = 0.112;
class Cape {
  constructor() {
    this.p = new Float32Array(COLS * ROWS * 3); this.q = new Float32Array(COLS * ROWS * 3); this.fresh = true;
    const g = new THREE.PlaneGeometry(1, 1, COLS - 1, ROWS - 1);
    this.attr = g.attributes.position; this.attr.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, glow(`
      vec3 n = normalize(vN); float d = 1.0 - vUv.y, x = abs(vUv.x * 2.0 - 1.0);
      float fold = abs(dot(n, vV)), rim = pow(1.0 - fold, 2.0);
      float weave = smoothstep(0.93, 1.0, sin(vUv.x * 44.0)) * 0.5 + smoothstep(0.95, 1.0, sin(d * 60.0 - uTime * 3.0)) * 0.4;
      float hem = smoothstep(0.8, 1.0, d) + smoothstep(0.86, 0.98, x) * 0.8;
      vec3 deep = vec3(0.004, 0.03, 0.05) + vec3(0.0, 0.1, 0.16) * d;
      c = deep * (0.5 + fold) + vec3(0.12, 0.75, 1.0) * (hem * 1.25 + rim * 0.5 + weave * d * 0.55);
      a = 0.94 - 0.25 * d;`, { additive: false }));
    this.mesh.material.depthWrite = true; this.mesh.frustumCulled = false;
  }
  update(dt, left, right, back, body) {
    const { p, q } = this, n = COLS * ROWS;
    if (this.fresh) {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = (r * COLS + c) * 3, u = c / (COLS - 1); p[i] = left.x + (right.x - left.x) * u + back.x * r * 0.03; p[i + 1] = left.y - r * REST; p[i + 2] = left.z + (right.z - left.z) * u + back.z * r * 0.03; }
      q.set(p); this.fresh = false;
    }
    const s = Math.min(dt, 1 / 40), drag = Math.exp(-5.5 * s);
    for (let i = COLS; i < n; i++) {
      const j = i * 3, gust = Math.sin(shared.time.value * 1.9 + i) * 1.1;
      for (let k = 0; k < 3; k++) {
        const v = Math.max(-0.5, Math.min(0.5, (p[j + k] - q[j + k]) * drag)); q[j + k] = p[j + k];
        p[j + k] += v + (k === 1 ? -23 : (k ? back.z : back.x) * (2.2 + gust)) * s * s;
      }
    }
    const tie = (a, b, len) => {
      const i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.hypot(dx, dy, dz) || 1e-5, e = (d - len) / d;
      const wa = a < COLS ? 0 : b < COLS ? 1 : 0.5, wb = b < COLS ? 0 : 1 - wa;
      p[i] += dx * e * wa; p[i + 1] += dy * e * wa; p[i + 2] += dz * e * wa; p[j] -= dx * e * wb; p[j + 1] -= dy * e * wb; p[j + 2] -= dz * e * wb;
    };
    for (let c = 0; c < COLS; c++) { const u = c / (COLS - 1), i = c * 3; p[i] = left.x + (right.x - left.x) * u; p[i + 1] = left.y + (right.y - left.y) * u; p[i + 2] = left.z + (right.z - left.z) * u; }
    for (let it = 0; it < 5; it++) {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = r * COLS + c; if (r) tie(i - COLS, i, REST); if (r && c) tie(i - 1, i, 0.074 + r * 0.0085); }
      for (let i = COLS; i < n; i++) {
        // Nicht durch den Körper und nicht durch den Boden
        const j = i * 3, dx = p[j] - body.x, dz = p[j + 2] - body.z, d = Math.hypot(dx, dz) || 1e-4;
        if (d < 0.23) { p[j] = body.x + (dx / d) * 0.23; p[j + 2] = body.z + (dz / d) * 0.23; }
        const top = left.y - 0.015 * (i / COLS | 0);
        if (p[j + 1] < 0.04) p[j + 1] = 0.04; else if (p[j + 1] > top) p[j + 1] = top;
      }
    }
    this.attr.array.set(p); this.attr.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}

// ---------- Klingenbogen ----------
class Arc {
  constructor() {
    const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [], n = 40, span = 2.7;
    for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * span; for (const r of [0.75, 2.9]) { pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); uv.push(i / n, r > 1 ? 1 : 0); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    this.u = { uRun: { value: 0 }, uTone: { value: new THREE.Color() } };
    this.mesh = new THREE.Mesh(g, glow(`
      float head = uRun * 1.9, behind = head - vUv.x; float tail = smoothstep(0.95, 0.0, behind) * step(0.0, behind);
      float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x), y = vUv.y;
      float edge = smoothstep(0.86, 0.97, y) * smoothstep(1.0, 0.985, y), body = pow(y, 3.5) * 0.55 * (0.7 + 0.3 * sin(vUv.x * 60.0 + y * 14.0));
      c = mix(uTone, vec3(1.0), edge * 0.8 + pow(tail, 6.0) * 0.4) * (1.0 + edge * 2.2);
      a = (body + edge) * tail * ends * smoothstep(1.0, 0.6, uRun);`, { uniforms: this.u, head: 'uniform float uRun; uniform vec3 uTone;' }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.rotation.order = 'YXZ'; this.run = 1;
  }
  fire(stage, counter) { this.run = 0; this.stage = stage; this.u.uTone.value.set(counter ? '#ffd27a' : stage === 2 ? '#8ff0ff' : '#2fc4ff'); }
  update(dt, p) {
    this.run += dt / (this.stage === 2 ? 0.34 : 0.26); this.mesh.visible = this.run < 1;
    if (!this.mesh.visible) return;
    this.u.uRun.value = this.run;
    const m = this.mesh, big = this.stage === 2;
    m.position.set(p.x, big ? 1.35 : 1.2, p.z);
    // Bogen 1 von rechts, 2 von links, 3 senkrecht von oben
    m.rotation.set(big ? 0.1 : -0.06, p.dir, big ? -Math.PI / 2 : this.stage ? 0.3 : -0.22);
    m.scale.set(this.stage === 1 ? -1 : 1, 1, 1).multiplyScalar(big ? 1.12 : 1);
  }
}

const GHOSTS = 6;
export class Hero {
  constructor() {
    this.root = new THREE.Group(); this.skin = obsidian('#4fd2ff', { rimPower: 1.1 });
    this.rig = new Rig(figure, this.skin); this.body = new THREE.Group(); this.body.add(this.rig.group);
    this.cape = new Cape(); this.arc = new Arc();
    this.root.add(this.body, this.cape.mesh, this.arc.mesh);
    this.blade = { node: this.rig.joints.blade, from: v3(0, 0, 0.4), to: v3(0, 0, 1.85) };
    const ghost = glow('float e = pow(1.0 - abs(dot(normalize(vN), vV)), 1.5); c = vec3(0.1, 0.72, 1.0); a = (0.1 + e * 0.9) * vA;', { head: 'varying float vA;', vertex: 'vA = instanceColor.r;' });
    this.ghosts = this.rig.meshes.map((m) => {
      const g = new THREE.InstancedMesh(m.geometry, ghost, GHOSTS); g.frustumCulled = false; g.layers.set(FX_LAYER); g.visible = false;
      for (let i = 0; i < GHOSTS; i++) g.setColorAt(i, new THREE.Color(0, 0, 0));
      this.root.add(g); return { g, m };
    });
    this.fade = new Float32Array(GHOSTS); this.next = 0; this.clock = 0;
    this.dir = Math.PI; this.won = 0; this.stride = 0; this.pace = 0; this.time = 0; this.anim = { id: -5, wind: 0, hit: 0, rest: 0, t: 0 };
  }
  reset() { this.cape.fresh = true; this.fade.fill(0); this.arc.run = 1; this.rig.snap(); this.anim.id = -5; this.dir = Math.PI; }

  #clip(p, won) {
    const a = this.anim;
    if (won) { if (a.name !== 'cheer') Object.assign(a, { id: a.id + 1000, name: 'cheer', wind: 0.6, hit: 0.1, rest: 60, t: 0 }); return clips.cheer; }
    const name = { slash: 'slash' + p.stage, lance: 'lance', parry: 'parry', dash: p.back ? 'back' : 'dash', hurt: 'hurt', dead: 'dead' }[p.state];
    if (a.serial !== p.serial) {
      a.serial = p.serial;
      if (name) {
        const s = p.state === 'slash' ? T.slash[p.stage] : null;
        const [wind, hit, rest] = s ? [s.hit * 0.8, 0.09, s.time - s.hit + 0.16] : { lance: [T.lanceHit * 0.8, 0.07, 0.3], parry: [0.05, 0.02, 0.45], dash: [0.06, 0.02, 0.3], hurt: [0.06, 0.02, 0.4], dead: [0.8, 0.1, 60] }[p.state];
        Object.assign(a, { id: a.id + 1, name, wind, hit, rest, t: 0 });
      }
    }
    return clips[a.name];
  }

  update(dt, fight) {
    const p = fight.player, r = this.rig; this.time += dt;
    const turn = p.dir - this.dir; this.dir += (turn - 6.28319 * Math.round(turn / 6.28319)) * Math.min(1, dt * 22);
    const v = Math.hypot(p.vx, p.vz), run = p.state === 'move' ? Math.min(1, v / T.speed) : 0;
    this.pace += (run - this.pace) * Math.min(1, dt * 12); this.stride += dt * 11.5 * this.pace;
    const s = Math.sin(this.stride), c = Math.cos(this.stride), k = this.pace, b = Math.sin(this.time * 2.1);
    r.set('root', 0, -0.03 + b * 0.008 - Math.abs(c) * 0.06 * k); r.set('hips', 0, s * 0.2 * k);
    r.set('torso', 0.08 + 0.3 * k, -0.15 * (1 - k) - s * 0.28 * k); r.set('head', -0.05 - 0.2 * k, 0.1 * (1 - k));
    r.set('armR', -0.25 + s * 0.35 * k, -0.15, -0.28); r.set('foreR', -0.65 - 0.3 * k); r.set('blade', 0.75, 0.15, 0);
    r.set('armL', -0.1 - s * 0.9 * k, 0, 0.22); r.set('foreL', -0.4 - 0.7 * k);
    r.set('legR', -0.14 + s * 0.95 * k, 0, -0.07); r.set('shinR', 0.22 + Math.max(0, -c) * 1.25 * k);
    r.set('legL', -0.14 - s * 0.95 * k, 0, 0.07); r.set('shinL', 0.22 + Math.max(0, c) * 1.25 * k);
    this.anim.t += dt; this.won = fight.state === 'won' ? this.won + dt : 0;
    const clip = this.#clip(p, this.won > 0.5);
    r.update(dt, this.anim, clip);

    this.body.position.set(p.x, 0, p.z); this.body.rotation.y = this.dir;
    const u = this.skin.userData, blink = p.safe > 0 && p.state !== 'dead' && fight.count.hurt ? 0.25 + 0.25 * Math.sin(this.time * 40) : 0;
    u.uHeat.value = (p.state === 'dead' ? 0.15 : 1) * (1 + (p.counter > 0 ? 0.5 + 0.3 * Math.sin(this.time * 18) : 0));
    u.uFlash.value = p.parrying ? 0.4 : p.state === 'hurt' ? 0.45 : blink * 0.35;
    this.root.updateMatrixWorld();
    const tm = r.joints.torso.matrixWorld, sin = Math.sin(this.dir), cos = Math.cos(this.dir);
    L.set(0.2, 0.55, -0.13).applyMatrix4(tm); R.set(-0.2, 0.55, -0.13).applyMatrix4(tm); BACK.set(-sin, 0, -cos);
    this.cape.update(dt, L, R, BACK, this.body.position);
    this.arc.update(dt, p);
    this.#ghosts(dt, p);
  }

  #ghosts(dt, p) {
    this.clock -= dt;
    let any = false;
    if (p.state === 'dash' && this.clock <= 0) {
      this.clock = 0.045; const i = this.next; this.next = (i + 1) % GHOSTS; this.fade[i] = 0.75;
      for (const { g, m } of this.ghosts) { g.setMatrixAt(i, m.matrixWorld); g.instanceMatrix.needsUpdate = true; }
    }
    for (let i = 0; i < GHOSTS; i++) { this.fade[i] = Math.max(0, this.fade[i] - dt * 2.3); if (this.fade[i] > 0) any = true; }
    for (const { g } of this.ghosts) {
      g.visible = any; if (!any) continue;
      for (let i = 0; i < GHOSTS; i++) g.instanceColor.setX(i, this.fade[i] ** 1.5);
      g.instanceColor.needsUpdate = true;
    }
  }
}
const L = v3(), R = v3(), BACK = v3();
