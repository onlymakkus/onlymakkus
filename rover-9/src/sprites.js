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

export const INK = { ice: '#72e0ff', amber: '#ffb75e', red: '#ff5d4a', green: '#6df5b8', violet: '#b48cff', pink: '#ff8fc6', white: '#ffffff', teal: '#5df2d0' };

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
    poly(g, [[-72, 4], [-56, -28], [56, -28], [72, 4], [40, 18], [-40, 18]], fade(g, -72, 0, 72, 0, '#3c4160', '#565c80', '#1f2236')); line(g, [[-56, -28], [56, -28]], '#8f98c0', 1.4); poly(g, [[-40, 18], [-30, -14], [30, -14], [40, 18]], fade(g, 0, -14, 0, 18, '#2c3049', '#14162a'));
    const at = (y) => lerp(43, 24, (-y - 24) / 206);
    for (let i = 0; i < 6; i++) {
      const y0 = -24 - i * 34.4, y1 = y0 - 34.4, a = at(y0), b = at(y1), dark = i % 2;
      poly(g, [[-a, y0], [-b, y1], [b, y1], [a, y0]], dark ? fade(g, -a, 0, a, 0, '#2a2d44', '#4b5072', '#232538', '#12131f') : fade(g, -a, 0, a, 0, '#a9a39c', '#f6eedf', '#c2b7a9', '#625f6c'));
      line(g, [[-b, y1], [b, y1]], 'rgba(20,20,34,.45)', 1.4, 'butt');
    }
    for (const [x, y] of [[-6, -76], [6, -128], [-3, -182]]) { box(g, x - 6, y - 10, 12, 18, 6, '#262a3f'); box(g, x - 4, y - 8, 8, 14, 4, lit ? '#ffe3a8' : fade(g, 0, y - 8, 0, y + 6, '#7a5a3c', '#3c2f33')); }
    g.beginPath(); g.moveTo(-14, -14); g.lineTo(-14, -44); g.arc(0, -44, 14, Math.PI, 0); g.lineTo(14, -14); g.closePath(); g.fillStyle = '#1a1c2c'; g.fill(); g.strokeStyle = '#ffb75e'; g.lineWidth = 2; g.stroke(); oval(g, 8, -30, 1.8, 1.8, '#ffb75e');
    box(g, -35, -240, 70, 11, 3, fade(g, -35, 0, 35, 0, '#5a6084', '#8d95be', '#2c3049')); for (let x = -32; x <= 32; x += 8) line(g, [[x, -240], [x, -253]], '#6b729a', 1.4); line(g, [[-34, -253], [34, -253]], '#a5aed4', 2);
    box(g, -20, -287, 40, 47, 3, lit ? fade(g, 0, -287, 0, -240, '#fffbe8', '#ffd27a', '#ff9e4a') : fade(g, 0, -287, 0, -240, '#3e4a66', '#222a40')); for (const x of [-20, -7, 7, 20]) line(g, [[x, -287], [x, -240]], '#23263a', 2.4);
    oval(g, 0, -263, 7, 9, lit ? '#ffffff' : '#5b6788');
    poly(g, [[-30, -285], [-20, -304], [0, -318], [20, -304], [30, -285]], fade(g, -30, 0, 30, 0, '#ff9a5c', '#ffbb7d', '#8d432f'), '#4d2c28', 1.4); line(g, [[0, -318], [0, -331]], '#a5aed4', 2); oval(g, 0, -331, 2.6, 2.6, '#ffb75e');
  }],
  relay: [40, 124, 16, (g, rnd, v, lit) => {
    shadow(g, 0, 0, 38, 14);
    poly(g, [[-30, 2], [-24, -14], [24, -14], [30, 2], [14, 9], [-14, 9]], fade(g, -30, 0, 30, 0, '#4a5072', '#767ea6', '#262a40')); line(g, [[-24, -14], [24, -14]], '#a5aed4', 1.2);
    box(g, -9, -40, 18, 28, 3, fade(g, -9, 0, 9, 0, '#5a6084', '#a0a8cc', '#363b56')); box(g, -3, -34, 6, 16, 3, lit ? '#ffe3a8' : '#3a2530');
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 8, -38); g.bezierCurveTo(s * 34, -48, s * 34, -84, s * 15, -102); g.lineTo(s * 12, -94); g.bezierCurveTo(s * 23, -80, s * 22, -56, s * 5, -46); g.closePath(); g.fillStyle = fade(g, 0, -100, 0, -40, '#b9c0de', '#5a6084', '#363b56'); g.fill(); g.strokeStyle = '#1f2236'; g.lineWidth = 1.2; g.stroke(); oval(g, s * 14, -101, 4, 4, lit ? '#ffb75e' : '#ff5d4a', '#1f2236', 1.2); }
    if (!lit) { oval(g, 0, -70, 9, 9, '#2a2d42', '#5a6084', 1.6); line(g, [[-3, -76], [1, -70], [-2, -65]], '#6b729a', 1.2); }
  }],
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
