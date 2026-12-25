// Zeichnet Glas-Blöcke, Spielfelder, Vorschau und Effekte auf eine Canvas über
// dem ganzen Fenster. Wo etwas hinkommt, bestimmt das HTML-Layout.
import { SHAPES, COLORS, TYPES, COLS, ROWS, TOP, UP, RIGHT, DOWN, LEFT, colorOf, maskOf } from './constants.js';
import { Particles } from './particles.js';

const mix = (hex, to, k) => {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};
const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

const SWEEP = 0.24; // s, bis die Lichtwelle eine Reihe durchquert hat
const FALL = 0.13;  // s, bis die Reihen darüber nachgerutscht sind

/**
 * Vorgemalte Blöcke. Je Größe (Gerätepixel) liegen alle auf einem Blatt:
 * Reihe = Farbe (erst Glas, dann Ghost), Spalte = Verbindungsmaske.
 */
class Sprites {
  sheets = new Map();
  todo = [];

  sheet(s) {
    let a = this.sheets.get(s);
    if (!a) {
      const pad = Math.ceil(s * 0.45), full = s + pad * 2, canvas = document.createElement('canvas');
      canvas.width = full * 16;
      canvas.height = full * 16;
      a = { canvas, ctx: canvas.getContext('2d'), pad, full, done: new Uint8Array(256) };
      this.sheets.set(s, a);
    }
    return a;
  }

  /** Legt fehlende Blöcke nach und nach an, damit im Spiel nichts mehr zu malen ist. */
  plan(sizes) {
    this.todo = [];
    for (const s of sizes) {
      for (let mask = 0; mask < 16; mask++) {
        for (let color = 1; color <= 8; color++) this.todo.push(['glass', color, mask, s]);
        for (let color = 1; color <= 7; color++) this.todo.push(['ghost', color, mask, s]);
      }
    }
  }
  warm(n) {
    while (n-- > 0 && this.todo.length) this.get(...this.todo.pop());
  }

  get(kind, color, mask, s) {
    const a = this.sheet(s), row = color - 1 + (kind === 'ghost' ? 8 : 0), i = row * 16 + mask;
    if (!a.done[i]) {
      a.done[i] = 1;
      a.ctx.drawImage(this.#paint(kind, COLORS[color], mask, s, color === 8), mask * a.full, row * a.full);
    }
    return a;
  }

  #paint(kind, color, mask, s, dull) {
    const pad = Math.ceil(s * 0.45), full = s + pad * 2;
    const c = document.createElement('canvas');
    c.width = c.height = full;
    const g = c.getContext('2d');

    // Verbundene Seiten laufen über den Rand hinaus und werden dort gekappt,
    // so geht die Leuchtkante nahtlos in das Nachbarfeld über.
    const l = mask & LEFT, r = mask & RIGHT, u = mask & UP, d = mask & DOWN;
    const cx = l ? pad : 0, cy = u ? pad : 0;
    g.beginPath();
    g.rect(cx, cy, (r ? pad + s : full) - cx, (d ? pad + s : full) - cy);
    g.clip();

    const line = Math.max(1, s * (kind === 'ghost' ? 0.045 : 0.06)), o = line / 2 + Math.max(0.5, s * 0.02);
    const x0 = l ? -pad : pad + o, y0 = u ? -pad : pad + o, x1 = r ? full + pad : pad + s - o, y1 = d ? full + pad : pad + s - o;
    const R = s * 0.15;
    const shape = new Path2D();
    shape.roundRect(x0, y0, x1 - x0, y1 - y0, [u || l ? 0 : R, u || r ? 0 : R, d || r ? 0 : R, d || l ? 0 : R]);

    if (kind === 'ghost') {
      g.fillStyle = alpha(color, 0.045);
      g.fill(shape);
      g.shadowColor = color;
      g.shadowBlur = s * 0.22;
      g.strokeStyle = alpha(mix(color, '#ffffff', 0.25), 0.8);
      g.lineWidth = line;
      g.stroke(shape);
      return c;
    }

    // Schein nach außen
    g.save();
    g.shadowColor = alpha(color, dull ? 0.25 : 0.8);
    g.shadowBlur = s * 0.38;
    g.strokeStyle = color;
    g.lineWidth = line;
    g.stroke(shape);
    g.restore();

    // Dunkel getöntes Glas
    g.save();
    g.clip(shape);
    const body = g.createLinearGradient(0, pad, 0, pad + s);
    body.addColorStop(0, alpha(mix(color, '#0b0e18', dull ? 0.74 : 0.62), 0.86));
    body.addColorStop(1, alpha(mix(color, '#05070d', dull ? 0.84 : 0.78), 0.86));
    g.fillStyle = body;
    g.fillRect(0, 0, full, full);
    // Glühen von der Kante nach innen
    g.shadowColor = alpha(color, dull ? 0.2 : 0.75);
    g.shadowBlur = s * 0.42;
    g.strokeStyle = alpha(color, 0.5);
    g.lineWidth = line * 1.6;
    g.stroke(shape);
    g.shadowBlur = 0;
    // Spiegelung: schräger Lichtstreifen oben links, schwaches Echo unten rechts
    const sheen = g.createLinearGradient(pad, pad, pad + s, pad + s);
    sheen.addColorStop(0, 'rgba(255,255,255,.26)');
    sheen.addColorStop(0.34, 'rgba(255,255,255,.07)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.8, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(255,255,255,.09)');
    g.fillStyle = sheen;
    g.fillRect(pad, pad, s, s);
    // Feine Fuge zum verbundenen Nachbarfeld
    g.fillStyle = alpha(mix(color, '#ffffff', 0.3), 0.2);
    if (r) g.fillRect(pad + s - 1, pad, 1, s);
    if (d) g.fillRect(pad, pad + s - 1, s, 1);
    g.restore();

    // Scharfe Leuchtkante mit hellem Kern
    g.strokeStyle = dull ? alpha(color, 0.75) : color;
    g.lineWidth = line;
    g.stroke(shape);
    g.strokeStyle = alpha(mix(color, '#ffffff', 0.75), dull ? 0.3 : 0.85);
    g.lineWidth = line * 0.4;
    g.stroke(shape);
    return c;
  }
}

/** Ein Spielfeld auf dem Bildschirm, eigenes oder gegnerisches. */
export class BoardView {
  constructor() { this.reset(); }

  reset() {
    this.cells = new Uint8Array(COLS * ROWS);
    this.piece = null;
    this.ghostY = null;
    this.pending = 0;
    this.meter = 0;     // angezeigter Stand, läuft weich nach
    this.meterHit = 0;
    this.sweep = null;  // laufende Räum-Animation
    this.rise = 0;      // Müll schiebt sich von unten herein
    this.flash = [];    // gerade gesetzte Felder
    this.fade = -1;     // Feld erlischt nach dem Ende (Sekunden)
    this.layer ??= document.createElement('canvas'); // ruhende Steine, fertig gemalt
    this.drawn = null;
  }

  place(rect, cell) {
    this.drawn = null;
    Object.assign(this, { x: rect.left, y: rect.top, w: rect.width, h: rect.height, cell });
  }
  cx(col) { return this.x + col * this.cell; }
  cy(row) { return this.y + (row - TOP) * this.cell; }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = new Sprites();
    this.fx = new Particles();
    this.calm = false;
    this.maxPixels = 9e6;
    this.shake = 0;
    this.slots = []; // Vorschau und Hold: { rect, type, cell, dim }
    this.drift = Array.from({ length: 11 }, (_, i) => ({
      type: TYPES[i % 7], x: Math.random(), y: i / 11 + Math.random() * 0.05, v: 0.012 + Math.random() * 0.02,
      a: Math.random() * 6.3, va: (Math.random() - 0.5) * 0.22, z: 0.45 + Math.random() * 0.75,
    }));
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    // Volle Schärfe, nur bei riesigen Fenstern begrenzt
    this.dpr = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(this.maxPixels / (w * h))));
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.w = w;
    this.h = h;
    this.fx.dpr = this.dpr;
    this.sprites.sheets.clear();
    this.sprites.todo = [];
  }

  /** Blockgrößen, die gleich gebraucht werden */
  prepare(cells) {
    this.sprites.plan([...new Set(cells.map((c) => this.#size(c)))]);
  }

  /** Auf langsamen Rechnern: erst weniger Partikel, dann weniger Pixel. */
  relax(step) {
    this.fx.density = step > 0 ? 0.5 : 1;
    if (step > 1) {
      this.maxPixels = Math.min(this.maxPixels, 2.1e6);
      this.resize();
    }
  }

  // ---------- Effekte ----------
  /** Ein Stein wurde gesetzt. e: { placed, from, dropped, rows, before } */
  lock(view, e, own) {
    const { fx } = this, { cell } = view;
    const color = COLORS[colorOf(e.placed[0][2])];
    if (e.dropped > 0) {
      const tops = new Map(), bottoms = new Map();
      for (const [x, y] of e.placed) {
        tops.set(x, Math.min(tops.get(x) ?? 99, y));
        bottoms.set(x, Math.max(bottoms.get(x) ?? 0, y));
      }
      for (const [x, y] of tops) fx.trail(view.cx(x), Math.max(view.y - cell, view.cy(y - e.dropped)), view.cy(y + 1), cell, color);
      for (const [x, y] of bottoms) fx.sparks(view.cx(x), view.cy(y + 1), cell, color, own ? 7 : 3);
      if (own) this.shake = Math.min(1, this.shake + 0.25 + e.dropped * 0.02);
    }
    if (e.rows.length) {
      view.sweep = { rows: e.rows, before: e.before, t: 0, col: -1 };
      const mid = view.cy((e.rows[0] + e.rows.at(-1) + 1) / 2);
      if (e.big) {
        fx.ring(view.x + view.w / 2, mid, view.w * 1.15, color);
        if (own) this.shake = 1;
      }
    } else {
      view.sweep = null; // wer schnell weiterspielt, wartet nicht auf die Animation
      view.flash = e.placed.map(([x, y]) => ({ x, y, t: 0 }));
    }
  }

  garbage(view, n, own) {
    view.rise = n;
    view.flash = [];
    if (own) this.shake = Math.min(1, this.shake + 0.2 + n * 0.12);
  }

  // ---------- Zeichnen ----------
  #size(cell) { return Math.max(4, Math.round(cell * this.dpr)); }

  #block(kind, color, mask, x, y, cell, ctx = this.ctx) {
    const s = this.#size(cell), a = this.sprites.get(kind, color, mask, s), k = cell / s;
    const sx = mask * a.full, sy = (color - 1 + (kind === 'ghost' ? 8 : 0)) * a.full;
    ctx.drawImage(a.canvas, sx, sy, a.full, a.full, x - a.pad * k, y - a.pad * k, a.full * k, a.full * k);
  }

  #piece(type, r, x, y, cell, kind = 'glass') {
    for (const [cx, cy, v] of SHAPES[type][r]) this.#block(kind, colorOf(v), maskOf(v), x + cx * cell, y + cy * cell, cell);
  }

  draw(dt, views, screen) {
    const { ctx, dpr, fx } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    this.shake = this.calm ? 0 : this.shake * Math.exp(-dt * 11);
    fx.update(dt);
    this.sprites.warm(12);
    if (screen !== 'play') return this.#menu(dt);
    for (const v of views) this.#board(v, dt);
    for (const s of this.slots) this.#slot(s);
    fx.draw(ctx);
  }

  /** Versatz für den Screen Shake, gilt für Canvas und HUD zugleich. */
  get offset() {
    const a = this.shake * this.shake * 7;
    // Ganze Gerätepixel: Bei Bruchteilen müsste der Browser jede Ebene neu abtasten.
    const px = devicePixelRatio || 1, snap = (v) => Math.round(v * px) / px;
    return a < 0.1 ? [0, 0] : [snap((Math.random() - 0.5) * a), snap(a * 0.8 * Math.random())];
  }

  #menu(dt) {
    const { ctx, w, h } = this, base = Math.min(w, h) * 0.075;
    for (const p of this.drift) {
      if (!this.calm) {
        p.y += p.v * dt * p.z;
        p.a += p.va * dt;
        if (p.y > 1.25) { p.y = -0.25; p.x = Math.random(); }
      }
      const cell = Math.round(base * p.z);
      ctx.save();
      ctx.globalAlpha = 0.2 + p.z * 0.6;
      ctx.translate((w > 800 ? 0.4 + p.x * 0.62 : p.x) * w, p.y * h);
      ctx.rotate(p.a);
      this.#piece(p.type, 0, -cell * 1.5, -cell, cell);
      ctx.restore();
    }
  }

  #board(v, dt) {
    const { ctx } = this, { cell, cells } = v;
    if (!cell) return;

    // Raster
    ctx.fillStyle = 'rgba(180,205,255,.045)';
    for (let x = 1; x < COLS; x++) ctx.fillRect(v.cx(x) - 0.5, v.y, 1, v.h);
    for (let y = 1; y < ROWS - TOP; y++) ctx.fillRect(v.x, v.y + y * cell - 0.5, v.w, 1);

    v.rise *= Math.exp(-dt * 16);
    if (v.rise < 0.01) v.rise = 0;
    if (v.fade >= 0) v.fade += dt;

    const sw = v.sweep;
    if (sw) {
      sw.t += dt;
      if (sw.t >= SWEEP + FALL) v.sweep = null;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x - cell, v.y - cell * 2, v.w + cell * 2, v.h + cell * 2);
    ctx.clip();

    // Ghost liegt unter allem anderen
    const p = v.piece;
    if (p && v.ghostY !== null && v.ghostY > p.y) this.#piece(p.type, p.r, v.cx(p.x), v.cy(v.ghostY), cell, 'ghost');

    if (sw && sw.t < SWEEP + FALL) this.#sweeping(v, sw);
    else if (!v.rise && v.fade < 0) this.#resting(v);
    else {
      for (let y = TOP - 2; y < ROWS; y++) this.#row(v, cells, y, v.cy(y) + v.rise * cell);
    }

    for (const f of v.flash) {
      f.t += dt / 0.2;
      if (f.t >= 1) continue;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - f.t) ** 2 * 0.55;
      ctx.fillStyle = '#dfeaff';
      ctx.fillRect(v.cx(f.x) + 1, v.cy(f.y) + 1, cell - 2, cell - 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;

    if (p && v.fade < 0) {
      // kurzes Nachgleiten, damit Bewegung weich wirkt, ohne träge zu werden
      const k = 1 - Math.exp(-dt * 55);
      if (p.sx === undefined) { p.sx = p.x; p.sy = p.y; }
      p.sx += (p.x - p.sx) * k;
      p.sy += (p.y - p.sy) * k;
      this.#piece(p.type, p.r, v.cx(p.sx), v.cy(p.sy), cell);
    }
    ctx.restore();
    this.#meter(v, dt);
  }

  // Solange sich nichts bewegt, reicht ein Bild statt bis zu 200 Einzelblöcken.
  #resting(v) {
    const { dpr } = this, { cell, cells, layer } = v, w = v.w + cell * 2, h = v.h + cell * 4;
    if (!v.drawn || cells.some((c, i) => c !== v.drawn[i])) {
      v.drawn = cells.slice();
      const pw = Math.ceil(w * dpr), ph = Math.ceil(h * dpr);
      if (layer.width !== pw || layer.height !== ph) { layer.width = pw; layer.height = ph; }
      const g = layer.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, pw, ph);
      // Ursprung so, dass Ebene und Bildschirm im selben Pixelraster liegen
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.translate(cell - v.x, cell * 3 - v.y);
      for (let y = TOP - 2; y < ROWS; y++) this.#row(v, cells, y, v.cy(y), g);
    }
    this.ctx.drawImage(layer, v.x - cell, v.y - cell * 3, layer.width / dpr, layer.height / dpr);
  }

  #row(v, cells, y, py, ctx = this.ctx) {
    let a = y < TOP ? 0.5 : 1;
    // Nach dem Ende erlöschen die Reihen von unten nach oben
    if (v.fade >= 0) a *= Math.max(0.16, 1 - Math.max(0, v.fade * 26 - (ROWS - 1 - y)) * 0.2);
    ctx.globalAlpha = a;
    for (let x = 0; x < COLS; x++) {
      const c = cells[y * COLS + x];
      if (c) this.#block('glass', colorOf(c), maskOf(c), v.cx(x), py, v.cell, ctx);
    }
    ctx.globalAlpha = 1;
  }

  // Lichtwelle läuft über die vollen Reihen, dahinter zerspringen die Felder,
  // dann rutscht der Rest nach.
  #sweeping(v, sw) {
    const { ctx } = this, { cell } = v, { rows, before } = sw;
    const front = (sw.t / SWEEP) * (COLS + 1);
    const drop = Math.min(1, Math.max(0, (sw.t - SWEEP) / FALL)) ** 2;
    for (let y = TOP - 2; y < ROWS; y++) {
      if (rows.includes(y)) {
        for (let x = 0; x < COLS; x++) {
          const c = before[y * COLS + x];
          if (x > front && c) this.#block('glass', colorOf(c), maskOf(c), v.cx(x), v.cy(y), cell);
          else if (x > sw.col && x <= front && c) this.fx.shatter(v.cx(x), v.cy(y), cell, COLORS[colorOf(c)], cell * 6);
        }
      } else {
        const below = rows.filter((r) => r > y).length;
        this.#row(v, before, y, v.cy(y + below * drop));
      }
    }
    sw.col = Math.floor(front);

    if (sw.t < SWEEP + 0.08) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.rect(v.x, v.y, v.w, v.h);
      ctx.clip();
      const x = v.x + front * cell;
      const g = ctx.createLinearGradient(x - cell * 4.5, 0, x + cell * 0.5, 0);
      g.addColorStop(0, 'rgba(150,190,255,0)');
      g.addColorStop(0.75, 'rgba(190,215,255,.4)');
      g.addColorStop(0.93, 'rgba(255,255,255,.95)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      for (const y of rows) ctx.fillRect(x - cell * 4.5, v.cy(y), cell * 5, cell);
      ctx.restore();
    }
  }

  // Rote Anzeige am linken Rand: ein Feld Höhe je anrückender Müll-Reihe
  #meter(v, dt) {
    v.meter += (v.pending - v.meter) * (1 - Math.exp(-dt * 14));
    v.meterHit *= Math.exp(-dt * 5);
    if (v.meter < 0.02) return;
    const { ctx } = this, w = Math.max(3, v.cell * 0.2), x = v.x + 1;
    const n = Math.min(ROWS - TOP, v.meter);
    ctx.save();
    // Schein aus zwei breiten, blassen Streifen
    const full = n * v.cell, top = v.y + v.h - full;
    ctx.fillStyle = '#ff3344';
    for (const [grow, a] of [[w * 0.9 + v.meterHit * 6, 0.16], [w * 0.4 + v.meterHit * 3, 0.22]]) {
      ctx.globalAlpha = a;
      ctx.fillRect(x - grow, top - grow, w + grow * 2, full + grow * 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = v.meterHit > 0.4 ? '#ffb3b8' : '#ff4454';
    for (let i = 0; i < n; i++) {
      const part = Math.min(1, n - i), h = (v.cell - 2) * part;
      ctx.fillRect(x, v.y + v.h - i * v.cell - 1 - h, w, h);
    }
    ctx.restore();
  }

  #slot({ rect, type, cell, dim }) {
    if (!type) return;
    const cells = SHAPES[type][0];
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
    const w = Math.max(...xs) + 1 + Math.min(...xs), h = Math.max(...ys) + 1 + Math.min(...ys);
    this.ctx.globalAlpha = dim ? 0.35 : 1;
    this.#piece(type, 0, rect.left + rect.width / 2 - (w * cell) / 2, rect.top + rect.height / 2 - (h * cell) / 2, cell);
    this.ctx.globalAlpha = 1;
  }
}
