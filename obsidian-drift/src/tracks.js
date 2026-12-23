// Strecken: aus Kontrollpunkten wird ein geschlossener Kurs mit gleichmäßigen Stützstellen.
// Kein DOM, kein Rendering. Physik, Meshes, Ghost und Tests lesen alle dieselben Werte.
import { CatmullRomCurve3, Vector3 } from 'three';

const STEP = 2; // Abstand der Stützstellen in Metern

/** Aufsteigende Spirale um (cx, cz). Winkel 0 liegt im Westen, gefahren wird rechtsherum. */
function helix(cx, cz, r, turns, y0, y1) {
  const n = Math.round(turns * 8);
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * turns * Math.PI * 2;
    return [cx - Math.cos(a) * r, y0 + ((y1 - y0) * i) / n, cz - Math.sin(a) * r];
  });
}

/** Liegende Acht mit Brücke in der Mitte. Start ist oben auf der Brücke. */
function eight(width, depth, height) {
  return Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2, far = Math.sin(a) > 0 ? 1.12 : 0.92; // eine Schleife größer als die andere
    return [Math.sin(2 * a) * width * far, (height * (1 + Math.cos(a))) / 2, -Math.sin(a) * depth * far];
  });
}

// points: [x, Höhe, z] · pads: [Anteil der Runde, seitliche Lage von -1 bis 1]
// narrow: [von, bis, Breite] · rings: [von, bis] mit Lichtrahmen über der Bahn
export const COURSES = [
  {
    id: 'skyline',
    name: 'Skyline Circuit',
    text: 'Breite Bahn, lange Bögen. Hier lernst du den Drift.',
    accent: '#ff6a2c', second: '#45d9ff',
    sky: { zenith: '#07080d', mid: '#12151f', horizon: '#3a2430', corona: '#ff8a45' },
    width: 36,
    gates: 4,
    points: [
      [0, 0, 156], [0, 0, -52], [0, 3, -260], [58, 13, -455], [214, 24, -559], [390, 21, -500], [474, 10, -332],
      [448, 0, -143], [507, 6, 39], [604, 17, 202], [566, 21, 390], [390, 15, 488], [208, 8, 448], [65, 1, 448], [0, 0, 325],
    ],
    narrow: [],
    pads: [[0.06, 0], [0.235, 0.35], [0.43, -0.4], [0.62, 0.3], [0.86, -0.3]],
    rings: [[0.075, 0.13]],
  },
  {
    id: 'helix',
    name: 'Crimson Helix',
    text: 'Anderthalb Umdrehungen bergauf, dann eng bergab. Ohne Drift wird das nichts.',
    accent: '#ff2f45', second: '#ffa04d',
    sky: { zenith: '#090609', mid: '#1b0d14', horizon: '#4a1621', corona: '#ff4a45' },
    width: 27,
    gates: 5,
    points: [
      [0, 0, 100], [0, 0, 0], [0, 1, -80],
      ...helix(78, -150, 78, 1.5, 5, 50),
      [168, 52, -50], [235, 48, 30], [345, 40, 10], [425, 33, 80], [395, 27, 190], [285, 23, 200],
      [215, 17, 285], [110, 9, 335], [20, 2, 290], [0, 0, 200],
    ],
    narrow: [],
    pads: [[0.035, 0], [0.19, 0.4], [0.415, -0.3], [0.56, 0.35], [0.8, -0.35], [0.93, 0.3]],
    rings: [],
  },
  {
    id: 'apex',
    name: 'Apex Sector',
    text: 'Vollgas durch schmale Passagen. Triff die Boost-Ketten.',
    accent: '#35d4ff', second: '#ff5a2c',
    sky: { zenith: '#05080d', mid: '#0c1621', horizon: '#173b4a', corona: '#6fe0ff' },
    width: 27,
    gates: 6,
    points: [
      ...eight(330, 640, 30),
    ],
    narrow: [[0.12, 0.2, 19], [0.45, 0.54, 18], [0.8, 0.87, 19]],
    pads: [
      [0.025, 0], [0.055, 0], [0.085, 0], [0.25, 0.4], [0.37, -0.35],
      [0.47, 0], [0.495, 0.35], [0.52, -0.35], [0.7, 0.4], [0.82, 0], [0.845, 0], [0.93, 0.3],
    ],
    rings: [[0.12, 0.2], [0.8, 0.87]],
  },
];

const wrap = (i, n) => ((i % n) + n) % n;

/** Gleitender Mittelwert auf einem Ring, drei Durchgänge ergeben fast eine Glockenkurve. */
function blurRing(values, radius, passes = 3) {
  const n = values.length;
  let a = Float64Array.from(values);
  for (let p = 0; p < passes; p++) {
    const b = new Float64Array(n);
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += a[wrap(i, n)];
    for (let i = 0; i < n; i++) {
      b[i] = sum / (2 * radius + 1);
      sum += a[wrap(i + radius + 1, n)] - a[wrap(i - radius, n)];
    }
    a = b;
  }
  return a;
}

/** Verteilt die Punkte eines geschlossenen Zuges gleichmäßig über seine Länge. */
function resample(pts, n) {
  const m = pts.length, at = [0];
  for (let i = 0; i < m; i++) at.push(at[i] + pts[i].distanceTo(pts[(i + 1) % m]));
  const length = at[m];
  const out = [];
  for (let i = 0, j = 0; i < n; i++) {
    const d = (i / n) * length;
    while (at[j + 1] < d) j++;
    out.push(new Vector3().lerpVectors(pts[j], pts[(j + 1) % m], (d - at[j]) / (at[j + 1] - at[j])));
  }
  return { pts: out, length };
}

export class Track {
  constructor(course) {
    this.course = course;
    const curve = new CatmullRomCurve3(course.points.map((p) => new Vector3(...p)), true, 'centripetal');
    curve.arcLengthDivisions = 3000;
    const count = Math.round(curve.getLength() / STEP);
    const raw = curve.getSpacedPoints(count).slice(0, count);

    // Catmull-Rom springt an den Kontrollpunkten in der Krümmung. Geglättet lenkt es sich ohne Ruck.
    const [x, y, z] = ['x', 'y', 'z'].map((c) => blurRing(raw.map((p) => p[c]), 9));
    const { pts, length } = resample(raw.map((_, i) => new Vector3(x[i], y[i], z[i])), count);
    this.length = length;
    this.count = count;
    this.step = length / count;

    this.p = pts;
    this.t = pts.map((_, i) => pts[wrap(i + 1, count)].clone().sub(pts[wrap(i - 1, count)]).normalize());
    const world = new Vector3(0, 1, 0);
    const flat = this.t.map((t) => new Vector3().crossVectors(t, world).normalize());

    // Krümmung nach rechts (k) und nach oben (kv), jeweils pro Meter
    const k = [], kv = [], d = new Vector3();
    for (let i = 0; i < count; i++) {
      d.copy(this.t[wrap(i + 1, count)]).sub(this.t[wrap(i - 1, count)]).divideScalar(2 * this.step);
      k.push(d.dot(flat[i]));
      kv.push(d.y);
    }
    this.k = blurRing(k, 2);
    this.kv = blurRing(kv, 3);

    // Überhöhung: die Bahn legt sich in die Kurve
    const bank = blurRing(k.map((v) => Math.max(-0.45, Math.min(0.45, v * 26))), 10);
    this.r = []; this.u = [];
    for (let i = 0; i < count; i++) {
      const up = new Vector3().crossVectors(flat[i], this.t[i]);
      const c = Math.cos(bank[i]), s = Math.sin(bank[i]);
      this.r.push(flat[i].clone().multiplyScalar(c).addScaledVector(up, -s));
      this.u.push(up.multiplyScalar(c).addScaledVector(flat[i], s));
    }

    const w = new Array(count).fill(course.width);
    for (const [from, to, width] of course.narrow) {
      for (let i = Math.floor(from * count); i < to * count; i++) w[i] = width;
    }
    this.w = blurRing(w, 12);

    this.pads = course.pads.map(([at, side]) => {
      const s = at * length, half = this.w[Math.floor(at * count)] / 2;
      return { s, x: side * (half - 6), halfWidth: 3.6, halfLength: 8 };
    });
    // Tor 0 ist Start und Ziel
    this.gates = Array.from({ length: course.gates }, (_, i) => (i / course.gates) * length);
  }

  /** Strecke an Position s (darf auch negativ oder größer als eine Runde sein). */
  sample(s, out) {
    const f = s / this.step, fl = Math.floor(f), a = f - fl;
    const i = wrap(fl, this.count), j = (i + 1) % this.count;
    out.p.lerpVectors(this.p[i], this.p[j], a);
    out.t.lerpVectors(this.t[i], this.t[j], a).normalize();
    out.r.lerpVectors(this.r[i], this.r[j], a).normalize();
    out.u.crossVectors(out.r, out.t).normalize();
    out.k = this.k[i] + (this.k[j] - this.k[i]) * a;
    out.kv = this.kv[i] + (this.kv[j] - this.kv[i]) * a;
    out.w = this.w[i] + (this.w[j] - this.w[i]) * a;
    return out;
  }
}

export const newFrame = () => ({ p: new Vector3(), t: new Vector3(), r: new Vector3(), u: new Vector3(), k: 0, kv: 0, w: 0 });
