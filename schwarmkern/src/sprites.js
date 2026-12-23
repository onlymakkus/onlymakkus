// Alle Figuren entstehen hier im Code. Jede Figur ist ein kleines räumliches
// Modell aus Körpern, Gliedern und Platten. Es wird beim Start aus 16 Richtungen
// und in mehreren Laufphasen auf ein Sprite-Blatt gemalt. Im Spiel werden nur
// noch fertige Bilder kopiert, ohne Drehen, Weichzeichnen oder Verläufe.
import { COLORS, HOT } from './colors.js';
import { TYPES, ELITE, AI } from './balance.js';

const TAU = Math.PI * 2;
const FLAT = 0.74; // Stauchung des Bodens durch den schrägen Blick
const RISE = 0.8; // so stark hebt Höhe die Figur im Bild an

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const x = hex(a), y = hex(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
const alpha = (c, a) => `rgba(${hex(c).join(',')},${a})`;

/** Sammelt räumliche Teile und malt sie von hinten nach vorn. */
class Rig {
  constructor(yaw) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    this.parts = [];
  }
  point([x, y, z]) {
    const X = x * this.c - y * this.s, Y = x * this.s + y * this.c;
    return [X, Y * FLAT - z * RISE, Y + z * 0.75];
  }
  add(depth, draw) { this.parts.push({ depth, draw }); }

  /** Ellipsoid: a nach vorn, b zur Seite, h nach oben */
  body(x, y, z, a, b, h, color, { turn = 0, gloss = 0.5, rim = '#8fa8ff', bias = 0 } = {}) {
    const [px, py, d] = this.point([x, y, z]);
    const ct = Math.cos(turn), st = Math.sin(turn);
    const fx = ct * this.c - st * this.s, fy = (ct * this.s + st * this.c) * FLAT;
    const sx = -st * this.c - ct * this.s, sy = (-st * this.s + ct * this.c) * FLAT;
    // Umriss eines Ellipsoids: Wurzel der Summe seiner projizierten Achsen
    const xx = a * a * fx * fx + b * b * sx * sx;
    const xy = a * a * fx * fy + b * b * sx * sy;
    const yy = a * a * fy * fy + b * b * sy * sy + h * h * RISE * RISE;
    const det = Math.sqrt(Math.max(0, xx * yy - xy * xy)), tr = Math.sqrt(xx + yy + 2 * det);
    this.add(d + bias, (g) => {
      g.save();
      g.translate(px, py);
      g.transform((xx + det) / tr, xy / tr, xy / tr, (yy + det) / tr, 0, 0);
      g.beginPath(); g.arc(0, 0, 1.07, 0, TAU); g.fillStyle = '#04050a'; g.fill();
      const f = g.createRadialGradient(-0.3, -0.5, 0.05, 0, 0, 1);
      f.addColorStop(0, mix(color, '#ffffff', gloss));
      f.addColorStop(0.3, mix(color, '#ffffff', gloss * 0.22));
      f.addColorStop(0.68, mix(color, '#05060c', 0.38));
      f.addColorStop(0.9, mix(color, '#05060c', 0.76));
      f.addColorStop(1, mix(color, rim, 0.45));
      g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fillStyle = f; g.fill();
      g.restore();
    });
  }

  /** Glied aus mehreren Punkten, wird zur Spitze hin dünner */
  limb(points, w0, w1, color, { bias = 0, light = 0.45 } = {}) {
    const p = points.map((q) => this.point(q)), n = p.length - 1;
    const depth = p.reduce((s, q) => s + q[2], 0) / p.length;
    this.add(depth + bias, (g) => {
      g.lineCap = g.lineJoin = 'round';
      for (const [extra, tone, dx] of [[1.6, '#04050a', 0], [0, color, 0], [-0.62, mix(color, '#ffffff', light), -0.22]]) {
        g.strokeStyle = tone;
        for (let i = 0; i < n; i++) {
          const w = w0 + (w1 - w0) * ((i + 0.5) / n);
          g.lineWidth = extra < 0 ? w * 0.34 : w + extra;
          g.beginPath();
          g.moveTo(p[i][0] + dx * w, p[i][1] + dx * w);
          g.lineTo(p[i + 1][0] + dx * w, p[i + 1][1] + dx * w);
          g.stroke();
        }
      }
    });
  }

  /** Spitze Klinge oder Panzerplatte */
  plate(points, color, { edge = '#aebcff', bias = 0, a = 1 } = {}) {
    const p = points.map((q) => this.point(q));
    const depth = p.reduce((s, q) => s + q[2], 0) / p.length;
    this.add(depth + bias, (g) => {
      const top = Math.min(...p.map((q) => q[1])), low = Math.max(...p.map((q) => q[1]));
      const f = g.createLinearGradient(0, top, 0, low + 0.01);
      f.addColorStop(0, mix(color, '#ffffff', 0.32));
      f.addColorStop(1, mix(color, '#05060c', 0.5));
      g.beginPath();
      p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
      g.closePath();
      g.globalAlpha = a;
      g.lineJoin = 'round';
      g.lineWidth = 1.8; g.strokeStyle = '#04050a'; g.stroke();
      g.fillStyle = f; g.fill();
      g.lineWidth = 0.7; g.strokeStyle = edge; g.stroke();
      g.globalAlpha = 1;
    });
  }

  /** Leuchtpunkt. Nur sichtbar, wenn er nicht auf der abgewandten Seite liegt. */
  glow(x, y, z, r, color, { bias = 3, spread = 2.8, core = '#ffffff' } = {}) {
    const [px, py, d] = this.point([x, y, z]);
    this.add(d + bias, (g) => {
      const f = g.createRadialGradient(px, py, 0, px, py, r * spread);
      f.addColorStop(0, alpha(color, 0.85));
      f.addColorStop(0.35, alpha(color, 0.35));
      f.addColorStop(1, alpha(color, 0));
      g.fillStyle = f;
      g.fillRect(px - r * spread, py - r * spread, r * spread * 2, r * spread * 2);
      g.beginPath(); g.arc(px, py, r, 0, TAU); g.fillStyle = color; g.fill();
      g.beginPath(); g.arc(px, py, r * 0.5, 0, TAU); g.fillStyle = core; g.fill();
    });
  }

  paint(g) {
    this.parts.sort((a, b) => a.depth - b.depth);
    for (const p of this.parts) p.draw(g);
  }
}

/** Beinpaare mit Wechselschritt. phase 0..1 */
function legs(rig, { n, x0, x1, side, reach, knee, up, w, color, phase, foot = null, z = 4 }) {
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const t = n > 1 ? i / (n - 1) : 0.5;
    const beat = (phase + ((i + (s > 0 ? 1 : 0)) % 2) * 0.5) % 1;
    const swing = Math.cos(beat * TAU) * reach * 0.3, lift = Math.max(0, Math.sin(beat * TAU)) * up * 0.45;
    const hx = x0 + (x1 - x0) * t, spreadX = (t - 0.5) * reach * 1.15;
    const fx = hx + spreadX + swing, fy = s * (side + reach);
    rig.limb([[hx, s * side * 0.6, z], [hx + spreadX * 0.5 + swing * 0.4, s * (side + reach * knee), up + lift], [fx, fy, lift]], w, w * 0.5, color);
    if (foot) rig.plate([[fx - w * 0.5, fy - s * w, lift + w], [fx + w * 2.4, fy + s * w * 0.6, lift], [fx - w * 0.5, fy + s * w, lift + w * 0.4]], foot, { bias: 1 });
  }
}

const crawler = (o) => (rig, phase) => {
  const { shell, leg, eye, k = 1, spikes = 0 } = o, p = 1 + Math.sin(phase * TAU) * 0.07;
  legs(rig, { n: 3, x0: -4 * k, x1: 5 * k, side: 4 * k, reach: 9 * k, knee: 0.45, up: 8 * k, w: 2.1 * k, color: leg, phase });
  rig.body(-7 * k, 0, 6 * k, 7.6 * k * p, 5.8 * k * p, 5 * k * p, shell);
  rig.glow(-9 * k, 0, 10.5 * k, 1.5 * k * p, eye, { spread: 3.4 });
  rig.glow(-5 * k, 0, 10.8 * k, 1 * k, eye);
  rig.body(1.5 * k, 0, 6.5 * k, 4.8 * k, 4.6 * k, 4 * k, shell);
  rig.body(7 * k, 0, 6 * k, 4 * k, 3.7 * k, 3.2 * k, mix(shell, '#000000', 0.15));
  for (const s of [-1, 1]) {
    rig.limb([[9 * k, s * 2 * k, 5 * k], [13.5 * k, s * 4 * k, 4 * k], [15.5 * k, s * 1.2 * k, 3.4 * k]], 1.7 * k, 0.8 * k, leg);
    rig.glow(9.4 * k, s * 1.9 * k, 7.6 * k, 1.25 * k, eye);
  }
  for (let i = 0; i < spikes; i++) {
    const x = (-12 + i * 5.4) * k;
    rig.plate([[x - 2.4 * k, 0, 9 * k], [x - 3 * k, 0, 17 * k], [x + 2.4 * k, 0, 9.5 * k]], '#6b7184', { bias: 3, edge: eye });
    for (const s of [-1, 1]) rig.plate([[x + 2.8 * k, s * 1 * k, 10 * k], [x - 3 * k, s * 2 * k, 11 * k], [x - 2 * k, s * 7 * k, 6 * k], [x + 3 * k, s * 6 * k, 6 * k]], '#454b5e', { bias: 2, edge: '#98a4c4' });
  }
};

const MODELS = {
  crawler: { half: 25, lift: 4, dirs: 16, frames: 6, draw: crawler({ shell: '#51307c', leg: '#35224f', eye: '#b4ff39' }) },
  panzer: { half: 38, lift: 5, dirs: 16, frames: 6, draw: crawler({ shell: '#5e2a35', leg: '#3a2129', eye: '#ff7a3c', k: 1.45, spikes: 3 }) },

  drohne: {
    half: 30, lift: 12, dirs: 16, frames: 4,
    draw(rig, phase) {
      const z = 15, beat = Math.sin(phase * TAU);
      rig.body(-8, 0, z - 1, 8.4, 3.9, 3.9, '#735016');
      rig.body(-3.6, 0, z - 0.4, 2, 4.2, 4.2, '#1d1812');
      rig.limb([[-15, 0, z - 2], [-20, 0, z - 6]], 1.9, 0.6, '#ffd08a');
      rig.body(2, 0, z, 4.8, 4.6, 4.4, '#2a3040');
      rig.body(8, 0, z - 0.6, 3.7, 4, 3.2, '#39404f');
      for (const s of [-1, 1]) {
        rig.glow(10, s * 2.4, z + 0.6, 1.5, '#ffb84a');
        rig.limb([[3, s * 3, z - 3], [5, s * 7, z - 9], [2, s * 7, z - 13]], 1.3, 0.7, '#2c2a30');
        rig.plate([[3, s * 2, z + 4], [6, s * 15, z + 8 + beat * 6], [0, s * 20, z + 9 + beat * 8], [-6, s * 13, z + 6 + beat * 5]], '#7fd6e8', { a: 0.5, edge: '#d8fbff', bias: 6 });
        rig.plate([[0, s * 2, z + 4], [-5, s * 12, z + 6 - beat * 6], [-12, s * 14, z + 6 - beat * 7], [-9, s * 6, z + 4]], '#4fa3bd', { a: 0.4, edge: '#a8ecf7', bias: 5 });
      }
    },
  },

  // Artillerie: Dreibein mit langem Rohr
  spitter: {
    half: 48, lift: 12, dirs: 16, frames: 4,
    draw(rig, phase) {
      const red = '#ff3b5c', z = 17 + Math.sin(phase * TAU * 2) * 0.7;
      legs(rig, { n: 2, x0: -9, x1: 6, side: 6, reach: 13, knee: 0.5, up: 17, w: 3.6, color: '#343a4e', phase, foot: '#7b87a6', z });
      rig.body(-4, 0, z, 10, 8, 6.5, '#2b3042');
      rig.plate([[4, -7, z + 6], [-12, -8, z + 7], [-15, 0, z + 9], [-12, 8, z + 7], [4, 7, z + 6]], '#5c2230', { bias: 4, edge: red });
      rig.limb([[-6, 0, z + 8], [12, 0, z + 8], [33, 0, z + 7]], 6.4, 4.2, '#3d465e', { bias: 8 });
      rig.limb([[26, 0, z + 7.4], [34, 0, z + 7]], 6.6, 6.2, '#8b97b8', { bias: 10 });
      rig.glow(35, 0, z + 7, 2.3, red, { bias: 12, spread: 3.4 });
      rig.glow(-9, 0, z + 11, 2.6, red, { bias: 12, spread: 3.2 });
      for (const s of [-1, 1]) rig.glow(5, s * 4.6, z + 4, 1.4, red, { bias: 7 });
    },
  },
  // Kamikaze-Drohne: ein Sprengkopf mit Flügeln
  sprinter: {
    half: 32, lift: 12, dirs: 16, frames: 4,
    draw(rig, phase) {
      const red = '#ff3b5c', z = 15, beat = Math.sin(phase * TAU);
      for (const s of [-1, 1]) {
        rig.plate([[2, s * 4, z + 1], [-5, s * 17, z + 3], [-15, s * 19, z + 5], [-10, s * 5, z + 2]], '#3a4054', { bias: 1, edge: red });
        rig.glow(-14, s * 7, z, 2.2 + beat * 0.4, '#ffb066', { bias: 1, spread: 3.2 });
        rig.body(-9, s * 7, z, 5, 2.8, 2.8, '#2a2f40');
      }
      rig.body(0, 0, z, 11, 6.4, 6, '#7a1d30');
      rig.body(8, 0, z, 6, 4.6, 4.4, '#d8dcea', { gloss: 0.8 });
      rig.limb([[13, 0, z], [19, 0, z]], 2, 0.8, '#aeb8d2');
      rig.glow(-1, 0, z + 6, 3.2 + beat * 0.5, red, { bias: 10, spread: 3.4 });
    },
  },

  stalker: {
    half: 46, lift: 9, dirs: 16, frames: 6,
    draw(rig, phase) {
      const eye = '#ff4fa3', bob = Math.sin(phase * TAU * 2) * 0.8, z = 13 + bob;
      legs(rig, { n: 2, x0: -8, x1: 9, side: 5, reach: 15, knee: 0.36, up: 20, w: 3.4, color: '#3c4258', phase, foot: '#b9c6e6', z });
      rig.limb([[-10, 0, z], [-20, Math.sin(phase * TAU) * 3, z + 6], [-30, Math.sin(phase * TAU + 1) * 6, z + 3]], 4, 1.6, '#4a3560');
      rig.plate([[-28, Math.sin(phase * TAU + 1) * 6 - 2, z + 4], [-38, Math.sin(phase * TAU + 1.3) * 7, z + 1], [-28, Math.sin(phase * TAU + 1) * 6 + 2, z + 3]], '#c4d0ee', { edge: eye });
      rig.body(-6, 0, z, 9, 6, 5.6, '#3d2856');
      rig.body(5, 0, z + 1, 8, 6.8, 6.2, '#30364a');
      rig.plate([[11, -4, z + 6], [2, -7, z + 6], [-8, 0, z + 9], [2, 7, z + 6], [11, 4, z + 6]], '#4b536d', { bias: 4 });
      rig.glow(1, 0, z + 9, 1.6, eye, { bias: 8, spread: 3.4 });
      rig.body(15, 0, z + 1, 7, 4.4, 4, '#272c3d');
      for (const s of [-1, 1]) {
        rig.glow(18.5, s * 2.6, z + 2.8, 1.5, eye, { bias: 5 });
        rig.plate([[19, s * 1.5, z - 1], [27, s * 3.4, z - 4], [20, s * 4, z - 2]], '#c4d0ee', { bias: 2 });
      }
    },
  },

  brueter: {
    half: 62, lift: 13, dirs: 16, frames: 4,
    draw(rig, phase) {
      const p = 1 + Math.sin(phase * TAU) * 0.09, sac = '#a9f542';
      legs(rig, { n: 3, x0: -14, x1: 14, side: 14, reach: 17, knee: 0.4, up: 19, w: 6, color: '#3b2b40', phase, z: 12 });
      rig.body(-9, 0, 17, 25, 21, 15, '#4a2f45');
      rig.body(17, 0, 15, 12, 13, 10, '#3a2c44');
      for (const [x, y, r] of [[-22, 0, 7], [-13, -11, 7.4], [-13, 11, 7.4], [-3, 0, 8.4], [4, -11, 5], [4, 11, 5]]) {
        rig.body(x, y, 27 - Math.abs(y) * 0.3, r * p, r * p, r * p, '#5d8f22', { gloss: 0.75, rim: sac, bias: 6 });
        rig.glow(x, y, 28 - Math.abs(y) * 0.3, r * 0.3 * p, sac, { bias: 12, spread: 4.2 });
      }
      rig.plate([[30, -8, 20], [14, -14, 24], [9, 0, 28], [14, 14, 24], [30, 8, 20]], '#5b4a63', { bias: 5, edge: '#b99ec6' });
      for (const s of [-1, 1]) {
        rig.limb([[25, s * 7, 12], [36, s * 12, 9], [40, s * 4, 7]], 5, 2, '#6d5a50');
        rig.glow(29, s * 4.5, 16.5, 1.9, sac, { bias: 7 });
        rig.glow(27, s * 8.5, 16, 1.2, sac, { bias: 7 });
      }
    },
  },

  koloss: {
    half: 68, lift: 20, dirs: 16, frames: 4,
    draw(rig, phase) {
      const core = '#a86bff', z = 26 + Math.abs(Math.sin(phase * TAU)) * 1.6;
      legs(rig, { n: 2, x0: -11, x1: 11, side: 13, reach: 16, knee: 0.45, up: 22, w: 8.5, color: '#343a4e', phase, foot: '#5f6984', z: 18 });
      rig.body(0, 0, z - 2, 21, 21, 14, '#2b3042');
      for (const s of [-1, 1]) {
        rig.plate([[15, s * 6, z + 11], [18, s * 20, z + 6], [-8, s * 26, z + 6], [-17, s * 8, z + 12]], '#4a5470', { bias: 8 });
        rig.body(3, s * 24, z + 1, 10, 7, 8, '#39415a', { bias: 3 });
        rig.limb([[6, s * 25, z - 1], [31, s * 23, z - 3]], 9, 8, '#2a2f40', { bias: 6 });
        rig.glow(33, s * 23, z - 3, 2.8, core, { bias: 9 });
        rig.plate([[-14, s * 8, z + 12], [-22, s * 13, z + 26], [-10, s * 11, z + 11]], '#6f7b9b', { bias: 9, edge: core });
      }
      rig.body(-1, 0, z + 10, 10, 10, 6, '#3a2b5c', { bias: 10, rim: core });
      rig.glow(-1, 0, z + 14, 5, core, { bias: 16, spread: 3.4 });
      rig.body(19, 0, z + 4, 7, 6.5, 6, '#4b556f', { bias: 6 });
      rig.glow(24, 0, z + 6, 2, '#ff5470', { bias: 12, spread: 3.4 });
    },
  },

  // Miniboss: übergelaufener Cyber-Mech
  mech: {
    half: 104, lift: 34, dirs: 16, frames: 4, max: 1.15,
    draw(rig, phase) {
      const red = '#ff3b5c', z = 44 + Math.sin(phase * TAU * 2) * 1.5;
      legs(rig, { n: 2, x0: -16, x1: 16, side: 16, reach: 34, knee: 0.42, up: 46, w: 11, color: '#2d3244', phase, foot: '#8b97b8', z: 34 });
      rig.body(-2, 0, z - 6, 24, 24, 15, '#242938');
      rig.body(0, 0, z + 9, 21, 25, 18, '#39415a');
      rig.plate([[22, -12, z + 24], [24, 12, z + 24], [4, 24, z + 28], [-19, 14, z + 26], [-19, -14, z + 26], [4, -24, z + 28]], '#4c5672', { bias: 6 });
      for (const s of [-1, 1]) {
        rig.body(0, s * 32, z + 13, 15, 12, 13, '#4a5370', { bias: 5 });
        rig.plate([[12, s * 28, z + 25], [8, s * 45, z + 18], [-16, s * 42, z + 20], [-14, s * 26, z + 27]], '#6a2232', { bias: 14, edge: red });
        rig.limb([[3, s * 35, z + 3], [22, s * 38, z - 6], [52, s * 31, z - 5]], 13, 10, '#2a3042', { bias: 8 });
        rig.limb([[34, s * 34.5, z - 2], [58, s * 30, z - 3]], 5, 5, '#7e8bac', { bias: 12 });
        rig.glow(60, s * 30, z - 4, 3.6, red, { bias: 14, spread: 3.2 });
        rig.plate([[10, s * 7, z + 38], [2, s * 21, z + 60], [-3, s * 9, z + 38]], '#95a2c2', { bias: 14, edge: red });
        rig.glow(-24, s * 11, z + 12, 3.4, '#ff8a3c', { bias: 2, spread: 3 });
      }
      rig.body(9, 0, z + 33, 11, 10, 10, '#2c3246', { bias: 8 });
      for (const s of [-1, 0, 1]) rig.glow(18.5, s * 4.6, z + 35 + (s ? 0 : 2), 2.1, red, { bias: 14, spread: 3.2 });
      rig.glow(21, 0, z + 9, 7, red, { bias: 6, spread: 3 });
      rig.glow(-6, 0, z + 30, 4.4, red, { bias: 9, spread: 3.4 });
    },
  },

  // Boss: Schwarmkönigin
  queen: {
    half: 158, lift: 34, dirs: 16, frames: 4, max: 1,
    draw(rig, phase) {
      const p = 1 + Math.sin(phase * TAU) * 0.06, core = '#c05bff', toxin = '#b4ff39', shell = '#432561';
      legs(rig, { n: 4, x0: -24, x1: 30, side: 24, reach: 62, knee: 0.4, up: 66, w: 11, color: '#33204a', phase, foot: '#a996cf', z: 32 });
      rig.body(-58, 0, 40, 52 * p, 41 * p, 33 * p, shell);
      rig.body(-22, 0, 42, 23, 27, 22, '#352050');
      for (const [x, y, r] of [[-90, 0, 11], [-76, -22, 13], [-76, 22, 13], [-60, 0, 16], [-42, -21, 11.5], [-42, 21, 11.5]]) {
        rig.body(x, y, 68 - Math.abs(y) * 0.55 - Math.max(0, -x - 62) * 0.35, r * p, r * p, r * p, '#7a3fb0', { gloss: 0.8, rim: '#f0b8ff', bias: 10 });
        rig.glow(x, y, 71 - Math.abs(y) * 0.55 - Math.max(0, -x - 62) * 0.35, r * 0.32 * p, core, { bias: 20, spread: 4.4 });
      }
      rig.body(12, 0, 46, 30, 27, 23, shell);
      rig.plate([[36, -13, 62], [10, -26, 68], [-20, 0, 78], [10, 26, 68], [36, 13, 62]], '#5a3a82', { bias: 9, edge: '#c9a4ff' });
      rig.glow(8, 0, 74, 7.5 * p, core, { bias: 22, spread: 3.6 });
      rig.body(46, 0, 48, 19, 16, 13, '#38224f', { bias: 3 });
      for (const s of [-1, 1]) {
        for (const [a, h] of [[8, 34], [18, 26], [27, 16]]) {
          rig.plate([[40, s * (a - 6), 58], [22 - h * 0.35, s * (a + 5), 62 + h], [44, s * a, 57]], '#8468b4', { bias: 12, edge: toxin });
        }
        rig.limb([[26, s * 22, 46], [54, s * 48, 66], [84, s * 34, 38]], 10, 7, '#4b3268', { bias: 6 });
        rig.plate([[80, s * 37, 44], [118, s * 14, 16], [88, s * 27, 30]], '#d8cdf6', { bias: 10, edge: toxin });
        rig.limb([[60, s * 8, 40], [74, s * 13, 34], [79, s * 4, 30]], 6, 3, '#a996cf', { bias: 5 });
        rig.glow(60, s * 7, 53, 3.3, toxin, { bias: 12, spread: 3.4 });
        rig.glow(55, s * 12.5, 53, 2.3, toxin, { bias: 12, spread: 3.2 });
      }
    },
  },

  // Der Kern-Verteidiger
  hero: {
    half: 44, lift: 17, dirs: 24, frames: 4,
    draw(rig, phase) {
      const hot = '#ff4e1a', bob = Math.sin(phase * TAU), z = 20 + bob * 0.7;
      const white = '#dfe4ef', dark = '#2b3040';
      for (const s of [-1, 1]) {
        rig.limb([[-2, s * 5, z - 6], [-6 - bob, s * 7, z - 13], [-12, s * 6.4, z - 17 + bob * s]], 6, 4.4, dark);
        rig.plate([[-3, s * 9.5, z - 8], [-8, s * 10, z - 14], [-11, s * 5, z - 13], [-4, s * 3.5, z - 7]], white, { bias: 2 });
        rig.body(-12, s * 7, z + 3, 5.6, 4.4, 6.4, '#3c4459');
        rig.glow(-16.5, s * 7, z - 1, 2.2, '#ffb066', { bias: 1, spread: 2.6 });
      }
      rig.body(-1, 0, z - 2, 7, 8, 7, dark);
      rig.body(1, 0, z + 5, 8.4, 11, 8, '#a5adc0');
      for (const s of [-1, 1]) {
        rig.body(0, s * 13.5, z + 8, 6.6, 5.6, 6, white, { bias: 2, gloss: 0.8 });
        rig.plate([[6, s * 12, z + 14], [3, s * 19, z + 10], [-7, s * 18, z + 11], [-6, s * 11, z + 14.5]], hot, { bias: 8, edge: '#ffc9a8' });
        rig.limb([[1, s * 15, z + 3], [8, s * 15.5, z - 1], [15, s * 12.5, z]], 5.4, 4.8, '#737d95', { bias: 4 });
        rig.limb([[13, s * 12.6, z + 1], [27, s * 11.4, z + 1]], 5, 3.6, dark, { bias: 7 });
        rig.glow(28, s * 11.4, z + 1, 1.3, hot, { bias: 9 });
      }
      rig.plate([[10, -5, z + 10], [11, 5, z + 10], [1, 10, z + 13], [-8, 5, z + 12], [-8, -5, z + 12], [1, -10, z + 13]], white, { bias: 4, edge: '#ffffff' });
      rig.glow(9.5, 0, z + 6, 3.5, hot, { bias: 9, spread: 3.6 });
      rig.body(2, 0, z + 17, 6, 5.6, 6, white, { bias: 8, gloss: 0.85 });
      rig.plate([[7.6, -4, z + 18.5], [8.4, 0, z + 19], [7.6, 4, z + 18.5], [7.8, 3.4, z + 15.6], [8.6, 0, z + 15], [7.8, -3.4, z + 15.6]], hot, { bias: 14, edge: '#ffd9c2' });
      rig.glow(-5.5, 0, z + 14, 2.4, hot, { bias: 9, spread: 3.4 });
    },
  },

  wing: {
    half: 17, lift: 0, dirs: 16, frames: 1,
    draw(rig) {
      rig.body(0, 0, 0, 6.4, 5.4, 5, '#c9d0de', { gloss: 0.8 });
      for (const s of [-1, 1]) rig.plate([[4, s * 4, 1], [-3, s * 11, 0], [-8, s * 9, 0], [-5, s * 4, 2]], '#4a5470', { bias: 1 });
      rig.limb([[4, 0, 0], [12, 0, 0]], 3, 2.4, '#2b3040', { bias: 3 });
      rig.glow(-1, 0, 4.6, 1.9, '#ff4e1a', { bias: 6, spread: 3 });
    },
  },
};

export const SHEETS = Object.keys(MODELS);

/** Schneidet den leeren Rand ab. Weniger Fläche heißt weniger Arbeit beim Zeichnen. */
function bounds(g, size) {
  const { data } = g.getImageData(0, 0, size, size);
  let x0 = size, y0 = size, x1 = 0, y1 = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (data[(y * size + x) * 4 + 3] < 5) continue;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return x1 < x0 ? [0, 0, 1, 1] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/**
 * Malt alle Bilder einer Figur. Jedes Bild ist einzeln und in Originalgröße
 * abgelegt: So kopiert der Browser nur Pixel, ohne zu skalieren.
 */
async function bakeModel(name, scale, breathe) {
  const m = MODELS[name], s = Math.min(scale, m.max ?? 9), size = Math.ceil(m.half * 2 * s);
  const work = canvas(size, size), g = work.getContext('2d', { willReadFrequently: true });
  const cells = [], flash = [];
  for (let dir = 0; dir < m.dirs; dir++) for (let frame = 0; frame < m.frames; frame++) {
    const rig = new Rig((dir / m.dirs) * TAU);
    m.draw(rig, frame / m.frames);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, size, size);
    g.setTransform(s, 0, 0, s, size / 2, size / 2 + m.lift * s);
    rig.paint(g);
    const [x, y, w, h] = bounds(g, size), cell = { x: x - size / 2, y: y - size / 2, w, h };
    cells.push({ ...cell, img: await createImageBitmap(work, x, y, w, h) });
    if (!frame) { // weiße Silhouette für den Trefferblitz, eine Laufphase reicht
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = '#fff';
      g.fillRect(0, 0, size, size);
      flash.push({ ...cell, img: await createImageBitmap(work, x, y, w, h) });
    }
    await breathe();
  }
  return { cells, flash, scale: s, dirs: m.dirs, frames: m.frames };
}

// ---------- Leuchtpunkte, Ringe und andere kleine Bilder ----------

function dot(size, stops) {
  const c = canvas(size, size), g = c.getContext('2d'), r = size / 2;
  const f = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [t, col] of stops) f.addColorStop(t, col);
  g.fillStyle = f;
  g.fillRect(0, 0, size, size);
  return c;
}
function ring(size, color) {
  const c = canvas(size, size), g = c.getContext('2d'), r = size / 2;
  const f = g.createRadialGradient(r, r, 0, r, r, r);
  f.addColorStop(0.55, alpha(color, 0)); f.addColorStop(0.86, alpha(color, 0.3)); f.addColorStop(0.94, alpha(mix(color, '#ffffff', 0.6), 0.95)); f.addColorStop(1, alpha(color, 0));
  g.fillStyle = f; g.fillRect(0, 0, size, size);
  return c;
}
function orb(color, s, k) {
  const n = Math.ceil(30 * s * k), c = canvas(n, n), g = c.getContext('2d');
  g.scale(n / 30, n / 30);
  g.drawImage(dot(60, [[0, alpha(color, 0.75)], [0.4, alpha(color, 0.25)], [1, alpha(color, 0)]]), 0, 0, 30, 30);
  g.translate(15, 15);
  const face = (pts, col) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = col; g.fill(); };
  face([[0, -8], [5, 0], [0, 8], [-5, 0]], color);
  face([[0, -8], [-5, 0], [0, 0.8]], '#ffffff');
  face([[0, -8], [5, 0], [0, 0.8]], mix(color, '#ffffff', 0.5));
  face([[0, 8], [5, 0], [0, 0.8]], mix(color, '#05060c', 0.4));
  return c;
}
function saw(s) {
  const n = Math.ceil(52 * s), c = canvas(n, n), g = c.getContext('2d');
  g.scale(n / 52, n / 52);
  g.drawImage(dot(64, [[0, 'rgba(255,78,26,.55)'], [0.6, 'rgba(255,78,26,.22)'], [1, 'rgba(255,78,26,0)']]), 0, 0, 52, 52);
  g.translate(26, 26);
  g.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    g.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
    g.lineTo(Math.cos(a + 0.42) * 11.5, Math.sin(a + 0.42) * 11.5);
  }
  g.closePath();
  g.fillStyle = '#fff1e4'; g.fill();
  g.lineWidth = 1.6; g.strokeStyle = '#ff5a1f'; g.stroke();
  g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fillStyle = '#23283a'; g.fill();
  g.beginPath(); g.arc(0, 0, 3, 0, TAU); g.fillStyle = '#ff6a2b'; g.fill();
  return c;
}
function bolt(s, a, b, len, wid) { // Geschoss, zeigt nach rechts
  const c = canvas(len * s, wid * s), g = c.getContext('2d');
  g.scale(s, s);
  const f = g.createLinearGradient(0, 0, len, 0);
  f.addColorStop(0, alpha(a, 0)); f.addColorStop(0.7, alpha(a, 0.75)); f.addColorStop(1, alpha(a, 0));
  g.fillStyle = f;
  g.beginPath(); g.ellipse(len * 0.55, wid / 2, len * 0.45, wid * 0.42, 0, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(len * 0.72, wid / 2, len * 0.2, wid * 0.2, 0, 0, TAU); g.fillStyle = b; g.fill();
  return c;
}
/** Supernova: eine kleine Sonne mit Schweif */
function nova(s) {
  const c = canvas(74 * s, 44 * s), g = c.getContext('2d');
  g.scale(s, s);
  g.drawImage(bolt(1, '#ff6a2b', '#ffb84a', 70, 30), 0, 7, 70, 30);
  g.drawImage(dot(88, [[0, '#ffffff'], [0.24, '#fff0d0'], [0.4, '#ffb84a'], [0.62, 'rgba(255,90,30,.5)'], [1, 'rgba(255,78,26,0)']]), 30, 0, 44, 44);
  return c;
}
/** Kern-Splitter: goldene Scherbe mit rotem Kern */
function splinter(s) {
  const n = Math.ceil(38 * s), c = canvas(n, n), g = c.getContext('2d');
  g.scale(n / 38, n / 38);
  g.drawImage(dot(76, [[0, 'rgba(255,184,74,.95)'], [0.4, 'rgba(255,106,43,.35)'], [1, 'rgba(255,78,26,0)']]), 0, 0, 38, 38);
  g.translate(19, 19);
  const face = (pts, col) => { g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = col; g.fill(); };
  face([[1, -13], [7, -3], [3, 12], [-5, 7], [-6, -4]], '#ff8a2b');
  face([[1, -13], [-6, -4], [0, 1]], '#fff3d0');
  face([[1, -13], [7, -3], [0, 1]], '#ffcf5a');
  face([[7, -3], [3, 12], [0, 1]], '#c2410f');
  return c;
}
/** Ziffern für Schadenszahlen, damit im Spiel kein Text gesetzt werden muss */
function digits(s, size, color) {
  return Array.from({ length: 10 }, (_, i) => {
    const px = Math.max(8, Math.round(size * s)), c = canvas(px * 0.62, px * 1.15), g = c.getContext('2d');
    g.font = `800 ${px}px 'Big Shoulders Display', 'Arial Narrow', sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = Math.max(2, px * 0.2); g.strokeStyle = 'rgba(4,5,10,.9)'; g.strokeText(i, c.width / 2, c.height / 2);
    g.fillStyle = color; g.fillText(i, c.width / 2, c.height / 2);
    return c;
  });
}
/** Rot-goldener Ring unter Elite-Gegnern, mit und ohne Schild */
function halo(s, r, shield) {
  const w = r * 1.18 * 2 + 10, h = w * FLAT, c = canvas(w * s, h * s), g = c.getContext('2d');
  g.scale(s, s);
  const ring = (k, stroke, width, fill) => { g.beginPath(); g.ellipse(w / 2, h / 2, r * k, r * k * FLAT, 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); };
  ring(1, 'rgba(255,59,60,.9)', 2.8, 'rgba(255,90,30,.15)');
  if (shield) ring(1.18, 'rgba(255,196,84,.95)', 2);
  return c;
}
/** Energieschild des Schildträgers: ein flach liegender Bogen je Blickrichtung */
function guards(s, r, arc, bright) {
  return Array.from({ length: 24 }, (_, d) => {
    const w = (r + 8) * 2, h = w * FLAT + 6, c = canvas(w * s, h * s), g = c.getContext('2d');
    g.scale(s, s); g.lineCap = 'round';
    for (const [width, a] of [[9, bright ? 0.42 : 0.22], [2.8, bright ? 1 : 0.85]]) {
      g.beginPath();
      for (let i = -9; i <= 9; i++) { const b = (d / 24) * TAU + (i / 9) * arc; g.lineTo(w / 2 + Math.cos(b) * r, h / 2 + Math.sin(b) * r * FLAT); }
      g.strokeStyle = `rgba(140,232,255,${a})`; g.lineWidth = width; g.stroke();
    }
    return c;
  });
}
/** Fleck auf dem Boden. seed macht ihn wiederholbar. */
function stain(size, seed, tones, blobs) {
  const c = canvas(size, size), g = c.getContext('2d');
  let n = seed;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  for (const [tone, spread, rad] of tones) for (let i = 0; i < blobs; i++) {
    const a = rnd() * TAU, d = rnd() ** 0.8 * spread * size, r = (0.4 + rnd() * 0.6) * rad * size;
    const x = size / 2 + Math.cos(a) * d, y = size / 2 + Math.sin(a) * d * FLAT;
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, tone); f.addColorStop(0.6, tone); f.addColorStop(1, tone.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = f;
    g.beginPath(); g.ellipse(x, y, r, r * FLAT, 0, 0, TAU); g.fill();
  }
  return c;
}

export const SPARK_SIZES = 14, SPARK_STEP = 4; // Pixel
function resized(img, w, h = w) {
  const c = canvas(w, h);
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return c;
}
// Schattenbreite je Figur, in Spieleinheiten
const SHADOWS = { crawler: 17, drohne: 15, sprinter: 18, spitter: 27, stalker: 27, panzer: 25, brueter: 42, koloss: 46, mech: 78, queen: 120 };

/** Lädt alle Bilder. progress(0..1), liefert das fertige Set. */
export async function bake(scale, progress = () => {}) {
  await document.fonts.load("800 20px 'Big Shoulders Display'").catch(() => {});
  const art = { scale };
  let last = performance.now();
  const breathe = async () => {
    if (performance.now() - last < 12) return;
    await new Promise((r) => setTimeout(r));
    last = performance.now();
  };
  const total = SHEETS.reduce((n, k) => n + MODELS[k].dirs * MODELS[k].frames, 0);
  let done = 0;
  for (const name of SHEETS) art[name] = await bakeModel(name, scale, () => { progress(++done / total); return breathe(); });
  art.dots = COLORS.map((c) => dot(48, [[0, '#ffffff'], [0.16, mix(c, '#ffffff', 0.5)], [0.36, alpha(c, 0.6)], [1, alpha(c, 0)]]));
  // Funken in festen Größen, damit auch sie nur kopiert werden
  art.sparks = art.dots.map((d) => Array.from({ length: SPARK_SIZES }, (_, i) => resized(d, (i + 1) * SPARK_STEP)));
  art.lights = COLORS.map((c) => dot(128, [[0, alpha(c, 0.75)], [0.3, alpha(c, 0.32)], [1, alpha(c, 0)]]));
  art.aura = resized(art.lights[HOT], Math.round(420 * scale), Math.round(310 * scale));
  art.rings = COLORS.map((c) => ring(256, c));
  art.orbs = [orb('#4fe0d0', scale, 0.72), orb('#5aa8ff', scale, 0.95), orb('#8f7bff', scale, 1.25), splinter(scale)];
  art.shadow = dot(64, [[0, 'rgba(0,0,0,.8)'], [0.45, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]);
  art.shadows = {};
  for (const [name, width] of Object.entries(SHADOWS)) {
    const w = Math.round(width * 2.1 * scale), h = Math.round(w * 0.62);
    art.shadows[name] = resized(art.shadow, w, h);
  }
  art.halos = {};
  for (const k in TYPES) if (!TYPES[k].boss) art.halos[k] = [false, true].map((on) => halo(scale, TYPES[k].r * ELITE.size * 1.5, on));
  art.guards = [1, ELITE.size].map((k) => [false, true].map((on) => guards(scale, TYPES.koloss.r * 1.35 * k, AI.shield.arc, on)));
  art.smoke = dot(64, [[0, 'rgba(120,130,155,.34)'], [0.5, 'rgba(90,100,125,.16)'], [1, 'rgba(70,80,105,0)']]);
  art.saw = saw(scale);
  // Schuss, Supernova, Splitter der Drohnen: Nummer = look eines Geschosses
  art.shots = [bolt(scale, '#ff6a2b', '#fff3e6', 46, 14), nova(scale), bolt(scale, '#7fe9ff', '#ffffff', 34, 9)];
  art.digits = [digits(scale, 13, '#eef2ff'), digits(scale, 21, '#ffcf5a'), digits(scale, 13, '#8fb4d8')];
  art.foeShot = dot(40, [[0, '#ffffff'], [0.22, '#ffd2da'], [0.36, '#ff3b5c'], [0.52, 'rgba(255,59,92,.42)'], [1, 'rgba(255,59,92,0)']]);
  const sizes = (img, list) => list.map((w) => resized(img, Math.round(w * scale)));
  art.scorch = [11, 57, 93].map((n) => sizes(stain(160, n, [['rgba(2,2,4,.3)', 0.24, 0.17], ['rgba(0,0,0,.42)', 0.12, 0.13]], 26), [46, 80, 145, 220, 345, 480]));
  art.goo = [['rgba(92,150,24,.3)', 5], ['rgba(92,52,140,.34)', 23], ['rgba(140,60,40,.3)', 71]].map(([tone, n]) => sizes(stain(64, n, [[tone, 0.3, 0.1]], 13), [49, 62, 98]));
  return art;
}
