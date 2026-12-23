// Der Runner: schlanke Cyber-Figur aus einem einzigen Mesh mit elf Knochen, dazu alle Bewegungen und der Landekreis.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glow, shared, SKY, single } from './glow.js';

// Knochen: Name, Eltern, Gelenkpunkt in Grundhaltung. Blickrichtung ist -z.
const BONES = [
  ['hips', null, [0, 0.94, 0]], ['spine', 'hips', [0, 1.0, 0]], ['head', 'spine', [0, 1.5, 0]],
  ['armL', 'spine', [-0.2, 1.41, 0]], ['foreL', 'armL', [-0.235, 1.13, 0]], ['armR', 'spine', [0.2, 1.41, 0]], ['foreR', 'armR', [0.235, 1.13, 0]],
  ['legL', 'hips', [-0.085, 0.92, 0]], ['shinL', 'legL', [-0.095, 0.49, 0]], ['legR', 'hips', [0.085, 0.92, 0]], ['shinR', 'legR', [0.095, 0.49, 0]],
];
const INDEX = Object.fromEntries(BONES.map(([name], i) => [name, i]));

function figure() {
  const parts = [];
  const add = (bone, light, geometry, { at = [0, 0, 0], scale = [1, 1, 1], turn = [0, 0, 0] } = {}) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale)));
    g.deleteAttribute('uv');
    const n = g.attributes.position.count, skin = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { skin[i * 4] = INDEX[bone]; weight[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(skin, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    g.setAttribute('aLight', new THREE.BufferAttribute(new Float32Array(n).fill(light), 1));
    parts.push(g);
  };
  const tube = (top, bottom, length, sides = 8) => new THREE.CylinderGeometry(top, bottom, length, sides, 1);
  const bar = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  add('hips', 0, tube(0.105, 0.135, 0.15), { at: [0, 0.95, 0], scale: [1, 1, 0.72] });
  add('hips', 1, tube(0.112, 0.114, 0.022), { at: [0, 1.03, 0], scale: [1, 1, 0.74] });
  add('spine', 0, tube(0.205, 0.105, 0.36), { at: [0, 1.23, 0], scale: [1, 1, 0.58] });
  add('spine', 0, tube(0.07, 0.205, 0.09), { at: [0, 1.455, 0], scale: [1, 1, 0.58] });
  // Leuchtlinien auf dem Rücken: die sieht man beim Spielen die ganze Zeit
  add('spine', 1, bar(0.03, 0.34, 0.02), { at: [0, 1.22, 0.1], turn: [0.13, 0, 0] });
  for (const s of [-1, 1]) add('spine', 1, bar(0.022, 0.2, 0.02), { at: [s * 0.085, 1.36, 0.108], turn: [0.1, 0, s * 0.95] });
  add('spine', 1, bar(0.13, 0.02, 0.02), { at: [0, 1.33, -0.118] });
  add('head', 0, tube(0.045, 0.055, 0.1), { at: [0, 1.51, 0] });
  add('head', 0, new THREE.IcosahedronGeometry(0.115, 2), { at: [0, 1.65, 0], scale: [0.86, 1.12, 1.05] });
  add('head', 1, new THREE.CylinderGeometry(0.104, 0.1, 0.045, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76), { at: [0, 1.655, -0.017], scale: [1, 1, 1.08] });
  add('head', 1, bar(0.018, 0.13, 0.02), { at: [0, 1.67, 0.117] });
  for (const [L, s] of [['L', -1], ['R', 1]]) {
    add('arm' + L, 0, new THREE.IcosahedronGeometry(0.066, 1), { at: [s * 0.205, 1.4, 0] });
    add('arm' + L, 0, tube(0.05, 0.036, 0.28), { at: [s * 0.22, 1.27, 0], turn: [0, 0, s * 0.12] });
    add('fore' + L, 0, tube(0.044, 0.027, 0.26), { at: [s * 0.238, 1.0, 0] });
    add('fore' + L, 0, new THREE.IcosahedronGeometry(0.036, 1), { at: [s * 0.238, 0.845, 0], scale: [0.8, 1.35, 1] });
    add('fore' + L, 1, tube(0.046, 0.044, 0.02), { at: [s * 0.238, 1.09, 0] });
    add('fore' + L, 1, bar(0.012, 0.19, 0.018), { at: [s * 0.276, 0.985, 0], turn: [0, 0, s * 0.05] });
    add('leg' + L, 0, tube(0.092, 0.054, 0.45), { at: [s * 0.09, 0.71, 0] });
    add('leg' + L, 1, bar(0.012, 0.28, 0.02), { at: [s * 0.166, 0.73, 0], turn: [0, 0, -s * 0.085] });
    add('shin' + L, 0, new THREE.IcosahedronGeometry(0.057, 1), { at: [s * 0.095, 0.49, -0.005] });
    add('shin' + L, 0, tube(0.058, 0.033, 0.42), { at: [s * 0.095, 0.27, 0.004] });
    add('shin' + L, 1, bar(0.02, 0.26, 0.014), { at: [s * 0.095, 0.29, 0.054], turn: [-0.05, 0, 0] });
    add('shin' + L, 0, bar(0.078, 0.055, 0.235), { at: [s * 0.095, 0.04, -0.045] });
    add('shin' + L, 1, bar(0.084, 0.016, 0.24), { at: [s * 0.095, 0.008, -0.045] });
  }
  return mergeGeometries(parts);
}

const skin = (ghost) => new THREE.ShaderMaterial({
  uniforms: { ...shared, uTint: { value: new THREE.Color('#38dcff') }, uAlpha: { value: 1 }, uFlash: { value: 0 } },
  transparent: ghost, depthWrite: !ghost, blending: ghost ? THREE.AdditiveBlending : THREE.NormalBlending,
  vertexShader: `
    #include <common>
    #include <skinning_pars_vertex>
    attribute float aLight; varying float vLight; varying vec3 vN, vWorld;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 w = modelMatrix * vec4(transformed, 1.0);
      vN = normalize(mat3(modelMatrix) * objectNormal); vWorld = w.xyz; vLight = aLight;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    uniform vec3 uTint; uniform float uAlpha, uFlash, uTime; ${SKY}
    varying float vLight; varying vec3 vN, vWorld;
    void main() {
      vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
      float rim = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 2.2);
      ${ghost ? `
      float scan = 0.75 + 0.25 * sin(vWorld.y * 60.0 - uTime * 5.0);
      vec3 c = uTint * (0.16 + rim * 1.3 + vLight * 0.9); float a = uAlpha * scan;` : `
      vec3 L = normalize(vec3(-0.4, 0.75, 0.5));
      vec3 c = vec3(0.03, 0.034, 0.047) * (0.4 + 1.1 * max(dot(N, L), 0.0)) + skyColor(reflect(-V, N)) * 0.4 + vec3(0.6, 0.74, 0.98) * rim * 0.5;
      c += vec3(0.9) * pow(max(dot(reflect(-V, N), L), 0.0), 30.0) * 0.4;
      c = mix(c, mix(uTint, vec3(1.0), 0.35) * 1.9, vLight) + uTint * uFlash * (0.3 + rim); float a = 1.0;`}
      gl_FragColor = vec4(c, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// Haltungen: lean/twist Rumpf, drop Hüfte, dann je Seite Bein, Schienbein, Arm, Unterarm, spread Arme seitlich
const NAMES = ['lean', 'drop', 'head', 'legL', 'shinL', 'legR', 'shinR', 'armL', 'foreL', 'armR', 'foreR', 'spread'];
const POSES = {
  rise: [-0.12, 0, 0.1, 1.35, -1.7, -0.35, -0.45, -0.5, 0.9, 1.7, 0.7, 0.25],
  fall: [-0.18, 0, -0.15, 0.7, -0.9, -0.15, -0.75, 0.3, 0.5, 0.1, 0.6, 1.15],
  dash: [-1.15, 0.05, 0.85, 0.35, -1.0, -0.5, -0.35, -1.0, 0.15, -0.8, 0.2, 0.3],
  flip: [-0.75, 0.1, -0.5, 1.9, -2.3, 1.7, -2.3, 1.2, 1.2, 1.2, 1.2, 0.1],
};
let shape;

export class Runner {
  constructor({ ghost = false } = {}) {
    shape ??= figure();
    this.material = skin(ghost);
    this.mesh = new THREE.SkinnedMesh(shape, this.material);
    this.bones = BONES.map(([name, parent, p]) => {
      const b = new THREE.Bone(), o = parent ? BONES[INDEX[parent]][2] : [0, 0, 0];
      b.name = name; b.position.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
      return b;
    });
    BONES.forEach(([, parent], i) => (parent ? this.bones[INDEX[parent]] : this.mesh).add(this.bones[i]));
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ghost ? 5 : 3;
    // Der Drehpunkt für den Salto liegt in der Körpermitte
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.root.add(this.mesh);
    this.now = Object.fromEntries(NAMES.map((n) => [n, 0])); this.goal = { ...this.now };
    this.reset(0);
  }
  reset(yaw) { this.yaw = yaw; this.phase = 0; this.squash = 0; this.bank = 0; this.tone = 0; }
  land(impact) { this.squash = Math.min(1, 0.25 + impact / 26); }

  /** s: x y z yaw speed vy mode ('ground' | 'air' | 'dash' | 'flip'), spin 0..1 Fortschritt im Salto */
  update(dt, s, clock) {
    const { goal, now, bones } = this, P = (n) => bones[INDEX[n]];
    let turn = Math.atan2(Math.sin(s.yaw - this.yaw), Math.cos(s.yaw - this.yaw));
    this.yaw += turn * (1 - Math.exp(-20 * dt));
    this.bank += (Math.max(-0.35, Math.min(0.35, turn * 0.8)) - this.bank) * (1 - Math.exp(-10 * dt));
    this.squash *= Math.exp(-11 * dt);
    let rate = 16;
    if (s.mode === 'ground') {
      const k = Math.min(1, s.speed / 9), p = (this.phase += dt * (3 + Math.min(s.speed, 20) * 1.25) * (k > 0.05 ? 1 : 0));
      const a = Math.sin(p) * k, b = -a, breathe = Math.sin(clock * 2.2) * 0.03 * (1 - k);
      goal.lean = -0.06 - 0.3 * k - Math.max(0, s.speed - 11) * 0.02 + breathe; goal.head = 0.24 * k - breathe;
      goal.drop = 0.045 * k + 0.035 * k * Math.cos(p * 2);
      goal.legL = a * 1.0 + 0.2 * k; goal.legR = b * 1.0 + 0.2 * k;
      goal.shinL = -0.12 - k * (0.2 + 1.45 * Math.max(0, Math.cos(p))); goal.shinR = -0.12 - k * (0.2 + 1.45 * Math.max(0, -Math.cos(p)));
      goal.armL = b * 1.0 - 0.1 * k; goal.armR = a * 1.0 - 0.1 * k; goal.foreL = goal.foreR = 0.2 + 1.3 * k; goal.spread = 0.12;
      rate = 24;
    } else {
      const pose = POSES[s.mode === 'air' ? (s.vy > 1 ? 'rise' : 'fall') : s.mode];
      NAMES.forEach((n, i) => { goal[n] = pose[i]; });
      if (s.mode === 'air' && s.vy <= 1) { goal.armL += Math.sin(clock * 13) * 0.12; goal.armR -= Math.sin(clock * 13) * 0.12; }
      if (s.mode !== 'air') rate = 26;
    }
    const soft = 1 - Math.exp(-rate * dt);
    for (const n of NAMES) now[n] += (goal[n] - now[n]) * soft;
    const q = this.squash;
    P('hips').position.y = 0.94 - now.drop - q * 0.2;
    P('hips').rotation.x = now.lean * 0.45; P('spine').rotation.x = now.lean * 0.55 - q * 0.35; P('head').rotation.x = now.head;
    P('spine').rotation.y = s.mode === 'ground' ? (now.legL - now.legR) * 0.12 : 0;
    // Die Beine gleichen die Neigung der Hüfte aus
    P('legL').rotation.x = now.legL - now.lean * 0.45 + q * 0.75; P('legR').rotation.x = now.legR - now.lean * 0.45 + q * 0.75;
    P('shinL').rotation.x = now.shinL - q * 1.3; P('shinR').rotation.x = now.shinR - q * 1.3;
    P('armL').rotation.set(now.armL, 0, -now.spread); P('armR').rotation.set(now.armR, 0, now.spread);
    P('foreL').rotation.x = now.foreL; P('foreR').rotation.x = now.foreR;

    this.root.position.set(s.x, s.y + 0.9, s.z); this.mesh.position.y = -0.9;
    const f = s.mode === 'flip' ? s.spin : 0, ease = f * f * (3 - 2 * f);
    this.root.rotation.set(-ease * Math.PI * 2, this.yaw, this.bank);
  }
}

/** Landekreis: zeigt senkrecht unter dem Runner, wo er aufkommt */
export class Marker {
  constructor() {
    const flat = glow(`
      float r = length(vUv - 0.5) * 2.0;
      float ring = smoothstep(0.7, 0.75, r) * smoothstep(0.96, 0.91, r), dot_ = smoothstep(0.17, 0.12, r);
      a = max(max(ring, dot_) * uShow, smoothstep(0.75, 0.6, r) * 0.42 * uShow);
      c = mix(vec3(0.0), mix(c, vec3(1.0), 0.45) * 1.6, max(ring, dot_));
      float out_ = smoothstep(0.94, 1.0, r); a = mix(a, 0.0, out_);`, { head: 'uniform float uShow;', uniforms: { uShow: { value: 1 } } });
    flat.blending = THREE.NormalBlending;
    this.ring = single(new THREE.CircleGeometry(0.62, 48).rotateX(-Math.PI / 2), flat, '#38dcff');
    this.ring.renderOrder = 3;
    this.line = single(new THREE.CylinderGeometry(0.022, 0.022, 1, 6, 1, true), glow('a = 0.5 * smoothstep(0.0, 0.25, 1.0 - vUv.y) * uShow;', { head: 'uniform float uShow;', uniforms: { uShow: flat.uniforms.uShow } }), '#9feaff');
    this.line.renderOrder = 4;
    this.show = flat.uniforms.uShow;
  }
  update(x, y, z, ground) {
    const on = ground !== null, high = on ? y - ground : 0;
    this.ring.visible = on; this.line.visible = on && high > 0.5;
    if (!on) return;
    this.show.value = 0.5 + 0.5 * Math.min(1, high / 0.6);
    this.ring.position.set(x, ground + 0.045, z);
    this.ring.scale.setScalar(1 + Math.min(0.35, high * 0.035));
    this.line.position.set(x, ground + high / 2, z); this.line.scale.y = Math.max(0.01, high);
  }
}
