// Obsidian-Glas und Leuchten: Materialien, dazu eine Schmiede, die viele Platten zu einem Mesh verbindet.
import * as THREE from 'three';

/** Für alle Materialien gemeinsam, einmal je Bild gesetzt */
export const shared = { time: { value: 0 }, fog: { value: 0.011 } };
/** Effekte auf dieser Ebene erscheinen nicht im Spiegelboden */
export const FX_LAYER = 1;

/**
 * Dunkles Glas mit Lichtkante. Eckpunkte mit `glow` > 0 leuchten in ihrer eigenen Farbe.
 * Uniforms: uHeat (Leuchtstärke), uFlash (Treffer), uRim (Farbe der Kante)
 */
export function obsidian(rim, { heat = 1, rough = 0.24, rimPower = 1 } = {}) {
  const u = { uHeat: { value: heat }, uFlash: { value: 0 }, uRim: { value: new THREE.Color(rim).multiplyScalar(rimPower) }, uHot: { value: new THREE.Color(0, 0, 0) } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0.55, envMapIntensity: 1.5 });
  m.userData = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHeat, uFlash; uniform vec3 uRim, uHot; varying float vGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 own = vColor.rgb; diffuseColor.rgb *= 1.0 - min(1.0, vGlow);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float edge = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);
        totalEmissiveRadiance += (own + uHot * step(0.01, vGlow)) * vGlow * uHeat + uRim * edge * 0.55 + (uRim * 1.4 + 0.35) * uFlash * (0.25 + edge);`);
  };
  m.customProgramCacheKey = () => 'obsidian';
  return m;
}

/** Leuchtendes Material mit eigenem Muster. `body` rechnet auf `vec3 c` und `float a`. */
export function glow(body, { uniforms = {}, additive = true, head = '', vertex = '', vhead = '', test = true, colors = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uTime: shared.time, uFog: shared.fog },
    transparent: true, depthWrite: false, depthTest: test, side: THREE.DoubleSide, vertexColors: colors,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vP, vN, vV; varying float vDist; uniform float uTime; ${head} ${vhead}
      void main() {
        vUv = uv; vec3 pos = position; vec3 nor = normal;
        ${vertex}
        #ifdef USE_INSTANCING
          mat4 mm = modelMatrix * instanceMatrix;
        #else
          mat4 mm = modelMatrix;
        #endif
        vec4 w = mm * vec4(pos, 1.0); vec4 mv = viewMatrix * w;
        vP = position; vN = normalize(mat3(mm) * nor); vV = normalize(cameraPosition - w.xyz); vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vP, vN, vV; varying float vDist; uniform float uTime, uFog; ${head}
      void main() {
        vec3 c = vec3(1.0); float a = 1.0;
        ${body}
        gl_FragColor = vec4(c, a * exp(-uFog * uFog * vDist * vDist));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const A = v3(), B = v3(), N = v3(), C = v3(), E = new THREE.Euler(), M = new THREE.Matrix4();

/** Sammelt Platten, Kristalle und Leuchtstreifen und macht daraus eine einzige Geometrie. */
export class Forge {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.glow = []; this.c = new THREE.Color(); this.g = 0; }
  ink(color, glowing = 0) { this.c.set(color); this.g = glowing; return this; }
  tri(a, b, c, mid) {
    N.crossVectors(A.subVectors(b, a), B.subVectors(c, a));
    if (N.lengthSq() < 1e-12) return;
    N.normalize();
    // Alle Teile sind konvex: Flächen immer von der Mitte weg ausrichten
    if (mid && N.dot(C.subVectors(a, mid)) < 0) { N.negate(); [b, c] = [c, b]; }
    for (const p of [a, b, c]) { this.pos.push(p.x, p.y, p.z); this.nor.push(N.x, N.y, N.z); this.col.push(this.c.r, this.c.g, this.c.b); this.glow.push(this.g); }
  }
  /** Haut aus Ringen mit gleich vielen Punkten, oben und unten geschlossen */
  hull(rings) {
    const mid = v3(), n = rings[0].length;
    for (const r of rings) for (const p of r) mid.add(p);
    mid.divideScalar(n * rings.length);
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      this.tri(rings[i][j], rings[i][k], rings[i + 1][k], mid); this.tri(rings[i][j], rings[i + 1][k], rings[i + 1][j], mid);
    }
    for (const r of [rings[0], rings.at(-1)]) for (let j = 1; j < n - 1; j++) this.tri(r[0], r[j], r[j + 1], mid);
    return this;
  }
  /**
   * Platte mit abgeschlagenen Kanten. at = Mitte, size = [breit, hoch, tief].
   * top/bottom = Verjüngung oben/unten, lean = Versatz der Oberseite, turn = Drehung, cut = Eckenschnitt
   */
  slab(at, size, { top = 1, bottom = 1, lean = [0, 0], turn = [0, 0, 0], cut = 0.24, bevel = 0.12 } = {}) {
    const [w, h, d] = size, pair = (s) => (Array.isArray(s) ? s : [s, s]), [tx, tz] = pair(top), [bx, bz] = pair(bottom);
    const small = Math.min(w, h, d), e = bevel * small;
    M.makeRotationFromEuler(E.set(...turn)).setPosition(...at);
    const rings = [[-h / 2, 1 - (2 * e) / Math.min(w, d)], [-h / 2 + e, 1], [h / 2 - e, 1], [h / 2, 1 - (2 * e) / Math.min(w, d)]].map(([y, s]) => {
      const u = y / h + 0.5, x = (w / 2) * s * (bx + (tx - bx) * u), z = (d / 2) * s * (bz + (tz - bz) * u), c = cut * Math.min(x, z) * 1.4;
      return [[-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c], [x - c, z], [-x + c, z], [-x, z - c], [-x, -z + c]]
        .map(([px, pz]) => v3(px + lean[0] * u, y, pz + lean[1] * u).applyMatrix4(M));
    });
    return this.hull(rings);
  }
  /** Doppelspitzer Kristall */
  gem(at, [rx, ry, rz], { sides = 6, turn = [0, 0, 0], up = 0.5 } = {}) {
    M.makeRotationFromEuler(E.set(...turn)).setPosition(...at);
    const ring = Array.from({ length: sides }, (_, i) => { const a = (i / sides) * 6.2832; return v3(Math.sin(a) * rx, (up - 0.5) * ry * 2, Math.cos(a) * rz).applyMatrix4(M); });
    const mid = v3().setFromMatrixPosition(M), a = v3(0, -ry, 0).applyMatrix4(M), b = v3(0, ry, 0).applyMatrix4(M);
    for (let i = 0; i < sides; i++) { this.tri(a, ring[i], ring[(i + 1) % sides], mid); this.tri(b, ring[i], ring[(i + 1) % sides], mid); }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glow, 1));
    return g;
  }
}

/**
 * Gelenkfigur: je Gelenk ein Mesh, bewegt über Posen. Eine Pose ist { gelenk: [x, y, z] } in Bogenmaß,
 * `root` verschiebt die ganze Figur. Übergänge laufen immer von der aktuellen Haltung aus.
 */
export class Rig {
  constructor(joints, material) {
    this.group = new THREE.Group(); this.joints = {}; this.names = ['root', ...Object.keys(joints)];
    for (const [name, { on, at, make }] of Object.entries(joints)) {
      let node;
      if (make) { const f = new Forge(); make(f); node = new THREE.Mesh(f.geometry(), material); } else node = new THREE.Group();
      node.position.set(...at); node.rotation.order = 'YXZ'; node.name = name;
      (on ? this.joints[on] : this.group).add(node);
      this.joints[name] = node;
    }
    const n = this.names.length * 3;
    this.now = new Float32Array(n); this.from = new Float32Array(n); this.base = new Float32Array(n);
    this.id = -1;
  }
  get meshes() { return this.names.map((n) => this.joints[n]).filter((o) => o?.isMesh); }
  /** Setzt einen Wert der Grundhaltung (Stehen, Laufen, Schweben) */
  set(name, x = 0, y = 0, z = 0) { const i = this.names.indexOf(name) * 3; this.base[i] = x; this.base[i + 1] = y; this.base[i + 2] = z; }
  #value(pose, i) { const v = pose?.[this.names[(i / 3) | 0]]; return v ? (v[i % 3] ?? 0) : this.base[i]; }

  /** anim = { id, wind, hit, rest, t }, clip = { wind: Pose, hit: Pose } oder nichts für die Grundhaltung */
  update(dt, anim, clip) {
    if (anim.id !== this.id) { this.id = anim.id; this.from.set(this.now); }
    const { t, wind, hit, rest } = anim, soft = 1 - Math.exp(-13 * dt);
    for (let i = 0; i < this.now.length; i++) {
      let v;
      if (!clip || t > wind + hit + rest) v = this.now[i] + (this.base[i] - this.now[i]) * soft;
      else if (t < wind) { const u = t / wind, e = 1 - (1 - u) ** 3; v = this.from[i] + (this.#value(clip.wind, i) - this.from[i]) * e; }
      else if (t < wind + hit) { const u = (t - wind) / hit, e = u * u * (3 - 2 * u); const a = this.#value(clip.wind, i); v = a + (this.#value(clip.hit, i) - a) * e; }
      else { const u = Math.max(0, ((t - wind - hit) / rest - 0.4) / 0.6), e = u * u * (3 - 2 * u); const a = this.#value(clip.hit, i); v = a + (this.base[i] - a) * e; }
      this.now[i] = v;
    }
    const n = this.now;
    this.group.position.set(n[0], n[1], n[2]);
    for (let k = 1; k < this.names.length; k++) this.joints[this.names[k]].rotation.set(n[k * 3], n[k * 3 + 1], n[k * 3 + 2]);
  }
  snap() { this.now.set(this.base); this.id = -1; }
}

/** Zufall mit festem Startwert: die Arena sieht jedes Mal gleich aus */
export function seeded(seed) {
  let h = seed >>> 0;
  return () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
