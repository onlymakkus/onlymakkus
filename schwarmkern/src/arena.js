// Der Boden: eine endlose Fabrikhalle aus vorgemalten Kacheln. Welche Kachel wo
// liegt, ergibt sich aus der Position, deshalb muss nichts gespeichert werden.
export const TILE = 256; // Kantenlänge in Spieleinheiten
const TAU = Math.PI * 2;
const LINE = '#3d7bff';
const EVERY_X = 5, EVERY_Y = 4; // Abstand der Energieleitungen in Kacheln

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mod = (a, n) => ((a % n) + n) % n;

const PLAIN = ['plates', 'plates2', 'hexes', 'grate', 'plates', 'plates3', 'hazard', 'plates2', 'vent', 'wreck', 'plates3', 'pipes'];
export function tileAt(x, y) {
  const v = mod(x, EVERY_X) === 0, h = mod(y, EVERY_Y) === 0;
  if (v && h) return 'cross';
  if (v) return 'lineV';
  if (h) return 'lineH';
  return PLAIN[Math.floor(hash(x, y) * PLAIN.length)];
}

function painter(px) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d', { alpha: false });
  g.scale(px / TILE, px / TILE);
  return { c, g };
}

/** Eine Metallplatte mit Lichtkante oben und Schattenkante unten */
function plate(g, x, y, w, h, tone, n) {
  g.fillStyle = '#04060b'; g.fillRect(x, y, w, h);
  const f = g.createLinearGradient(x, y, x + w * 0.35, y + h);
  f.addColorStop(0, `hsl(224 24% ${tone + 2.4}%)`); f.addColorStop(0.5, `hsl(226 25% ${tone}%)`); f.addColorStop(1, `hsl(230 28% ${tone - 1.8}%)`);
  g.fillStyle = f; g.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
  g.fillStyle = 'rgba(165,190,255,.11)'; g.fillRect(x + 1.5, y + 1.5, w - 3, 1);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x + 1.5, y + h - 3, w - 3, 1.5);
  for (const [a, b] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) {
    g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(x + a, y + b, 2, 0, TAU); g.fill();
    g.fillStyle = 'rgba(165,190,255,.16)'; g.beginPath(); g.arc(x + a - 0.4, y + b - 0.6, 1, 0, TAU); g.fill();
  }
  // Kratzer
  g.strokeStyle = 'rgba(170,190,240,.045)'; g.lineWidth = 0.8;
  for (let i = 0; i < 5; i++) {
    const sx = x + 10 + hash(n, i) * (w - 30), sy = y + 10 + hash(i, n + 7) * (h - 24);
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 8 + hash(n + i, 3) * 22, sy + (hash(n, i + 9) - 0.5) * 20); g.stroke();
  }
}
const LAYOUTS = {
  plates: [[0, 0, 128, 128], [128, 0, 128, 128], [0, 128, 128, 128], [128, 128, 128, 128]],
  plates2: [[0, 0, 256, 96], [0, 96, 88, 160], [88, 96, 168, 80], [88, 176, 168, 80]],
  plates3: [[0, 0, 80, 256], [80, 0, 176, 128], [80, 128, 88, 128], [168, 128, 88, 128]],
};
function base(g, layout, n) {
  LAYOUTS[layout].forEach((p, i) => plate(g, ...p, 8.2 + hash(n, i * 5 + 1) * 2.2, n * 11 + i));
}
function cable(g, x0, y0, x1, y1) {
  const vertical = x0 === x1, w = 20;
  const box = (k) => (vertical ? [x0 - k / 2, y0, k, y1 - y0] : [x0, y0 - k / 2, x1 - x0, k]);
  g.fillStyle = '#03050a'; g.fillRect(...box(w));
  g.fillStyle = 'rgba(165,190,255,.13)';
  for (const s of [-1, 1]) g.fillRect(...(vertical ? [x0 + s * w / 2 - 0.5, y0, 1, y1 - y0] : [x0, y0 + s * w / 2 - 0.5, x1 - x0, 1]));
  for (const [k, a] of [[15, 0.07], [9, 0.1], [4, 0.24]]) { g.globalAlpha = a; g.fillStyle = LINE; g.fillRect(...box(k)); }
  g.globalAlpha = 0.42; g.fillStyle = '#a9c6ff'; g.fillRect(...box(1.2)); g.globalAlpha = 1;
}
function block(g, x, y, w, h, z, tone) { // Quader mit Schatten
  g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w, y + h); g.lineTo(x + w + z * 0.8, y + h + z * 0.7); g.lineTo(x + z * 0.8, y + h + z * 0.7); g.fill();
  g.fillStyle = `hsl(226 22% ${tone - 5}%)`; g.fillRect(x, y + h - z, w, z);
  g.fillStyle = `hsl(224 22% ${tone + 4}%)`; g.fillRect(x, y - z, w, h);
  g.strokeStyle = 'rgba(165,190,255,.2)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y - z + 0.5, w - 1, h - 1);
}

const PAINT = {
  plates: (g) => base(g, 'plates', 1),
  plates2: (g) => base(g, 'plates2', 2),
  plates3: (g) => base(g, 'plates3', 3),
  lineH(g) { base(g, 'plates', 4); cable(g, 0, 128, 256, 128); },
  lineV(g) { base(g, 'plates', 5); cable(g, 128, 0, 128, 256); },
  cross(g) {
    base(g, 'plates', 6);
    cable(g, 0, 128, 256, 128); cable(g, 128, 0, 128, 256);
    g.fillStyle = '#05070d'; g.beginPath(); g.arc(128, 128, 34, 0, TAU); g.fill();
    for (const [r, w, a] of [[34, 1.5, 0.35], [26, 7, 0.13], [26, 2, 0.7]]) { g.globalAlpha = a; g.lineWidth = w; g.strokeStyle = LINE; g.beginPath(); g.arc(128, 128, r, 0, TAU); g.stroke(); }
    g.globalAlpha = 1;
    const f = g.createRadialGradient(128, 128, 0, 128, 128, 22);
    f.addColorStop(0, 'rgba(150,190,255,.65)'); f.addColorStop(1, 'rgba(61,123,255,0)');
    g.fillStyle = f; g.fillRect(100, 100, 56, 56);
  },
  hexes(g) {
    base(g, 'plates2', 7);
    g.lineWidth = 1;
    for (let r = 0; r < 7; r++) for (let q = 0; q < 6; q++) {
      const x = 34 + q * 36 + (r % 2) * 18, y = 34 + r * 31;
      if (x > 226 || y > 226) continue;
      g.beginPath();
      for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i + 0.5) / 6 * TAU) * 17, y + Math.sin((i + 0.5) / 6 * TAU) * 17);
      g.closePath();
      g.fillStyle = `rgba(61,123,255,${0.012 + hash(q, r) * 0.045})`; g.fill();
      g.strokeStyle = 'rgba(120,160,255,.1)'; g.stroke();
    }
  },
  grate(g) {
    base(g, 'plates', 8);
    g.fillStyle = '#020308'; g.fillRect(40, 40, 176, 176);
    const f = g.createRadialGradient(128, 140, 0, 128, 140, 110);
    f.addColorStop(0, 'rgba(61,123,255,.2)'); f.addColorStop(1, 'rgba(61,123,255,0)');
    g.fillStyle = f; g.fillRect(40, 40, 176, 176);
    for (let i = 0; i < 12; i++) {
      g.fillStyle = '#161b29'; g.fillRect(40, 44 + i * 15, 176, 7);
      g.fillStyle = 'rgba(165,190,255,.16)'; g.fillRect(40, 44 + i * 15, 176, 1);
    }
    g.strokeStyle = 'rgba(165,190,255,.2)'; g.lineWidth = 2; g.strokeRect(40, 40, 176, 176);
  },
  hazard(g) {
    base(g, 'plates3', 9);
    g.save(); g.beginPath(); g.rect(92, 98, 152, 20); g.clip();
    g.fillStyle = '#090b11'; g.fillRect(92, 98, 152, 20);
    g.fillStyle = 'rgba(255,150,50,.26)';
    for (let i = -1; i < 9; i++) { g.beginPath(); g.moveTo(92 + i * 22, 118); g.lineTo(103 + i * 22, 118); g.lineTo(115 + i * 22, 98); g.lineTo(104 + i * 22, 98); g.fill(); }
    g.restore();
  },
  vent(g) {
    base(g, 'plates', 10);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(130, 134, 40, 0, TAU); g.fill();
    g.fillStyle = '#1b2130'; g.beginPath(); g.arc(128, 128, 38, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(165,190,255,.28)'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#030409'; g.beginPath(); g.arc(128, 128, 28, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(128, 128, 28, 0, TAU); g.clip();
    const f = g.createRadialGradient(128, 132, 0, 128, 132, 28);
    f.addColorStop(0, 'rgba(255,110,40,.42)'); f.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = f; g.fillRect(100, 100, 56, 56);
    g.fillStyle = '#262d40'; for (let i = 0; i < 5; i++) g.fillRect(100, 104 + i * 11.5, 56, 4);
    g.restore();
  },
  wreck(g) {
    base(g, 'plates2', 11);
    block(g, 58, 88, 66, 44, 22, 13); block(g, 118, 132, 42, 34, 14, 11); block(g, 166, 74, 26, 26, 10, 14);
    g.fillStyle = 'rgba(255,106,43,.55)'; g.fillRect(66, 72, 20, 3); g.fillStyle = 'rgba(61,123,255,.6)'; g.fillRect(124, 124, 12, 2.5);
    for (let i = 0; i < 16; i++) {
      const x = 40 + hash(i, 1) * 170, y = 60 + hash(i, 2) * 140, r = 2 + hash(i, 3) * 5;
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x + 1, y + 2, r * 1.6, r);
      g.fillStyle = `hsl(225 18% ${14 + hash(i, 4) * 10}%)`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * 1.5, y - r * 0.4); g.lineTo(x + r * 1.7, y + r * 0.7); g.lineTo(x + r * 0.3, y + r); g.fill();
    }
  },
  pipes(g) {
    base(g, 'plates3', 12);
    for (const y of [150, 176]) {
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(26, y + 8, 204, 12);
      const f = g.createLinearGradient(0, y - 8, 0, y + 8);
      f.addColorStop(0, '#1c2231'); f.addColorStop(0.3, '#3b455e'); f.addColorStop(1, '#0d101a');
      g.fillStyle = f; g.fillRect(24, y - 8, 208, 16);
      for (const x of [24, 118, 220]) { g.fillStyle = '#2a3145'; g.fillRect(x, y - 11, 12, 22); g.fillStyle = 'rgba(165,190,255,.2)'; g.fillRect(x, y - 11, 12, 1.5); }
    }
    g.fillStyle = 'rgba(255,106,43,.6)'; g.beginPath(); g.arc(124, 150, 3, 0, TAU); g.fill();
  },
};

export class Arena {
  constructor(scale) {
    this.px = Math.round(TILE * scale);
    this.tiles = {};
    for (const name in PAINT) {
      const { c, g } = painter(this.px);
      PAINT[name](g);
      this.tiles[name] = c;
    }
    const n = Math.round(this.px * 0.6), glint = document.createElement('canvas');
    glint.width = n; glint.height = n;
    const g = glint.getContext('2d'), f = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    f.addColorStop(0, 'rgba(215,230,255,.95)'); f.addColorStop(0.1, 'rgba(110,160,255,.5)'); f.addColorStop(0.5, 'rgba(61,123,255,.12)'); f.addColorStop(1, 'rgba(61,123,255,0)');
    g.fillStyle = f; g.fillRect(0, 0, n, n);
    this.glint = glint;
  }

  /** ox, oy: linke obere Ecke der Kamera in ganzen Gerätepixeln */
  draw(g, ox, oy, w, h) {
    const { px } = this;
    for (let y = Math.floor(oy / px); y * px < oy + h; y++) for (let x = Math.floor(ox / px); x * px < ox + w; x++) {
      g.drawImage(this.tiles[tileAt(x, y)], x * px - ox, y * px - oy);
    }
  }

  /** Lichtimpulse, die durch die Leitungen laufen */
  pulses(g, ox, oy, w, h, t) {
    const { px, glint } = this, half = glint.width / 2, gap = px * 6.4;
    const run = (first, step, size, across, sx) => {
      for (let k = Math.ceil((first - px) / step / px) * step; k * px < first + size; k += step) {
        const lane = k * px + px / 2 - first, way = hash(k, sx) < 0.5 ? -1 : 1;
        const start = way * t * px * (0.9 + hash(k, sx + 1) * 0.8) + hash(k, sx + 2) * gap;
        const from = sx ? oy : ox;
        for (let p = mod(start - from, gap) - gap; p < across + half; p += gap) {
          if (p < -half) continue;
          g.drawImage(glint, Math.round((sx ? lane : p) - half), Math.round((sx ? p : lane) - half));
        }
      }
    };
    run(oy, EVERY_Y, h, w, 0);
    run(ox, EVERY_X, w, h, 1);
  }

  /** Dampfventile im Bild, in Spieleinheiten */
  eachVent(x0, y0, x1, y1, fn) {
    for (let y = Math.floor(y0 / TILE); y * TILE < y1; y++) for (let x = Math.floor(x0 / TILE); x * TILE < x1; x++) {
      if (tileAt(x, y) === 'vent') fn(x * TILE + 128, y * TILE + 128, hash(x, y + 99));
    }
  }
}
