// Der Gleiter: facettierter Obsidian-Rumpf, zwei Ausleger mit Leuchtflügeln, Kanzel, zwei Düsen.
import * as THREE from 'three';
import { Builder, glow, v3 } from './glow.js';
import { newFrame } from './tracks.js';

export const NOZZLES = [v3(-0.62, 0.12, 2.75), v3(0.62, 0.12, 2.75)];
export const TIPS = [v3(-2.3, 0.1, 2.3), v3(2.3, 0.1, 2.3)];

// Querschnitt: Mitte oben, Schulter, Kante, Bauch. Die linke Seite wird gespiegelt.
const ring = (z, top, sx, sy, ex, ey, bx, by, cx = 0) => [
  v3(cx, top, z), v3(cx - sx, sy, z), v3(cx - ex, ey, z), v3(cx - bx, by, z), v3(cx + bx, by, z), v3(cx + ex, ey, z), v3(cx + sx, sy, z),
];

let parts;
function geometries() {
  if (parts) return parts;
  const hull = new Builder(), trim = new Builder(), glass = new Builder(), rings = new Builder();
  hull.loft([
    ring(-3.9, 0.02, 0.05, 0, 0.09, -0.05, 0.05, -0.1),
    ring(-2.5, 0.2, 0.22, 0.13, 0.42, -0.06, 0.24, -0.2),
    ring(-1.0, 0.42, 0.42, 0.27, 0.74, -0.04, 0.44, -0.28),
    ring(0.5, 0.62, 0.52, 0.42, 0.98, 0, 0.6, -0.32),
    ring(1.8, 0.56, 0.6, 0.44, 1.06, 0.04, 0.7, -0.3),
    ring(2.6, 0.4, 0.62, 0.34, 0.98, 0.08, 0.66, -0.18),
  ]);
  for (const s of [-1, 1]) {
    // Ausleger: laufen spitz nach vorn, wie zwei Klingen
    hull.loft([
      ring(-2.9, -0.04, 0.03, -0.05, 0.05, -0.09, 0.03, -0.13, s * 1.72),
      ring(-1.3, 0.14, 0.12, 0.1, 0.24, -0.06, 0.14, -0.26, s * 1.86),
      ring(0.9, 0.24, 0.17, 0.18, 0.33, -0.02, 0.2, -0.3, s * 1.98),
      ring(2.4, 0.2, 0.12, 0.15, 0.24, 0.02, 0.14, -0.18, s * 2.04),
    ]);
    // Tragfläche, nach vorn gepfeilt
    const P = (x, y, z) => v3(s * x, y, z);
    const slab = [P(0.6, -0.02, -0.5), P(1.9, -0.08, -1.0), P(1.9, 0.0, -1.0), P(0.6, 0.12, -0.5), P(0.7, -0.02, 1.7), P(1.95, -0.06, 1.2), P(1.95, 0.06, 1.2), P(0.7, 0.14, 1.7)];
    hull.block(s > 0 ? slab : [slab[1], slab[0], slab[3], slab[2], slab[5], slab[4], slab[7], slab[6]]);
    // Heckflosse, nach außen gekippt
    hull.block([P(1.98, 0.15, 1.0), P(2.06, 0.15, 1.0), P(2.3, 0.72, 2.0), P(2.24, 0.72, 2.0), P(1.96, 0.15, 2.4), P(2.08, 0.15, 2.4), P(2.34, 0.78, 2.7), P(2.27, 0.78, 2.7)]);

    // Leuchtflügel: Außenkante der Ausleger, Vorderkante der Fläche, Spitze der Flosse
    trim.tint('#ff6a2c', 1.9);
    trim.block([P(1.8, -0.06, -2.3), P(1.84, -0.06, -2.3), P(1.84, 0, -2.3), P(1.8, 0, -2.3), P(2.3, -0.05, 0.9), P(2.35, -0.05, 0.9), P(2.35, 0.03, 0.9), P(2.3, 0.03, 0.9)]);
    trim.block([P(2.3, -0.05, 0.9), P(2.35, -0.05, 0.9), P(2.35, 0.03, 0.9), P(2.3, 0.03, 0.9), P(2.26, 0, 2.3), P(2.31, 0, 2.3), P(2.31, 0.06, 2.3), P(2.26, 0.06, 2.3)]);
    trim.block([P(2.22, 0.72, 1.95), P(2.32, 0.72, 1.95), P(2.32, 0.77, 1.95), P(2.22, 0.77, 1.95), P(2.25, 0.78, 2.72), P(2.36, 0.78, 2.72), P(2.36, 0.84, 2.72), P(2.25, 0.84, 2.72)]);
    trim.tint('#45d9ff', 1.5);
    trim.block([P(0.68, 0.1, -0.56), P(1.66, 0.0, -0.95), P(1.66, 0.04, -0.95), P(0.68, 0.14, -0.56), P(0.68, 0.1, -0.46), P(1.66, 0.0, -0.85), P(1.66, 0.04, -0.85), P(0.68, 0.14, -0.46)]);
    trim.block([P(0.34, 0.5, 1.0), P(0.4, 0.5, 1.0), P(0.4, 0.53, 1.0), P(0.34, 0.53, 1.0), P(0.4, 0.42, 2.5), P(0.46, 0.42, 2.5), P(0.46, 0.47, 2.5), P(0.4, 0.47, 2.5)]);

    // Düse: dunkler Mantel, glühender Ring, heller Kern
    const circle = (r, z) => Array.from({ length: 10 }, (_, i) => v3(s * 0.62 + Math.cos((-i / 10) * 6.2832) * r, 0.12 + Math.sin((-i / 10) * 6.2832) * r, z));
    hull.loft([circle(0.3, 1.7), circle(0.37, 2.4), circle(0.33, 2.78)]);
    const a = circle(0.33, 2.8), b = circle(0.25, 2.8), c = v3(s * 0.62, 0.12, 2.81);
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      rings.tint('#ff7a35', 2.2).quad(a[i], a[j], b[j], b[i]);
      rings.tint('#ffe3c4', 2.6).tri(b[i], b[j], c);
    }
  }
  glass.loft([
    ring(-1.35, 0.36, 0.06, 0.34, 0.1, 0.3, 0.08, 0.26),
    ring(-0.6, 0.66, 0.2, 0.55, 0.3, 0.36, 0.2, 0.3),
    ring(0.3, 0.8, 0.24, 0.66, 0.34, 0.46, 0.2, 0.36),
    ring(1.25, 0.62, 0.1, 0.58, 0.16, 0.5, 0.1, 0.4),
  ]);
  const body = hull.geometry();
  parts = { hull: body, trim: trim.geometry(), glass: glass.geometry(), rings: rings.geometry(), edges: new THREE.EdgesGeometry(body, 24) };
  return parts;
}

function flameGeometry() {
  const b = new Builder();
  // Zwei gekreuzte Flächen je Düse, UV.y läuft von der Düse nach hinten
  for (const n of NOZZLES) for (const [dx, dy] of [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]]) {
    const r = 0.42, p = (k, z) => v3(n.x + dx * r * k, n.y + dy * r * k, n.z + z);
    b.quad(p(-1, 0), p(1, 0), p(1, 1), p(-1, 1));
  }
  return b.geometry();
}

export function createCraft() {
  const g = geometries(), root = new THREE.Group();
  const flame = { uPower: { value: 0.3 }, uHot: { value: 0 }, uDrift: { value: 0 } };
  root.add(
    new THREE.Mesh(g.hull, new THREE.MeshStandardMaterial({ color: 0x23262f, metalness: 0.88, roughness: 0.24, envMapIntensity: 1.7 })),
    new THREE.LineSegments(g.edges, new THREE.LineBasicMaterial({ color: 0x9fb2dc, transparent: true, opacity: 0.2, depthWrite: false })),
    new THREE.Mesh(g.glass, new THREE.MeshStandardMaterial({ color: 0x0b1a22, metalness: 0.4, roughness: 0.06, emissive: 0x1795b8, emissiveIntensity: 0.55, envMapIntensity: 2.4 })),
    new THREE.Mesh(g.trim, glow('', { additive: false, side: THREE.FrontSide })),
    new THREE.Mesh(g.rings, glow('c *= 0.55 + 0.6 * uPower;', { additive: false, head: 'uniform float uPower;', uniforms: flame })),
    new THREE.Mesh(flameGeometry(), glow(`
      float x = abs(vUv.x * 2.0 - 1.0), y = vUv.y;
      float body = smoothstep(1.0 - y * 0.75, 0.0, x) * pow(1.0 - y, 1.5);
      float core = smoothstep(0.45 * (1.0 - y), 0.0, x) * smoothstep(0.75, 0.0, y);
      float flick = 0.86 + 0.14 * sin(uTime * 71.0 + y * 9.0) * sin(uTime * 43.0);
      vec3 warm = mix(vec3(1.0, 0.33, 0.1), vec3(0.2, 0.75, 1.0), uHot);
      c = warm * body * 1.5 + vec3(1.0, 0.86, 0.72) * core * 1.3; a = flick * min(1.0, 0.25 + uPower);`,
    { head: 'uniform float uPower, uHot;', uniforms: flame, vertex: 'pos.z += uv.y * (0.4 + uPower * 4.2 + uHot * 2.6);' })),
  );
  root.children.at(-1).frustumCulled = false;

  // Lichtkissen auf der Fahrbahn, bleibt flach liegen
  const under = new THREE.Mesh(new Builder().quad(v3(-4.4, 0, 5.2), v3(4.4, 0, 5.2), v3(4.4, 0, -5.2), v3(-4.4, 0, -5.2)).geometry(), glow(`
    float d = length((vUv - 0.5) * vec2(2.0, 2.0));
    float soft = pow(max(0.0, 1.0 - d), 1.6);
    c = mix(vec3(1.0, 0.38, 0.14), vec3(0.2, 0.75, 1.0), uDrift) * soft; a = 0.4 + 0.45 * uDrift;`, { head: 'uniform float uDrift;', uniforms: flame }));
  const shadow = new THREE.Mesh(new Builder().quad(v3(-2.8, 0, 4), v3(2.8, 0, 4), v3(2.8, 0, -4), v3(-2.8, 0, -4)).geometry(),
    glow('c = vec3(0.0); a = 0.75 * smoothstep(1.0, 0.25, length((vUv - 0.5) * 2.0));', { additive: false }));
  under.renderOrder = 2; shadow.renderOrder = 1;
  return { root, under, shadow, flame };
}

/** Ghost: gleiche Form, aber nur Kanten und Randleuchten. Verdeckt nie die Sicht. */
export function createGhostCraft() {
  const g = geometries(), root = new THREE.Group(), uniforms = { uAlpha: { value: 0 } };
  const lines = new THREE.LineBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  root.add(
    new THREE.Mesh(g.hull, glow('float rim = pow(1.0 - abs(dot(normalize(vNormalW), vView)), 1.6); c = vec3(0.16, 0.72, 1.0) * (0.14 + rim * 1.1); a = uAlpha;', { head: 'uniform float uAlpha;', uniforms, side: THREE.FrontSide })),
    new THREE.LineSegments(g.edges, lines),
  );
  root.visible = false;
  return { root, fade(alpha) { uniforms.uAlpha.value = alpha; lines.opacity = alpha * 0.55; root.visible = alpha > 0.01; } };
}

const F = newFrame(), X = v3(0, 0, 0), Y = v3(0, 0, 0), Z = v3(0, 0, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();

/** Setzt ein Objekt auf die Bahn. nose, roll und pitch gelten relativ zur Bahn. */
export function place(object, track, { dist, x, height, nose = 0, roll = 0, pitch = 0 }) {
  track.sample(dist, F);
  Z.copy(F.t).negate();
  object.position.copy(F.p).addScaledVector(F.r, x).addScaledVector(F.u, height);
  object.quaternion.setFromRotationMatrix(M.makeBasis(F.r, F.u, Z)).multiply(Q.setFromEuler(E.set(pitch, -nose, -roll, 'YXZ')));
  return F;
}

/** Sichtbare Bewegung des Gleiters: Rollen, Nicken, Schweben. Reine Optik, die Physik merkt davon nichts. */
export class CraftPose {
  constructor() { this.reset(); }
  reset() { this.roll = 0; this.pitch = 0; this.last = 0; this.bump = 0; }
  update(racer, dt, time) {
    const soft = (rate) => 1 - Math.exp(-rate * dt);
    const pull = Math.min(1, racer.speed / 60);
    const lean = (racer.steer * 0.5 + racer.slip * 0.75) * pull;
    this.roll += (lean - this.roll) * soft(7);
    const push = dt > 0 ? (racer.speed - this.last) / dt : 0;
    this.last = racer.speed;
    this.pitch += (Math.max(-0.14, Math.min(0.12, push * 0.0014 - racer.lift * 0.02)) - this.pitch) * soft(5);
    this.bump *= Math.exp(-6 * dt);
    const idle = 1.25 - pull * 0.65;
    this.dist = racer.dist; this.x = racer.x;
    this.height = racer.height + (Math.sin(time * 2.1) * 0.1 + Math.sin(time * 3.7 + 1) * 0.045) * idle;
    this.nose = racer.nose * 1.15;
    this.visRoll = this.roll + Math.sin(time * 1.6) * 0.022 * idle + this.bump * Math.sin(time * 38) * 0.12;
    return this;
  }
  apply(object, track) { return place(object, track, { dist: this.dist, x: this.x, height: this.height, nose: this.nose, roll: this.visRoll, pitch: this.pitch }); }
}
