// Gegenstände der Welt. Jeder wird einmal in Bildschirmauflösung gezeichnet und danach nur noch kopiert.
import { TAU, seeded, lerp } from './world.js';

export function surface(w, h, opaque) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d', opaque ? { alpha: false } : undefined)];
}
const channels = new Map();
export function rgb(hex) {
  let c = channels.get(hex);
  if (!c) { c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); if (channels.size < 500) channels.set(hex, c); }
  return c;
}
export const rgba = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(lerp(v, q[i], t)).toString(16).padStart(2, '0')).join('')}`; };

export const INK = { ice: '#72e0ff', amber: '#ffb75e', red: '#ff5d4a', green: '#6df5b8', violet: '#b48cff', pink: '#ff8fc6', white: '#ffffff', teal: '#5df2d0', magma: '#ff7a3c', gold: '#ffd27a' };

/** Weicher Lichtfleck, als Bild vorberechnet */
const glows = new Map();
export function glow(color) {
  if (glows.has(color)) return glows.get(color);
  const [c, g] = surface(160, 160), grad = g.createRadialGradient(80, 80, 0, 80, 80, 80);
  for (let i = 0; i <= 12; i++) { const t = i / 12; grad.addColorStop(t, rgba(color, ((1 - t) ** 2 * (1 + t * 0.6)).toFixed(3))); }
  g.fillStyle = grad;
  g.fillRect(0, 0, 160, 160);
  glows.set(color, c);
  return c;
}

export function box(g, x, y, w, h, r, fill, stroke, width = 1.4) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}
export function oval(g, x, y, rx, ry, fill, stroke, width = 1.4) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}
export function poly(g, points, fill, stroke, width = 1) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.lineJoin = 'round'; g.stroke(); }
}
export function line(g, points, color, width, cap = 'round') {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = cap;
  g.lineJoin = 'round';
  g.stroke();
}
export const fade = (g, x0, y0, x1, y1, ...stops) => { const f = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c)); return f; };
const shadow = (g, x, y, rx, ry, a = 0.5) => { g.save(); g.translate(x, y); g.scale(rx, ry); const s = g.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, `rgba(4,5,12,${a})`); s.addColorStop(0.6, `rgba(4,5,12,${a * 0.7})`); s.addColorStop(1, 'rgba(4,5,12,0)'); g.fillStyle = s; g.fillRect(-1, -1, 2, 2); g.restore(); };

const FROST = ['#eefaff', '#8fd0f2', '#2f6b9a'], DECK = ['#93a6cc', '#4c5c80', '#27324c'];
const STEEL = ['#8d93a8', '#5a6078', '#363b50'], RUST = ['#b9826a', '#80543f', '#4b322b'];

function prism(g, x, h, w, lean, hue) {
  const [hi, mid, low] = hue, tx = x + lean;
  poly(g, [[x - w, 0], [tx - w * 0.8, -h * 0.72], [tx, -h], [x, 2]], fade(g, 0, -h, 0, 0, hi, mid, low));
  poly(g, [[x + w, 0], [tx + w * 0.8, -h * 0.66], [tx, -h], [x, 2]], fade(g, 0, -h, 0, 0, mid, low, low));
  line(g, [[tx, -h], [x, 1]], 'rgba(255,255,255,.55)', 0.9);
  line(g, [[tx, -h], [tx - w * 0.8, -h * 0.72], [x - w, 0]], 'rgba(255,255,255,.35)', 0.8);
}
const CRYSTAL = [['#d8fbff', '#58c8ff', '#2a5fc0'], ['#e4f0ff', '#6aa2ff', '#3a48b8'], ['#d4fff8', '#4fe0d8', '#1f7fa0'], ['#f0e4ff', '#a58bff', '#4f3ea8']];
const CAP = [['#9dffe6', '#2fbfa8', '#1a6f78'], ['#b9f6ff', '#3fa6e0', '#24528f'], ['#f2c9ff', '#a56bea', '#55309c'], ['#ffe0b0', '#f09a5a', '#8f4a3a']];

function shroom(g, x, y, h, w, hue, rnd) {
  g.save();
  g.translate(x, y);
  const bend = (rnd() - 0.5) * h * 0.3;
  g.beginPath();
  g.moveTo(-w * 0.2, 0);
  g.quadraticCurveTo(bend * 0.2 - w * 0.12, -h * 0.5, bend - w * 0.13, -h);
  g.lineTo(bend + w * 0.13, -h);
  g.quadraticCurveTo(bend * 0.2 + w * 0.16, -h * 0.5, w * 0.24, 0);
  g.fillStyle = fade(g, -w * 0.2, 0, w * 0.24, 0, '#f4efe6', '#a9b2c4', '#5e6880');
  g.fill();
  g.translate(bend, -h);
  oval(g, 0, 1, w * 0.86, w * 0.24, hue[0]);
  oval(g, 0, 1.4, w * 0.6, w * 0.14, mix(hue[0], '#ffffff', 0.5));
  g.beginPath();
  g.moveTo(-w, 1);
  g.bezierCurveTo(-w * 1.02, -w * 0.95, w * 1.02, -w * 0.95, w, 1);
  g.quadraticCurveTo(0, w * 0.16, -w, 1);
  g.fillStyle = fade(g, 0, -w * 0.8, 0, 2, hue[0], hue[1], hue[2]);
  g.fill();
  g.globalAlpha = 0.75;
  for (const [a, b, r] of [[-0.45, -0.25, 0.11], [0.1, -0.5, 0.14], [0.52, -0.22, 0.09], [-0.08, -0.17, 0.07]]) oval(g, a * w, b * w, r * w, r * w * 0.75, '#fff');
  g.restore();
}

/** Name: [links/rechts, hoch, runter, zeichnen(g, zufall, variante, zustand)] in Welteinheiten, Ursprung am Boden */
const ART = {
  lantern: [24, 66, 10, (g) => {
    shadow(g, 0, 0, 15, 7);
    box(g, -6, -5, 12, 6, 2, fade(g, -6, 0, 6, 0, ...STEEL));
    line(g, [[0, -4], [0, -52]], '#4a4f66', 4);
    line(g, [[-1, -4], [-1, -52]], '#8e95ae', 1);
    line(g, [[0, -52], [0, -58], [11, -58], [11, -53]], '#5d637c', 2.6);
    poly(g, [[4, -53], [18, -53], [16, -36], [6, -36]], fade(g, 0, -53, 0, -36, '#ffe9b8', '#ffc163', '#f0893c'), '#3b3f54', 1.6);
    oval(g, 11, -44, 2.6, 4.4, '#fff8e0');
    box(g, 3, -56, 16, 3.6, 1.5, '#6a708a');
    box(g, 5, -37, 12, 3, 1.4, '#4a4f66');
  }],
  crystal: [36, 74, 12, (g, rnd, v) => {
    shadow(g, 0, 0, 30, 11);
    const hue = CRYSTAL[v];
    for (const [x, h, w, lean] of [[-14, 34, 6, -9], [13, 42, 7, 8], [-4, 62 - v * 4, 9, -2], [6, 30, 6, 3], [-9, 18, 5, -5], [17, 17, 5, 6]]) { g.save(); g.translate(0, Math.abs(x) * -0.1 + (h < 32 ? 4 : 0)); prism(g, x + (rnd() - 0.5) * 4, h * (0.85 + rnd() * 0.25), w, lean, hue); g.restore(); }
  }],
  shard: [16, 26, 6, (g, rnd, v) => { shadow(g, 0, 0, 13, 5, 0.4); prism(g, -3, 17 + rnd() * 6, 3.6, -2, CRYSTAL[v]); prism(g, 4, 11 + rnd() * 5, 3, 3, CRYSTAL[v]); prism(g, 0, 7, 3, 0, CRYSTAL[v]); }],
  mushroom: [34, 74, 12, (g, rnd, v) => {
    shadow(g, 0, 0, 24, 9);
    shroom(g, -14, 1, 17, 9, CAP[v], rnd);
    shroom(g, 0, 0, 40 + rnd() * 12, 21, CAP[v], rnd);
    shroom(g, 13, 4, 12, 7.5, CAP[v], rnd);
  }],
  shrooms: [24, 28, 9, (g, rnd, v) => { shadow(g, 0, 0, 18, 6, 0.35); for (const [x, y, h, w] of [[-9, -1, 13, 6.5], [2, 0, 17, 7.5], [10, 3, 9, 5], [-3, 5, 7, 4.4]]) shroom(g, x, y, h, w, CAP[(v + 2) % 4], rnd); }],
  rock: [32, 44, 11, (g, rnd, v) => {
    shadow(g, 0, 0, 28, 10);
    const h = 24 + v * 4, a = -4 + rnd() * 8;
    poly(g, [[-22, 1], [-17, -h * 0.6], [a, -h], [a + 2, -h * 0.35], [-6, 5]], fade(g, 0, -h, 0, 0, '#6d7498', '#343852', '#1f2234'));
    poly(g, [[a, -h], [16, -h * 0.7], [23, -1], [a + 2, -h * 0.35]], fade(g, 0, -h, 0, 0, '#464b6a', '#23263a'));
    poly(g, [[-6, 5], [a + 2, -h * 0.35], [23, -1], [12, 6]], '#191b2a');
    line(g, [[-17, -h * 0.6], [a, -h], [16, -h * 0.7]], 'rgba(200,214,255,.6)', 1.1);
    line(g, [[a, -h], [a + 2, -h * 0.35], [-6, 5]], 'rgba(190,205,255,.28)', 0.9);
  }],
  barrel: [16, 34, 7, (g, rnd, v) => {
    shadow(g, 0, 0, 15, 6);
    const c = [STEEL, RUST, ['#6fa2a8', '#3f6a74', '#263f4a'], ['#c79a55', '#8a6434', '#4f3920']][v];
    box(g, -10, -24, 20, 26, 3, fade(g, -10, 0, 10, 0, c[1], c[0], c[1], c[2]));
    oval(g, 0, 2, 10, 3.4, c[2]);
    for (const y of [-17, -7]) line(g, [[-10, y], [10, y]], 'rgba(10,12,22,.45)', 1.6, 'butt');
    oval(g, 0, -24, 10, 3.8, c[0], c[2], 1);
    oval(g, 3, -24, 2, 0.9, c[2]);
  }],
  crate: [20, 34, 8, (g) => {
    shadow(g, 0, 0, 19, 7);
    box(g, -14, -21, 28, 23, 2.5, fade(g, 0, -21, 0, 2, '#a0745a', '#6b4a3c'));
    poly(g, [[-14, -20], [-10, -28], [10, -28], [14, -20]], fade(g, 0, -28, 0, -20, '#d3a17c', '#b07f60'), '#5a3d31', 1);
    box(g, -14, -21, 28, 23, 2.5, null, '#4a3229', 1.8);
    line(g, [[-11, -18], [11, -1]], '#543a30', 2.4); line(g, [[11, -18], [-11, -1]], '#543a30', 2.4);
    box(g, -5, -13, 10, 7, 1.5, '#ffb75e', '#5a3d31', 1);
  }],
  plates: [30, 34, 11, (g, rnd, v) => {
    shadow(g, 0, 0, 27, 10);
    for (let i = 0; i < 4; i++) {
      const c = i % 2 ? RUST : STEEL, w = 21 - i * 3, x = (rnd() - 0.5) * 8, y = -i * 5;
      poly(g, [[x - w, y], [x - w * 0.6, y - 8], [x + w, y - 6], [x + w * 0.7, y + 3]], fade(g, 0, y - 8, 0, y + 3, c[0], c[1]), c[2], 1);
    }
    line(g, [[-6, -18], [4 + v * 3, -30]], '#9aa1b8', 2.6); oval(g, 4 + v * 3, -30, 3, 3, '#5a6078', '#9aa1b8', 1.2);
  }],
  coil: [22, 34, 9, (g) => {
    shadow(g, 0, 0, 20, 8);
    for (let i = 0; i < 5; i++) { oval(g, 0, -i * 4.6, 15, 6.4, null, i % 2 ? '#c98556' : '#7d4a35', 4.6); oval(g, 0, -i * 4.6 - 1.2, 15, 6.4, null, 'rgba(255,220,190,.25)', 1); }
    line(g, [[12, -18], [18, -26], [15, -31]], '#c98556', 2.4);
  }],
  antenna: [22, 86, 9, (g) => {
    shadow(g, 0, 0, 16, 6);
    line(g, [[-9, 1], [0, -70], [9, 1]], '#5a6078', 2.4); line(g, [[-6, -18], [5, -32], [-4, -42], [3, -54]], '#444a61', 1.6); line(g, [[-7, -12], [7, -12]], '#5a6078', 1.8);
    line(g, [[-10, -60], [10, -66]], '#8d93a8', 2.2); oval(g, 0, -74, 3.4, 3.4, '#ff7a66', '#5a2a2a', 1);
  }],
  post: [26, 58, 9, (g, rnd, v) => {
    shadow(g, 0, 0, 14, 6);
    line(g, [[0, 0], [4, -46]], '#5c4a48', 5); line(g, [[-1.4, 0], [2.6, -46]], '#94756b', 1.4);
    line(g, [[-9, -40], [16, -44]], '#6d5650', 3.4);
    g.beginPath(); g.moveTo(15, -43); g.bezierCurveTo(24, -20, 12 + v, -22, 18, -6); g.strokeStyle = '#1b1d2b'; g.lineWidth = 2.6; g.stroke();
    g.beginPath(); g.moveTo(-8, -40); g.bezierCurveTo(-18, -26, -8, -18, -13, -12); g.stroke();
    for (const [x, y] of [[18, -6], [-13, -12]]) { line(g, [[x - 2, y], [x - 3, y + 4]], '#e8a06a', 1.2); line(g, [[x + 1, y], [x + 3, y + 4]], '#e8a06a', 1.2); }
  }],
  dish: [52, 84, 15, (g, rnd, v) => {
    shadow(g, 0, 0, 44, 15);
    poly(g, [[-20, 4], [-6, -34], [8, -34], [22, 4]], fade(g, 0, -34, 0, 4, ...STEEL)); poly(g, [[-10, 2], [0, -26], [12, 2]], '#23273a');
    g.save(); g.translate(2, -44); g.rotate(-0.5 + v * 0.12);
    oval(g, 0, 0, 38, 25, fade(g, -30, -20, 30, 20, '#c9cede', '#7a8098', '#3c4158'), '#2b3044', 1.6);
    oval(g, 3, 2, 31, 19, fade(g, -20, -14, 24, 14, '#4a5068', '#8f96ae'), 'rgba(20,22,36,.5)', 1);
    line(g, [[-24, -6], [30, 8]], 'rgba(30,33,50,.4)', 1); line(g, [[6, -17], [0, 21]], 'rgba(30,33,50,.4)', 1);
    poly(g, [[22, 6], [35, 10], [27, 17], [18, 14]], '#252a3e');
    line(g, [[-22, 12], [6, -26], [16, 14]], '#aab0c4', 1.8); oval(g, 6, -27, 4.4, 4.4, '#ff9a5c', '#4b322b', 1.2);
    g.restore();
  }],
  pebble: [10, 8, 4, (g, rnd) => { for (let i = 0; i < 4; i++) { const x = (rnd() - 0.5) * 13, y = (rnd() - 0.5) * 5, r = 1.4 + rnd() * 2.2; oval(g, x + 0.8, y + 0.8, r, r * 0.6, 'rgba(8,9,18,.5)'); oval(g, x, y, r, r * 0.72, ['#8a90ab', '#6d7290', '#a49fb0'][i % 3]); } }],
  sign: [20, 34, 7, (g) => {
    shadow(g, 0, 0, 14, 5); line(g, [[0, 0], [0, -12]], '#5a6078', 4);
    poly(g, [[-14, -12], [-11, -27], [11, -27], [14, -12]], fade(g, 0, -27, 0, -12, '#59617e', '#2b3046'), '#8d95b4', 1.2);
    poly(g, [[-10.5, -14], [-8.5, -24.5], [8.5, -24.5], [10.5, -14]], '#12283c'); for (const y of [-22, -19, -16]) line(g, [[-7, y], [y === -19 ? 2 : 7, y]], '#8fe6ff', 1.3);
  }],
  rover8: [28, 40, 9, (g) => {
    shadow(g, 0, 0, 24, 8); g.save(); g.rotate(-0.12);
    for (const x of [-15, 5]) box(g, x, -8, 10, 9, 3, '#2a2d3f');
    box(g, -16, -29, 32, 23, 9, fade(g, 0, -29, 0, -6, '#a8a493', '#6d6a63'), '#46444a', 1.2); box(g, -11, -25, 22, 14, 5, '#10141f');
    line(g, [[-6, -17], [-2, -17]], '#ffb75e', 1.8); line(g, [[3, -17], [7, -17]], '#ffb75e', 1.8);
    g.restore();
    for (const [x, y] of [[-14, -27], [-9, -31], [12, -26]]) shroom(g, x, y, 5, 3.4, CAP[0], () => 0.5);
    oval(g, -4, -31, 6, 2.4, '#4fae84');
  }],
  pillar: [24, 84, 11, (g) => {
    shadow(g, 0, 0, 22, 8); box(g, -14, -8, 28, 11, 2, fade(g, -14, 0, 14, 0, '#6b6594', '#8f88bb', '#39355a'));
    box(g, -9, -68, 18, 62, 2, fade(g, -9, 0, 9, 0, '#5a5580', '#9189bd', '#3a365c')); box(g, -13, -76, 26, 10, 2, fade(g, -13, 0, 13, 0, '#7a74a5', '#a69fd0', '#4a4570'));
    box(g, -2.4, -58, 4.8, 40, 2.4, '#d9c8ff', '#4a4570', 1); poly(g, [[9, -50], [4, -44], [9, -38]], '#2c2947');
  }],
  bed: [64, 26, 34, (g, rnd) => {
    shadow(g, 0, 6, 62, 26, 0.35);
    oval(g, 0, 4, 52, 24, '#2c2430', '#8f97b4', 3.4); oval(g, 0, 4, 45, 19, '#3a2d36');
    for (let i = -2; i <= 2; i++) line(g, [[-36 + Math.abs(i) * 6, 4 + i * 7], [36 - Math.abs(i) * 6, 4 + i * 7]], 'rgba(20,14,22,.6)', 2);
    for (let i = 0; i < 15; i++) { const x = -34 + (i % 5) * 17 + (rnd() - 0.5) * 4, y = -8 + Math.floor(i / 5) * 12; if (Math.hypot(x / 45, (y - 4) / 19) > 0.95) continue; line(g, [[x, y], [x, y - 7]], '#6fcf8e', 1.6); oval(g, x - 3, y - 7, 3.4, 1.8, '#8ff0a8'); oval(g, x + 3, y - 8, 3.4, 1.8, '#5fd596'); }
  }],
  bench: [62, 84, 14, (g) => {
    shadow(g, 0, 0, 54, 15); for (const x of [-38, 32]) box(g, x, -22, 7, 24, 1.5, '#363b50');
    box(g, -36, -20, 72, 16, 2, '#262a3d'); for (const x of [-32, -10, 12]) { box(g, x, -17, 19, 10, 1.6, '#3f4560', '#5a6180', 1); box(g, x + 7, -13, 5, 1.6, 0.8, '#ffb75e'); }
    box(g, -45, -29, 90, 10, 3, fade(g, 0, -29, 0, -19, '#d0a27c', '#8a6350'), '#543c33', 1.2);
    box(g, -34, -62, 40, 30, 4, '#23283b', '#7d86a6', 1.8); box(g, -30, -58, 32, 21, 2, fade(g, 0, -58, 0, -37, '#17506a', '#0d2738')); line(g, [[-26, -44], [-18, -50], [-12, -46], [-3, -54]], '#8fe6ff', 1.6); box(g, -18, -33, 8, 5, 1, '#4a5068');
    line(g, [[20, -29], [20, -60], [33, -68]], '#6a708a', 2.8); poly(g, [[27, -70], [39, -66], [38, -56], [24, -62]], '#ffb75e', '#5a4030', 1.2); oval(g, 31, -58, 5, 2.6, '#fff1cc');
    line(g, [[14, -31], [26, -35]], '#c4cadd', 3); oval(g, 27, -35.4, 3.6, 3, null, '#c4cadd', 2.2); box(g, 34, -36, 8, 8, 1.6, '#5df2d0', '#1c5a58', 1);
  }],
  ship: [98, 156, 24, (g) => {
    shadow(g, 0, 0, 82, 22);
    for (const s of [-1, 1]) { line(g, [[s * 34, -34], [s * 58, -2]], '#4a5068', 7); line(g, [[s * 34, -34], [s * 58, -2]], '#8d95b0', 2); box(g, s * 58 - 11, -4, 22, 6, 3, '#6a7190'); }
    box(g, -17, -22, 34, 13, 4, '#2a2e42'); poly(g, [[-13, -10], [13, -10], [19, -2], [-19, -2]], '#1b1e2e');
    poly(g, [[-44, -52], [-80, -26], [-74, -18], [-40, -28]], fade(g, -80, 0, -40, 0, '#ff9a5c', '#c4603e'), '#4d2c28', 1.4); poly(g, [[44, -52], [80, -26], [74, -18], [40, -28]], fade(g, 40, 0, 80, 0, '#e07f4c', '#8d432f'), '#4d2c28', 1.4);
    g.beginPath(); g.moveTo(-46, -34); g.bezierCurveTo(-52, -92, -28, -132, 0, -146); g.bezierCurveTo(28, -132, 52, -92, 46, -34); g.quadraticCurveTo(0, -12, -46, -34); g.closePath();
    g.fillStyle = fade(g, -48, 0, 48, 0, '#b9b3aa', '#fbf4e6', '#cfc6b8', '#6f6c78'); g.fill(); g.strokeStyle = '#3d3d50'; g.lineWidth = 1.6; g.stroke();
    g.save(); g.clip(); g.fillStyle = '#ff9a5c'; g.fillRect(-60, -48, 120, 7); g.fillStyle = '#3d4158'; g.fillRect(-60, -41, 120, 3); poly(g, [[-30, -126], [0, -150], [30, -126], [0, -119]], '#ff9a5c'); g.restore();
    oval(g, 0, -90, 21, 21, '#3b4058'); oval(g, 0, -90, 16.5, 16.5, fade(g, -10, -104, 10, -76, '#fff0c4', '#ffb75e', '#c56a34')); g.beginPath(); g.arc(0, -90, 12.5, 3.4, 4.6); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.6; g.lineCap = 'round'; g.stroke();
    for (const x of [-30, 30]) oval(g, x, -60, 4.4, 4.4, '#ffcf8a', '#3b4058', 1.8);
    line(g, [[-7, -36], [-7, -26]], '#6f7690', 1.6); line(g, [[7, -36], [7, -26]], '#6f7690', 1.6); g.font = '700 10px "IBM Plex Mono",monospace'; g.fillStyle = '#5b5a68'; g.textAlign = 'center'; g.fillText('OM-9', 0, -54);
  }],
  tower: [96, 336, 32, (g, rnd, v, lit) => {
    shadow(g, 0, 0, 90, 28, 0.6);
    // Streifen, Hülle und Dach in den Farben des Sektors
    const [stripe, shell, roof] = [
      [['#2a2d44', '#4b5072', '#232538', '#12131f'], ['#a9a39c', '#f6eedf', '#c2b7a9', '#625f6c'], ['#ff9a5c', '#ffbb7d', '#8d432f']],
      [['#1d3f60', '#4d8ab8', '#1c3a58', '#0d1f33'], ['#a8c8dc', '#f4fdff', '#b4d6ea', '#54768e'], ['#5fc4f2', '#b4ecff', '#26648e']],
      [['#3c211a', '#7a4632', '#331b15', '#180c0a'], ['#a08274', '#e6c6b0', '#a8806c', '#523a34'], ['#ff6a3a', '#ff9a5e', '#7a2c1c']],
      [['#1b2640', '#465e90', '#18223a', '#0a0f1c'], ['#8fa4cc', '#eef5ff', '#9db4dc', '#46587c'], ['#ffd27a', '#fff0c4', '#9a7434']],
    ][v];
    poly(g, [[-72, 4], [-56, -28], [56, -28], [72, 4], [40, 18], [-40, 18]], fade(g, -72, 0, 72, 0, '#3c4160', '#565c80', '#1f2236')); line(g, [[-56, -28], [56, -28]], '#8f98c0', 1.4); poly(g, [[-40, 18], [-30, -14], [30, -14], [40, 18]], fade(g, 0, -14, 0, 18, '#2c3049', '#14162a'));
    const at = (y) => lerp(43, 24, (-y - 24) / 206);
    for (let i = 0; i < 6; i++) {
      const y0 = -24 - i * 34.4, y1 = y0 - 34.4, a = at(y0), b = at(y1), dark = i % 2;
      poly(g, [[-a, y0], [-b, y1], [b, y1], [a, y0]], fade(g, -a, 0, a, 0, ...(dark ? stripe : shell)));
      line(g, [[-b, y1], [b, y1]], 'rgba(20,20,34,.45)', 1.4, 'butt');
    }
    for (const [x, y] of [[-6, -76], [6, -128], [-3, -182]]) { box(g, x - 6, y - 10, 12, 18, 6, '#262a3f'); box(g, x - 4, y - 8, 8, 14, 4, lit ? '#ffe3a8' : fade(g, 0, y - 8, 0, y + 6, '#7a5a3c', '#3c2f33')); }
    g.beginPath(); g.moveTo(-14, -14); g.lineTo(-14, -44); g.arc(0, -44, 14, Math.PI, 0); g.lineTo(14, -14); g.closePath(); g.fillStyle = '#1a1c2c'; g.fill(); g.strokeStyle = '#ffb75e'; g.lineWidth = 2; g.stroke(); oval(g, 8, -30, 1.8, 1.8, '#ffb75e');
    box(g, -35, -240, 70, 11, 3, fade(g, -35, 0, 35, 0, '#5a6084', '#8d95be', '#2c3049')); for (let x = -32; x <= 32; x += 8) line(g, [[x, -240], [x, -253]], '#6b729a', 1.4); line(g, [[-34, -253], [34, -253]], '#a5aed4', 2);
    box(g, -20, -287, 40, 47, 3, lit ? fade(g, 0, -287, 0, -240, '#fffbe8', '#ffd27a', '#ff9e4a') : fade(g, 0, -287, 0, -240, '#3e4a66', '#222a40')); for (const x of [-20, -7, 7, 20]) line(g, [[x, -287], [x, -240]], '#23263a', 2.4);
    oval(g, 0, -263, 7, 9, lit ? '#ffffff' : '#5b6788');
    poly(g, [[-30, -285], [-20, -304], [0, -318], [20, -304], [30, -285]], fade(g, -30, 0, 30, 0, ...roof), '#2b2430', 1.4); line(g, [[0, -318], [0, -331]], '#a5aed4', 2); oval(g, 0, -331, 2.6, 2.6, '#ffb75e');
  }],
  relay: [40, 124, 16, (g, rnd, v, lit) => {
    shadow(g, 0, 0, 38, 14);
    poly(g, [[-30, 2], [-24, -14], [24, -14], [30, 2], [14, 9], [-14, 9]], fade(g, -30, 0, 30, 0, '#4a5072', '#767ea6', '#262a40')); line(g, [[-24, -14], [24, -14]], '#a5aed4', 1.2);
    box(g, -9, -40, 18, 28, 3, fade(g, -9, 0, 9, 0, '#5a6084', '#a0a8cc', '#363b56')); box(g, -3, -34, 6, 16, 3, lit ? '#ffe3a8' : '#3a2530');
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 8, -38); g.bezierCurveTo(s * 34, -48, s * 34, -84, s * 15, -102); g.lineTo(s * 12, -94); g.bezierCurveTo(s * 23, -80, s * 22, -56, s * 5, -46); g.closePath(); g.fillStyle = fade(g, 0, -100, 0, -40, '#b9c0de', '#5a6084', '#363b56'); g.fill(); g.strokeStyle = '#1f2236'; g.lineWidth = 1.2; g.stroke(); oval(g, s * 14, -101, 4, 4, lit ? '#ffb75e' : '#ff5d4a', '#1f2236', 1.2); }
    if (!lit) { oval(g, 0, -70, 9, 9, '#2a2d42', '#5a6084', 1.6); line(g, [[-3, -76], [1, -70], [-2, -65]], '#6b729a', 1.2); }
  }],
  // ---------- Truhen, Logs und Geräte, in jedem Sektor gleich ----------
  chest: [24, 44, 9, (g, rnd, v, open) => {
    shadow(g, 0, 0, 22, 8);
    box(g, -16, -15, 32, 17, 3, fade(g, 0, -15, 0, 2, '#4d5678', '#262b42'), '#8d95b4', 1.3); box(g, -16, -9, 32, 3, 1, '#ffd27a');
    if (open) { poly(g, [[-16, -15], [-13, -33], [13, -33], [16, -15]], fade(g, 0, -33, 0, -15, '#39405c', '#1c2034'), '#8d95b4', 1.2); oval(g, 0, -15, 13, 3, '#0f1220'); } else { g.beginPath(); g.moveTo(-16, -15); g.bezierCurveTo(-15, -29, 15, -29, 16, -15); g.closePath(); g.fillStyle = fade(g, 0, -27, 0, -15, '#7f8ab2', '#4a5274'); g.fill(); g.strokeStyle = '#aab2cf'; g.lineWidth = 1.2; g.stroke(); box(g, -5, -18, 10, 9, 2, '#ffd27a', '#6b4a2a', 1.1); oval(g, 0, -13.6, 1.7, 1.7, '#5a3b20'); }
  }],
  log: [20, 58, 8, (g, rnd, v, read) => {
    shadow(g, 0, 0, 16, 6); poly(g, [[-10, 2], [-6, -9], [6, -9], [10, 2]], fade(g, -10, 0, 10, 0, '#4a5274', '#8089ac', '#2b3048')); line(g, [[0, -9], [0, -20]], '#6a708a', 4);
    box(g, -14, -46, 28, 28, 5, '#141a2c', read ? '#6df5b8' : '#8fe6ff', 1.8); for (const [y, w] of [[-40, 16], [-35, 11], [-30, 18], [-25, 8]]) line(g, [[-9, y], [-9 + w, y]], read ? 'rgba(109,245,184,.7)' : '#9fe9ff', 1.7);
  }],
  terminal: [40, 82, 12, (g, rnd, v, on) => {
    shadow(g, 0, 0, 36, 12); poly(g, [[-26, 3], [-20, -16], [20, -16], [26, 3]], fade(g, -26, 0, 26, 0, ...DECK, DECK[1])); box(g, -30, -66, 60, 46, 7, '#0d1424', '#8fb4e8', 2);
    box(g, -25, -61, 50, 36, 4, fade(g, 0, -61, 0, -25, on ? '#3a2f18' : '#12344c', '#0c1626')); for (let i = 0; i < 5; i++) line(g, [[-19, -55 + i * 6], [-19 + 12 + ((i * 17) % 26), -55 + i * 6]], on ? '#ffd27a' : '#8feaff', 1.6);
    for (const s of [-1, 1]) line(g, [[s * 30, -60], [s * 34, -72]], '#6f8fc0', 2); box(g, -14, -20, 28, 5, 2, '#26324c', '#6f8fc0', 1);
  }],
  // Spiegelknoten: 0 Mond, 1 Stern, 2 Sonne
  node: [30, 96, 12, (g, rnd, v, on) => {
    shadow(g, 0, 0, 26, 9); poly(g, [[-20, 3], [-13, -14], [13, -14], [20, 3]], fade(g, -20, 0, 20, 0, ...FROST, FROST[1])); box(g, -5, -36, 10, 24, 2, fade(g, -5, 0, 5, 0, '#5b88ac', '#c8ecff', '#2f5a80'));
    poly(g, [[0, -88], [22, -62], [0, -34], [-22, -62]], on ? fade(g, 0, -88, 0, -34, '#ffffff', '#9fe9ff', '#4aa8e6') : fade(g, 0, -88, 0, -34, '#54789a', '#24435f'), on ? '#ffffff' : '#8fb8d4', 2);
    const c = on ? '#0d3a5c' : '#bfe6ff';
    if (v === 0) { g.beginPath(); g.arc(0, -61, 9, 0.9, TAU - 0.9); g.arc(5, -61, 7, TAU - 1.3, 1.3, true); g.closePath(); g.fillStyle = c; g.fill(); } else if (v === 1) poly(g, Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 4 : 10; return [Math.cos(a) * r, -61 + Math.sin(a) * r]; }), c); else { oval(g, 0, -61, 5, 5, c); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(g, [[Math.cos(a) * 7.5, -61 + Math.sin(a) * 7.5], [Math.cos(a) * 11, -61 + Math.sin(a) * 11]], c, 2); } }
  }],
  valve: [32, 70, 12, (g, rnd, v, on) => {
    shadow(g, 0, 0, 27, 9); box(g, -9, -30, 18, 33, 3, fade(g, -9, 0, 9, 0, RUST[1], RUST[0], RUST[2])); for (const y of [-26, -4]) box(g, -13, y, 26, 6, 2, fade(g, -13, 0, 13, 0, RUST[0], '#d9a184', RUST[2]));
    g.save(); g.translate(0, -44); g.rotate(on ? 0.6 : 0); oval(g, 0, 0, 19, 19, null, on ? '#6df5b8' : '#ff6a4a', 5); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; line(g, [[0, 0], [Math.cos(a) * 18, Math.sin(a) * 18]], '#c4cadd', 3.4); } oval(g, 0, 0, 5, 5, '#e6ebfa', '#3b3f54', 1.2); g.restore();
  }],

  // ---------- Kryo-Spalte ----------
  glacier: [46, 92, 15, (g, rnd, v) => {
    shadow(g, 0, 0, 38, 13);
    for (const [x, h, w, lean] of [[-20, 40, 12, -8], [20, 48, 12, 9], [-2, 74 - v * 6, 17, -3], [10, 32, 11, 5], [-12, 22, 9, -7]]) { g.save(); g.translate(0, h < 35 ? 5 : 0); prism(g, x + (rnd() - 0.5) * 5, h * (0.9 + rnd() * 0.2), w, lean, v % 2 ? ['#f2fcff', '#7cc6ee', '#1f5688'] : ['#dff6ff', '#4e93c6', '#123a63']); g.restore(); }
    oval(g, 0, 3, 32, 7, 'rgba(236,249,255,.75)');
  }],
  icicle: [22, 48, 9, (g, rnd, v) => { shadow(g, 0, 0, 18, 7); prism(g, -6, 26 + v * 3, 6, -3, FROST); prism(g, 6, 36 - v * 3, 6.5, 3, FROST); prism(g, 1, 16, 5, 0, FROST); oval(g, 0, 2, 15, 4, 'rgba(236,249,255,.8)'); }],
  snow: [34, 18, 10, (g, rnd) => { for (let i = 0; i < 4; i++) oval(g, (rnd() - 0.5) * 36, (rnd() - 0.5) * 6, 9 + rnd() * 9, 3 + rnd() * 3.4, i % 2 ? 'rgba(236,249,255,.62)' : 'rgba(200,232,250,.5)'); }],
  snowman: [24, 62, 9, (g) => {
    shadow(g, 0, 0, 19, 7); for (const [y, r] of [[-11, 14], [-30, 10.5]]) oval(g, 0, y, r, r * 0.95, fade(g, -r, y - r, r, y + r, '#ffffff', '#dff0fb', '#8fb2cc'), '#7a9ab4', 1); oval(g, 0, -30, 5, 4, null); for (const s of [-1, 1]) { oval(g, s * 3.6, -32, 1.6, 1.9, '#17263a'); line(g, [[s * 11, -16], [s * 20, -25]], '#6d5650', 2); } line(g, [[0, -28.6], [7, -27]], '#ff9a5c', 3);
    box(g, -9, -47, 18, 8, 2, '#3a4060', '#8d95b4', 1); oval(g, 0, -39.4, 13, 3, '#4c5478'); for (const y of [-14, -8]) oval(g, 0, y, 1.6, 1.6, '#3a4060');
  }],
  shelf: [30, 84, 11, (g, rnd, v) => {
    shadow(g, 0, 0, 27, 9); box(g, -22, -72, 44, 74, 3, '#16283a', '#7fb8c8', 1.6);
    for (let r = 0; r < 4; r++) { const y = -56 + r * 18; line(g, [[-20, y], [20, y]], '#5b8ea0', 2.4, 'butt'); let x = -18; while (x < 14) { const w = 3 + rnd() * 5, h = 8 + rnd() * 5; if (rnd() < 0.82) box(g, x, y - h - 1, w, h, 0.8, ['#5df2d0', '#8fe6ff', '#c8d4ea', '#ffb75e'][Math.floor(rnd() * 4)]); x += w + 1.4; } }
    oval(g, -4 + v * 3, -72, 15, 4, '#eaf8ff'); for (const x of [-16, -6, 9, 17]) poly(g, [[x - 2, -72], [x + 2, -72], [x, -63 + rnd() * 5]], '#d5f1ff');
  }],

  // ---------- Rost-Schmiede ----------
  pipe: [34, 88, 12, (g, rnd, v) => {
    shadow(g, 0, 0, 30, 11);
    for (const [x, h, w] of [[-11, 70 - v * 5, 9], [10, 48 + v * 5, 8]]) { box(g, x - w, -h, w * 2, h + 3, 3, fade(g, x - w, 0, x + w, 0, RUST[1], '#d19a7c', RUST[1], RUST[2]), '#2c1712', 1); for (const y of [-h, -h * 0.5, -6]) box(g, x - w - 3, y, w * 2 + 6, 7, 2, fade(g, x - w, 0, x + w, 0, STEEL[1], STEEL[0], STEEL[2]), '#2c1712', 0.8); oval(g, x, -h, w, 3.6, '#1a0f0d', '#d19a7c', 1.2); }
    line(g, [[-9, -34], [9, -30]], '#c98556', 5); poly(g, [[-15, -28], [-9, -22], [-13, -14], [-18, -20]], '#ff8a3c');
  }],
  vent: [22, 24, 10, (g) => { shadow(g, 0, 0, 20, 8); oval(g, 0, -3, 15, 8.5, '#5a3427', '#c08060', 2); oval(g, 0, -5, 11, 6, '#ff9a4a'); for (let i = -2; i <= 2; i++) line(g, [[i * 4.4, -10], [i * 4.4, 0]], '#33201a', 2.6); }],
  anvil: [28, 38, 9, (g) => { shadow(g, 0, 0, 24, 8); poly(g, [[-13, 2], [-7, -9], [7, -9], [13, 2]], '#2b3048', '#6a708a', 1); box(g, -5, -17, 10, 10, 1, '#3b415c'); poly(g, [[-24, -27], [18, -27], [18, -18], [7, -16], [-9, -16]], fade(g, 0, -27, 0, -16, '#aab2cf', '#4a5170'), '#22263a', 1.2); box(g, -8, -30, 18, 4, 1, '#ff9a4a', '#ffd27a', 1); }],
  gear: [32, 48, 11, (g, rnd, v) => {
    shadow(g, 0, 0, 28, 9); g.save(); g.translate(0, -17); g.rotate(v * 0.3); g.scale(1, 0.92);
    poly(g, Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU, r = i % 4 < 2 ? 23 : 18; return [Math.cos(a) * r, Math.sin(a) * r]; }), fade(g, -18, -18, 18, 18, ...(v % 2 ? RUST : STEEL)), '#1f1512', 1.6); oval(g, 0, 0, 8, 8, '#1a100e', '#d19a7c', 1.6); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; oval(g, Math.cos(a) * 13, Math.sin(a) * 13, 2.4, 2.4, '#241612'); } g.restore();
  }],
  furnace: [48, 124, 16, (g) => {
    shadow(g, 0, 0, 42, 14); box(g, 10, -116, 15, 50, 2, fade(g, 10, 0, 25, 0, RUST[1], RUST[0], RUST[2]), '#2c1712', 1); box(g, 7, -118, 21, 7, 2, RUST[2]);
    g.beginPath(); g.moveTo(-34, 4); g.lineTo(-34, -46); g.bezierCurveTo(-32, -88, 32, -88, 34, -46); g.lineTo(34, 4); g.closePath(); g.fillStyle = fade(g, -34, 0, 34, 0, '#a06a52', '#7a4c3b', '#3a211b'); g.fill(); g.strokeStyle = '#24130f'; g.lineWidth = 1.8; g.stroke();
    for (let y = -62; y < 0; y += 13) line(g, [[-33, y], [33, y]], 'rgba(30,14,10,.45)', 1.2); g.beginPath(); g.moveTo(-19, 0); g.lineTo(-19, -24); g.arc(0, -24, 19, Math.PI, 0); g.lineTo(19, 0); g.closePath(); g.fillStyle = fade(g, 0, -42, 0, 0, '#ff6a2a', '#ffc25e', '#fff2b8'); g.fill(); g.strokeStyle = '#2a1612'; g.lineWidth = 3.4; g.stroke();
    for (const x of [-10, 0, 10]) line(g, [[x, -38], [x, 0]], '#3a211b', 2.4);
  }],
  slag: [34, 16, 14, (g, rnd) => { const p = Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU, r = 0.75 + rnd() * 0.35; return [Math.cos(a) * 26 * r, Math.sin(a) * 10 * r]; }); poly(g, p.map(([x, y]) => [x * 1.14, y * 1.2 + 1]), '#1c0d0a'); poly(g, p, fade(g, -20, -8, 20, 8, '#ff5a24', '#ffb04a', '#ff6a2a')); poly(g, p.map(([x, y]) => [x * 0.45 - 4, y * 0.4]), '#ffe08a'); }],

  // ---------- Orbitaler Kern ----------
  server: [28, 92, 11, (g, rnd) => { shadow(g, 0, 0, 25, 9); box(g, -19, -80, 38, 82, 4, fade(g, -19, 0, 19, 0, DECK[1], DECK[0], DECK[2]), '#111828', 1.4); box(g, -14, -75, 28, 70, 2, '#0c1322'); for (let y = -71; y < -8; y += 9) { box(g, -12, y, 24, 6, 1.4, '#1c2740'); for (let i = 0; i < 4; i++) oval(g, -8 + i * 5, y + 3, 1.3, 1.3, ['#5fe6ff', '#ffd27a', '#6df5b8', '#31405f'][Math.floor(rnd() * 4)]); } }],
  lamp: [16, 74, 8, (g) => { shadow(g, 0, 0, 12, 5); box(g, -6, -5, 12, 7, 2, DECK[1], '#8fb4e8', 1); line(g, [[0, -4], [0, -44]], '#44526f', 4); line(g, [[-1, -4], [-1, -44]], '#93a6cc', 1); box(g, -4.5, -66, 9, 24, 4, '#f2fdff', '#5fe6ff', 1.8); }],
  holo: [30, 70, 11, (g) => { shadow(g, 0, 0, 24, 9); oval(g, 0, -3, 17, 7, DECK[1], '#ffd27a', 1.8); oval(g, 0, -5, 11, 4, '#fff0c4'); poly(g, [[-10, -6], [10, -6], [20, -34], [-20, -34]], 'rgba(255,210,122,.14)'); oval(g, 0, -40, 15, 15, 'rgba(255,210,122,.22)', '#ffd27a', 1.4); oval(g, 0, -40, 6, 15, null, 'rgba(255,236,190,.7)', 1); line(g, [[-15, -40], [15, -40]], 'rgba(255,236,190,.7)', 1); oval(g, 21, -50, 2.6, 2.6, '#fff0c4'); }],
  cargo: [30, 48, 11, (g, rnd, v) => { shadow(g, 0, 0, 27, 9); box(g, -21, -32, 42, 34, 4, fade(g, -21, 0, 21, 0, ...DECK), '#111828', 1.4); poly(g, [[-21, -30], [-15, -41], [15, -41], [21, -30]], fade(g, 0, -41, 0, -30, '#aebfe2', '#62739a'), '#111828', 1.2); box(g, -21, -20, 42, 5, 0, v % 2 ? '#ffd27a' : '#5fe6ff'); for (const x of [-14, 14]) line(g, [[x, -31], [x, 1]], 'rgba(10,15,28,.5)', 2); }],
  duct: [30, 14, 14, (g, rnd, v) => { box(g, -24, -9, 48, 18, 4, 'rgba(12,18,34,.5)', 'rgba(143,180,232,.4)', 1.3); if (v % 2) for (let i = 0; i < 6; i++) line(g, [[-18 + i * 7, -5], [-18 + i * 7, 5]], 'rgba(5,8,18,.7)', 3); else { oval(g, -14, 0, 3, 3, 'rgba(95,230,255,.7)'); line(g, [[-8, 0], [17, 0]], 'rgba(95,230,255,.4)', 1.6); } }],
  arches: [330, 206, 40, (g, rnd) => {
    // Hintere Hälfte der geborstenen Kuppel
    const arch = (w, h) => (a) => [Math.cos(a) * w, -Math.sin(a) * h];
    const outer = arch(300, 190), glass = [];
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) glass.push([i, j]);
    const at = (i, j) => { const a = Math.PI * (i / 12), k = 1 - j * 0.19, [x, y] = outer(a); return [x * k, y * (1 - j * 0.03) * (0.55 + 0.45 * k)]; };
    for (const [i, j] of glass) { const gone = rnd(); if (gone < 0.36) continue; const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; poly(g, gone < 0.5 ? q.slice(0, 3) : q, `rgba(${gone > 0.8 ? '150,130,235' : '110,130,215'},${(0.1 + rnd() * 0.16).toFixed(2)})`); }
    for (let j = 0; j < 4; j++) line(g, Array.from({ length: 13 }, (_, i) => at(i, j)), j ? '#565080' : '#7d76ad', j ? 2.6 : 8);
    line(g, Array.from({ length: 13 }, (_, i) => { const [x, y] = at(i, 0); return [x, y - 3]; }), '#b7b0e2', 1.6);
    for (let i = 1; i < 12; i++) line(g, [at(i, 0), at(i, 1), at(i, 2), at(i, i % 3 ? 3 : 2)], '#5d5788', 3);
    for (const s of [-1, 1]) box(g, s * 300 - 16, -14, 32, 22, 4, fade(g, s * 300 - 16, 0, s * 300 + 16, 0, '#6b6594', '#8f88bb', '#39355a'));
  }],
};

/** Verwaltet die fertigen Bilder für eine Auflösung (Gerätepixel je Welteinheit) */
export class Sprites {
  constructor(scale) { this.k = scale; this.map = new Map(); }
  get(name, v = 0, state = false) {
    const key = `${name}${v}${state}`;
    let s = this.map.get(key);
    if (!s) {
      const [half, up, down, draw] = ART[name], k = this.k, [image, g] = surface(half * 2 * k, (up + down) * k);
      g.scale(k, k);
      g.translate(half, up);
      draw(g, seeded(77 + v * 13), v, state);
      s = { image, ax: Math.round(half * k), ay: Math.round(up * k), half, up, down };
      this.map.set(key, s);
    }
    return s;
  }
}
