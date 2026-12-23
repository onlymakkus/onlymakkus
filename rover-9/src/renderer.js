// Eine einzige undurchsichtige Zeichenfläche. Boden und Gegenstände sind vorberechnete Bilder,
// das Licht entsteht klein und wird einmal je Bild über die Szene multipliziert.
import { W, H, TAU, ZONES, LANES, OUTLINE, PROPS, POI, RELAYS, ORBS, MOSS, BARRIER, seeded, depth, zoneAt, clamp, lerp } from './world.js';
import { Sprites, surface, glow, rgb, rgba, mix, oval, poly, line, box, fade, INK } from './sprites.js';
import * as fig from './figures.js';
import { Particles } from './particles.js';

const CHUNK = 400; // Welteinheiten je Bodenkachel
const WALL = 46; // Höhe der Felswand
const COARSE = 4; // Welteinheiten je Lichtpixel
const CONE = 300;

// ---------- Boden ----------
const path = (() => {
  const p = new Path2D();
  for (const loop of OUTLINE) { loop.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); }
  return p;
})();
const scenery = (() => {
  const r = seeded(31), shards = [], S = 78, craters = [], cracks = [];
  const at = (i, j) => { const q = seeded(i * 7919 + j * 104729 + 5); return [(i + (q() - 0.5) * 0.8) * S, (j + (q() - 0.5) * 0.8) * S]; };
  for (let j = -1; j < H / S + 1; j++) for (let i = -1; i < W / S + 1; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    for (const tri of r() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
      const x = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      if (depth(x, y) < -70) continue;
      shards.push({ tri, x, y, shade: r() ** 2.2, tint: ZONES[zoneAt(x, y)].accent, spark: r() < 0.1 });
    }
  }
  for (let n = 0; n < 900 && craters.length < 95; n++) {
    const x = r() * W, y = r() * H, s = 9 + r() ** 2 * 34;
    if (depth(x, y) < -s - 14 && Math.hypot((x - 1600) / 250, (y - 1610) / 160) > 1 && Math.hypot((x - 1600) / 300, (y - 430) / 220) > 1 && craters.every((c) => Math.hypot(c.x - x, c.y - y) > c.s + s + 12)) craters.push({ x, y, s });
  }
  for (let n = 0; n < 900 && cracks.length < 70; n++) {
    let x = r() * W, y = r() * H, a = r() * TAU;
    if (depth(x, y) > -40) continue;
    const pts = [[x, y]];
    for (let i = 0; i < 5; i++) { a += (r() - 0.5) * 1.5; x += Math.cos(a) * 17; y += Math.sin(a) * 11; pts.push([x, y]); }
    cracks.push({ pts, x: pts[2][0], y: pts[2][1], color: ZONES[zoneAt(x, y)].accent, a: 0.1 + r() * 0.3 });
  }
  return { shards, craters, cracks };
})();
/** Farbstimmung der Bereiche als winziges Bild, das weich hochgezogen wird */
const tints = (() => {
  const S = 20, [c, g] = surface(W / S, H / S, true), data = g.createImageData(c.width, c.height);
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const x = (i + 0.5) * S, y = (j + 0.5) * S, sum = [0, 0, 0];
    let total = 0;
    for (const id in ZONES) { const z = ZONES[id], w = 1 / (0.05 + ((x - z.x) / z.rx) ** 4 + ((y - z.y) / z.ry) ** 4) ** 2, q = rgb(z.tint); total += w; for (let n = 0; n < 3; n++) sum[n] += q[n] * w; }
    let k = 1 + 0.1 * Math.sin(x * 0.011 + 2 * Math.sin(y * 0.009)) + 0.07 * Math.sin(y * 0.023 - x * 0.017);
    for (const [x1, y1, x2, y2, r] of LANES) { const dx = x2 - x1, dy = y2 - y1, t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy), 0, 1); k += 0.13 * clamp(1.2 - Math.hypot(x - x1 - dx * t, y - y1 - dy * t) / r, 0, 1); }
    for (let n = 0; n < 3; n++) data.data[(j * c.width + i) * 4 + n] = (sum[n] / total) * k;
    data.data[(j * c.width + i) * 4 + 3] = 255;
  }
  g.putImageData(data, 0, 0);
  return { image: c, S };
})();
const grain = (() => {
  const [c, g] = surface(256, 256), d = g.createImageData(256, 256), r = seeded(8);
  for (let i = 0; i < d.data.length; i += 4) { const v = r(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0; d.data[i + 3] = Math.abs(v - 0.5) ** 2 * 110; }
  g.putImageData(d, 0, 0);
  return c;
})();

function decals(g, see) {
  if (see(1600, 1610, 260)) {
    // Landeplattform
    const ring = (n, rx, ry, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * TAU; return [1600 + Math.cos(a) * rx, 1610 + Math.sin(a) * ry]; });
    const q = Math.PI / 8;
    poly(g, ring(8, 214, 136, q).map(([x, y]) => [x, y + 9]), '#1a1c2c'); poly(g, ring(8, 214, 136, q), fade(g, 1400, 1480, 1800, 1740, '#7f86a4', '#5c6280'), '#aab2d0', 1.6);
    poly(g, ring(8, 196, 123, q), fade(g, 1400, 1480, 1800, 1740, '#646b8a', '#4b516e'), '#3a3f58', 1.4);
    for (const [x, y] of ring(8, 214, 136, q)) line(g, [[1600 + (x - 1600) * 0.62, 1610 + (y - 1610) * 0.62], [1600 + (x - 1600) * 0.91, 1610 + (y - 1610) * 0.91]], 'rgba(30,33,50,.55)', 1.6);
    g.setLineDash([22, 13]); oval(g, 1600, 1610, 128, 80, null, '#ffb75e', 4.5); g.setLineDash([]); oval(g, 1600, 1610, 100, 62, 'rgba(30,33,52,.35)', 'rgba(170,180,214,.5)', 1.4);
    g.save(); g.translate(1600, 1612); g.scale(1, 0.62); g.font = '800 92px "Big Shoulders Display",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(242,236,222,.8)'; g.fillText('OM', 0, 4); g.restore();
    for (const [x, y] of ring(8, 204, 129, 0)) oval(g, x, y, 4, 2.8, '#ffd69a', '#2b2f45', 1.6);
  }
  if (see(1600, 430, 320)) {
    // Kuppelboden aus alten Platten
    g.save(); g.translate(1600, 430); g.scale(1, 0.72);
    oval(g, 0, 8, 292, 292, '#1d1a33'); oval(g, 0, 0, 290, 290, '#5a5480', '#9189bd', 2.4);
    for (let ringNo = 0; ringNo < 4; ringNo++) {
      const r0 = 60 + ringNo * 56, n = 8 + ringNo * 4, q = seeded(40 + ringNo);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU + ringNo * 0.2, a1 = a0 + TAU / n;
        if (q() < 0.07) continue;
        g.beginPath(); g.arc(0, 0, r0 + 53, a0 + 0.012, a1 - 0.012); g.arc(0, 0, r0, a1 - 0.012, a0 + 0.012, true); g.closePath();
        g.fillStyle = mix('#544e78', '#7a73a4', q()); g.fill(); g.strokeStyle = 'rgba(24,20,44,.8)'; g.lineWidth = 1.6; g.stroke();
      }
    }
    oval(g, 0, 0, 56, 56, '#4a4470', '#b48cff', 2.4); oval(g, 0, 0, 42, 42, null, 'rgba(180,140,255,.5)', 1.4); g.restore();
  }
  if (see(BARRIER.x, BARRIER.y, 120)) { box(g, BARRIER.x - 92, BARRIER.y - 7, 184, 14, 4, '#3a3f58', '#7d86a6', 1.2); for (let x = -84; x < 84; x += 14) line(g, [[BARRIER.x + x, BARRIER.y + 5], [BARRIER.x + x + 6, BARRIER.y - 5]], '#ffb75e', 3, 'butt'); }
}

function paintChunk(g, cx, cy) {
  const x0 = cx * CHUNK, y0 = cy * CHUNK, see = (x, y, r) => x > x0 - r && x < x0 + CHUNK + r && y > y0 - r && y < y0 + CHUNK + r;
  // Obsidian: kantige Splitter, manche mit Glanz
  g.fillStyle = '#12131f';
  g.fillRect(x0 - 2, y0 - 2, CHUNK + 4, CHUNK + 4);
  for (const s of scenery.shards) {
    if (!see(s.x, s.y, 90)) continue;
    const c = mix(mix('#10111c', '#3d4262', s.shade), s.tint, s.spark ? 0.22 : 0.05), [a, b, d] = s.tri;
    poly(g, s.tri, fade(g, a[0], a[1], d[0], d[1], c, mix('#0d0e18', '#2a2d45', s.shade)), '#0a0b13', 0.8);
    if (s.shade > 0.4) line(g, [a, b], `rgba(200,212,255,${(s.shade * 0.34).toFixed(2)})`, 1);
  }
  // Felswand: nur dort zu sehen, wo der Boden unterhalb liegt
  for (const loop of OUTLINE) loop.forEach(([x1, y1], i) => {
    const [x2, y2] = loop[(i + 1) % loop.length], dx = x2 - x1, dy = y2 - y1;
    if (!see(x1, y1, 90) || dx >= 0) return;
    const light = clamp(0.5 + (0.5 * dy) / Math.hypot(dx, dy), 0, 1), e = 0.6;
    poly(g, [[x1 + e, y1 + 2], [x2 - e, y2 + 2], [x2 - e, y2 - WALL], [x1 + e, y1 - WALL]], fade(g, 0, Math.min(y1, y2) - WALL, 0, Math.max(y1, y2), mix('#3b4060', '#8088b4', light), mix('#23263c', '#41476a', light), '#141624'));
    const m = 0.3 + ((i * 37) % 40) / 100;
    poly(g, [[x1 + dx * m, y1 + dy * m - WALL], [x2, y2 - WALL], [x2, y2 - WALL * 0.45], [x1 + dx * m, y1 + dy * m - WALL * 0.1]], 'rgba(170,185,240,.09)');
    line(g, [[x1, y1 - WALL], [x2, y2 - WALL]], `rgba(205,216,255,${0.3 + light * 0.5})`, 1.8);
  });
  g.save();
  g.clip(path);
  g.imageSmoothingEnabled = true;
  g.drawImage(tints.image, 0, 0, W, H);
  g.fillStyle = g.createPattern(grain, 'repeat');
  g.fillRect(x0 - 2, y0 - 2, CHUNK + 4, CHUNK + 4);
  for (const c of scenery.craters) {
    if (!see(c.x, c.y, c.s * 1.4)) continue;
    oval(g, c.x, c.y, c.s, c.s * 0.62, fade(g, 0, c.y - c.s * 0.6, 0, c.y + c.s * 0.6, 'rgba(12,13,28,.5)', 'rgba(20,22,40,.14)'));
    g.beginPath(); g.ellipse(c.x, c.y, c.s, c.s * 0.62, 0, 0.15, Math.PI - 0.15); g.strokeStyle = 'rgba(235,238,255,.32)'; g.lineWidth = 1.8; g.stroke();
    g.beginPath(); g.ellipse(c.x, c.y - 2, c.s * 1.05, c.s * 0.66, 0, Math.PI + 0.2, TAU - 0.2); g.strokeStyle = 'rgba(235,238,255,.13)'; g.lineWidth = 3; g.stroke();
  }
  for (const c of scenery.cracks) {
    if (!see(c.x, c.y, 80)) continue;
    line(g, c.pts.map(([x, y]) => [x, y + 1]), 'rgba(8,9,20,.55)', 2.8); line(g, c.pts, rgba(c.color, c.a), 1.1);
  }
  decals(g, see);
  // Schatten der Wand auf dem Boden und dunkler Saum
  g.strokeStyle = 'rgba(8,9,20,.045)';
  g.lineJoin = 'round';
  for (let w = 4; w <= 58; w += 4.5) { g.lineWidth = w; g.stroke(path); }
  g.restore();
  g.strokeStyle = 'rgba(190,204,255,.2)';
  g.lineWidth = 1.2;
  g.stroke(path);
}

/** Scheinwerferkegel nach rechts, einmal berechnet */
const beam = (() => {
  const S = 192, [c, g] = surface(S, S), d = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = (y - S / 2) / (S / 2), a = Math.abs(Math.atan2(v, u * 1.55)), edge = clamp((0.52 - a) / 0.3, 0, 1), far = clamp(1 - Math.hypot(u, v * 0.6), 0, 1), n = (y * S + x) * 4;
    d.data[n] = 255; d.data[n + 1] = 232; d.data[n + 2] = 190;
    d.data[n + 3] = 255 * edge * edge * (3 - 2 * edge) * far ** 1.25 * clamp(u * 14, 0, 1);
  }
  g.putImageData(d, 0, 0);
  return c;
})();
const shroud = (() => { const [c, g] = surface(128, 128), f = g.createRadialGradient(64, 64, 26, 64, 64, 90); f.addColorStop(0, 'rgba(0,0,8,0)'); f.addColorStop(1, 'rgba(0,0,8,.62)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); return c; })();

const TALL = new Set(['tower', 'ship', 'dish', 'bench', 'antenna', 'crystal', 'mushroom']);

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.fx = new Particles();
    this.budget = 4e6;
    this.cam = { x: POI.spawn.x, y: POI.spawn.y - 40 };
    this.shake = 0;
    this.dawn = 0;
    this.ambient = [...ZONES.pad.ambient];
    this.touch = false;
    this.calm = false;
    [this.dark, this.l] = surface(8, 8, true);
    this.resize();
  }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(this.budget / (w * h)));
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.css = Math.max(0.92, Math.sqrt((w * h) / 640000)); // CSS-Pixel je Welteinheit
    this.k = this.css * dpr;
    this.vw = w / this.css;
    this.vh = h / this.css;
    this.dark.width = Math.ceil(this.vw / COARSE) + 1;
    this.dark.height = Math.ceil(this.vh / COARSE) + 1;
    this.sprites = new Sprites(this.k);
    this.chunks = new Map();
    // Mindestens das Sichtbare plus Rand, sonst am Rechner bis 160 MB und am Handy bis 64 MB Bildspeicher
    const memory = matchMedia('(pointer: coarse)').matches ? 1.6e7 : 4e7;
    this.keep = Math.max((Math.ceil(this.vw / CHUNK) + 2) * (Math.ceil(this.vh / CHUNK) + 2), Math.floor(memory / (CHUNK * this.k) ** 2));
  }
  /** Rechner kommt nicht mit: weniger Pixel */
  relax() { if (this.budget < 1.1e6) return false; this.budget = Math.min(this.budget, this.canvas.width * this.canvas.height) * 0.62; this.resize(); return true; }

  toWorld(px, py) { return { x: this.cam.x + (px / innerWidth - 0.5) * this.vw, y: this.cam.y + (py / innerHeight - 0.5) * this.vh }; }
  jump(p) { this.cam.x = p.x; this.cam.y = p.y - 30; this.clampCam(); }
  clampCam() {
    const { vw, vh, cam } = this;
    cam.x = vw > W ? W / 2 : clamp(cam.x, vw / 2, W - vw / 2);
    cam.y = vh > H ? H / 2 : clamp(cam.y, vh / 2, H - vh / 2);
  }

  chunk(i, j) {
    const key = j * 100 + i;
    let c = this.chunks.get(key);
    if (c) { this.chunks.delete(key); this.chunks.set(key, c); return c; }
    const k = this.k, px = Math.round(i * CHUNK * k), py = Math.round(j * CHUNK * k);
    const [image, g] = surface(Math.round((i + 1) * CHUNK * k) - px, Math.round((j + 1) * CHUNK * k) - py, true);
    g.setTransform(k, 0, 0, k, -px, -py);
    paintChunk(g, i, j);
    c = { image, px, py };
    this.chunks.set(key, c);
    if (this.chunks.size > this.keep) this.chunks.delete(this.chunks.keys().next().value);
    return c;
  }

  follow(game, dt) {
    const p = game.player, f = game.cut?.focus, talk = game.mode === 'talk' ? this.vh * 0.1 : 0;
    const tx = f ? f.x : p.x + p.vx * 0.22 + Math.cos(p.look) * 16, ty = (f ? f.y : p.y - 24 + p.vy * 0.16 + Math.sin(p.look) * 12) + talk;
    const k = 1 - Math.exp(-(f ? 2.6 : 5.5) * dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.clampCam();
  }

  draw(game, dt, ui = true) {
    const { g, k, vw, vh, fx, canvas } = this, t = game.t;
    this.follow(game, dt);
    fx.update(dt);
    this.shake = Math.max(0, this.shake - dt * 22);
    const amp = this.calm ? 0 : this.shake * k * 0.5;
    // Kamera und Wackeln in ganzen Gerätepixeln, damit der Boden 1:1 kopiert wird
    const ox = Math.round((this.cam.x - vw / 2) * k + Math.sin(t * 71) * amp), oy = Math.round((this.cam.y - vh / 2) * k + Math.cos(t * 83) * amp);
    const x0 = ox / k, y0 = oy / k;
    const see = (x, y, r) => x > x0 - r && x < x0 + vw + r && y > y0 - r && y < y0 + vh + r;
    const world = () => g.setTransform(k, 0, 0, k, -ox, -oy);

    // 1. Boden
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    const i0 = Math.max(0, Math.floor(x0 / CHUNK)), i1 = Math.min(W / CHUNK - 1, Math.floor((x0 + vw) / CHUNK)), j0 = Math.max(0, Math.floor(y0 / CHUNK)), j1 = Math.min(Math.ceil(H / CHUNK) - 1, Math.floor((y0 + vh) / CHUNK));
    if (vw > W || vh > H) { g.fillStyle = '#07080f'; g.fillRect(0, 0, canvas.width, canvas.height); }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = this.chunk(i, j); g.drawImage(c.image, c.px - ox, c.py - oy); }
    this.prefetch(i0, i1, j0, j1, !ui || game.mode !== 'play');

    // 2. Alles, was steht oder läuft, von hinten nach vorn
    const list = [], lights = [], p = game.player;
    const lit = (x, y, color, r, a, halo = 0.46) => { if (see(x, y, r)) lights.push([x, y, color, r, a, halo]); };
    for (const o of PROPS) {
      if (!see(o.x, o.y, 340)) continue;
      const on = o.t === 'tower' && this.dawn > 0;
      const s = this.sprites.get(o.t, o.v, on);
      if (o.light) {
        const [color, r, a, up] = o.light, wave = o.t === 'post' ? (Math.sin(t * 31 + o.x) * Math.sin(t * 17 + o.y) > 0.25 ? 1 : 0.25) : 0.92 + 0.08 * Math.sin(t * 1.7 + o.x);
        lit(o.x + (o.t === 'lantern' ? 11 : 0), o.y - up, color, r, a * wave);
        if (o.t === 'post' && Math.random() < dt * 0.9) fx.burst({ x: o.x + 18, y: o.y - 6, color: 'amber', n: 4, speed: 70 });
      }
      if (o.t === 'pebble') { this.stamp(g, s, o, ox, oy); continue; }
      list.push([o.t === 'arches' ? o.y - 60 : o.y, () => {
        let a = 1;
        if (TALL.has(o.t)) {
          const hide = p.y < o.y - 4 && p.y > o.y - s.up * 0.95 && Math.abs(p.x - o.x) < s.half * 0.75;
          o.a = lerp(o.a ?? 1, hide ? 0.42 : 1, 1 - Math.exp(-10 * dt));
          a = o.a > 0.99 ? 1 : o.a;
        }
        if (a < 1) g.globalAlpha = a;
        this.stamp(g, s, o, ox, oy);
        g.globalAlpha = 1;
      }]);
    }
    const put = (o, draw, r = 60) => { if (see(o.x, o.y, r)) list.push([o.y, () => { world(); g.translate(o.x, o.y); draw(); }]); };
    RELAYS.forEach((r, i) => {
      const on = game.save.relays[i];
      if (see(r.x, r.y, 130)) list.push([r.y, () => this.stamp(g, this.sprites.get('relay', 0, on), r, ox, oy)]);
      lit(r.x, r.y - 60, on ? INK.amber : INK.red, on ? 330 : 90, on ? 1 : 0.5 + 0.3 * Math.sin(t * 3));
    });
    for (const c of game.crates) if (!c.broken && see(c.x, c.y, 40)) list.push([c.y, () => this.stamp(g, this.sprites.get('crate'), c, ox, oy)]);
    ORBS.forEach((o, i) => { if (!game.save.orbs.includes(i)) { put(o, () => fig.orb(g, t + i)); lit(o.x, o.y - 20, INK.amber, 125, 0.85); } });
    MOSS.forEach((o, i) => { if (!game.save.moss.includes(i)) { put(o, () => fig.moss(g, t + i)); lit(o.x, o.y - 8, INK.green, 64, 0.7); } });
    if (game.save.mug < 2) { put(POI.mug, () => fig.mug(g, t)); lit(POI.mug.x, POI.mug.y - 8, INK.amber, 60, 0.6); }
    for (const o of game.loot) if (o.t < 54 || Math.sin(o.t * 18) > 0) { put(o, () => (o.kind === 'cell' ? fig.cell(g, o.z) : fig.scrap(g, o.v, o.z))); if (o.kind === 'cell') lit(o.x, o.y - 10, INK.green, 46, 0.7); }
    const happy = game.save.done;
    for (const n of game.folk) { put(n, () => fig.person(g, n.id, t, game.talk?.who === n.id ? 'joy' : n.id === 'piep' && !happy ? 'ouch' : happy ? 'heart' : null)); lit(n.x, n.y - 18, INK.amber, 80, 0.55); }
    if (game.pal) { const c = game.pal; put(c, () => fig.person(g, 'piep', t, happy ? 'heart' : c.lineT ? 'joy' : null)); lit(c.x, c.y - 24, INK.amber, 105, 0.5, 0.1); }
    for (const e of game.enemies) {
      if (e.dead) continue;
      const paint = { slime: () => fig.slime(g, e, t), zapper: () => fig.zapper(g, e, t), cleaner: () => fig.cleaner(g, e, t), boss: () => { e.t = t; e.mood = happy ? 'heart' : null; fig.guard(g, e); } }[e.kind];
      put(e, paint, 110);
      if (e.kind === 'slime') lit(e.x, e.y - 10, INK[e.color], 72, 0.65);
      else if (e.kind === 'zapper') lit(e.x, e.y - 8, e.mode === 'aim' || e.mode === 'rush' ? INK.red : INK.amber, e.mode === 'aim' ? 95 : 52, 0.6);
      else if (e.kind === 'cleaner') lit(e.x, e.y - 10, INK.red, e.warn > 0 ? 110 : 60, 0.6);
      else lit(e.x, e.y - 34, e.mode === 'friend' ? INK.green : INK.violet, 150, 0.7);
    }
    const cut = game.cut, beamT = cut?.type === 'beam' ? cut.t : -1;
    put(p, () => {
      if (beamT >= 0) { const u = beamT < 1.2 ? clamp(1 - (beamT - 0.5) / 0.6, 0, 1) : clamp((beamT - 1.4) / 0.5, 0, 1); if (u <= 0) return; g.globalAlpha = u; g.translate(0, -(1 - u) * 34); g.scale(0.35 + 0.65 * u, 1 + (1 - u) * 0.6); }
      fig.rover(g, { t, look: cut?.type === 'relay' ? Math.PI / 2 : p.look, roll: p.roll, speed: Math.hypot(p.vx, p.vy), mood: this.mood(game), swing: p.swing, safe: beamT >= 0 || game.mode !== 'play' ? 0 : p.dash ? 0 : p.safe, level: game.save.up.pulse, mag: game.save.up.magnet > 0, emp: game.save.up.emp > 0 });
      g.globalAlpha = 1;
    });
    const gate = game.barrier;
    if (see(BARRIER.x, BARRIER.y, 130)) for (const s of [-1, 1]) list.push([BARRIER.y + 2, () => {
      world(); g.translate(BARRIER.x + s * 88, BARRIER.y); oval(g, 0, 1, 15, 6, 'rgba(4,5,12,.5)');
      box(g, -8, -52, 16, 54, 4, fade(g, -8, 0, 8, 0, '#4a5072', '#8d95be', '#2c3049'), '#1f2236', 1.2); box(g, -10, -58, 20, 9, 3, '#6a7190', '#1f2236', 1); for (let i = 0; i < 2; i++) oval(g, 0, -38 + i * 14, 3.6, 3.6, game.save.relays[i] ? '#6df5b8' : '#ff5d4a', '#1f2236', 1.2);
    }]);
    if (gate) lit(BARRIER.x, BARRIER.y - 20, INK.red, 160, 0.6);
    for (const s of game.shots) lit(s.x, s.y - 10, s.kind === 'emp' ? INK.ice : INK.red, s.kind === 'emp' ? 130 : 44, 0.85);

    list.sort((a, b) => a[0] - b[0]);
    world();
    fx.drawDust(g);
    for (const [, draw] of list) draw();

    // 3. Licht
    this.light(game, lights, x0, y0, dt);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(this.dark, 0, 0, this.dark.width * COARSE * k, this.dark.height * COARSE * k);

    // 4. Leuchtendes
    world();
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, color, r, a, halo] of lights) { const s = r * 0.29; g.globalAlpha = a * halo; g.drawImage(glow(color), x - s, y - s, s * 2, s * 2); }
    this.motes(g, game, x0, y0);
    this.signals(g, game, t);
    fx.drawLight(g);
    if (this.dawn > 0) this.lighthouse(g, t);
    if (beamT >= 0) {
      const u = Math.sin(clamp(beamT < 1.2 ? beamT / 1.2 : (beamT - 1.2) / 0.9, 0, 1) * Math.PI);
      g.globalAlpha = u; g.fillStyle = fade(g, p.x - 26, 0, p.x + 26, 0, 'rgba(114,224,255,0)', 'rgba(190,244,255,.9)', 'rgba(114,224,255,0)'); g.fillRect(p.x - 26, y0, 52, p.y + 6 - y0);
      g.drawImage(glow(INK.ice), p.x - 70, p.y - 46, 140, 80);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    // 5. Hinweise
    fx.drawHearts(g);
    if (ui) this.hints(g, game, t, x0, y0);
  }

  stamp(g, s, o, ox, oy) {
    const k = this.k, x = Math.round(o.x * k) - ox, y = Math.round(o.y * k) - oy;
    if (o.flip) { g.setTransform(-1, 0, 0, 1, x, y); g.drawImage(s.image, -s.ax, -s.ay); } else { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(s.image, x - s.ax, y - s.ay); }
  }
  /**
   * Zeichnet je Bild höchstens eine Kachel im Voraus, damit beim Fahren nichts stockt.
   * In Menü und Gesprächen ist Zeit für den Rest der Karte, soweit der Speicher reicht.
   */
  prefetch(i0, i1, j0, j1, all) {
    const cols = W / CHUNK, rows = Math.ceil(H / CHUNK), pad = all && this.keep >= cols * rows ? 9 : 1;
    this.busy = false;
    if (pad === 1 && this.keep < (i1 - i0 + 3) * (j1 - j0 + 3)) return;
    for (let j = Math.max(0, j0 - pad); j <= Math.min(rows - 1, j1 + pad); j++) {
      for (let i = Math.max(0, i0 - pad); i <= Math.min(cols - 1, i1 + pad); i++) {
        if (!this.chunks.has(j * 100 + i)) { this.chunk(i, j); this.busy = true; return; }
      }
    }
  }

  mood(game) {
    const p = game.player;
    if (p.ouch > 0) return 'ouch';
    if (p.love > 0) return 'heart';
    if (p.ask > 0 || (game.talk?.who === 'rover' && game.mode === 'talk')) return 'ask';
    if (p.focus > 0) return 'focus';
    if (p.joy > 0) return 'joy';
    return game.save.hp <= 2 ? 'low' : 'normal';
  }

  light(game, lights, x0, y0, dt) {
    const l = this.l, { width: w, height: h } = this.dark, zone = ZONES[zoneAt(this.cam.x, this.cam.y)].ambient, p = game.player;
    const goal = game.save.done ? 1 : 0;
    this.dawn += clamp(goal - this.dawn, -dt * 2, dt * 0.35);
    for (let i = 0; i < 3; i++) this.ambient[i] += (zone[i] - this.ambient[i]) * (1 - Math.exp(-1.8 * dt));
    const c = this.ambient.map((v, i) => Math.round(v + [62, 50, 46][i] * this.dawn));
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'source-over';
    l.globalAlpha = 1;
    l.fillStyle = `rgb(${c.join(',')})`;
    l.fillRect(0, 0, w, h);
    l.drawImage(shroud, 0, 0, w, h);
    l.globalCompositeOperation = 'lighter';
    l.setTransform(1 / COARSE, 0, 0, 1 / COARSE, -x0 / COARSE, -y0 / COARSE);
    for (const [x, y, color, r, a] of lights) { l.globalAlpha = a; l.drawImage(glow(color), x - r, y - r * 0.8, r * 2, r * 1.75); }
    if (game.cut?.type !== 'beam') {
      l.globalAlpha = 0.62;
      l.drawImage(glow('#ffe6c0'), p.x - 105, p.y - 95, 210, 170);
      l.globalAlpha = 0.95;
      l.translate(p.x, p.y - 14);
      l.scale(1, 0.86);
      l.rotate(p.look);
      l.drawImage(beam, 6, -CONE / 2, CONE, CONE);
    }
    if (this.dawn > 0) {
      l.setTransform(1 / COARSE, 0, 0, 1 / COARSE, -x0 / COARSE, -y0 / COARSE);
      l.globalAlpha = this.dawn * 0.9;
      l.drawImage(glow('#ffd9a0'), POI.tower.x - 560, POI.tower.y - 420, 1120, 840);
      for (const s of [0, Math.PI]) { const a = game.t * 0.55 + s; for (const d of [300, 560, 820]) { const x = POI.tower.x + Math.cos(a) * d, y = POI.tower.y + Math.sin(a) * d * 0.62, r = 90 + d * 0.24; l.drawImage(glow('#ffd9a0'), x - r, y - r * 0.7, r * 2, r * 1.4); } }
    }
  }
  lighthouse(g, t) {
    const x = POI.tower.x, y = POI.tower.y - 263, a0 = t * 0.55;
    g.globalAlpha = this.dawn;
    g.drawImage(glow('#ffe0a0'), x - 190, y - 190, 380, 380);
    for (const s of [0, Math.PI]) {
      const at = (a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5 + d * 0.1], a = a0 + s, L = 1250, [ex, ey] = at(a, L);
      g.globalAlpha = this.dawn * 0.5;
      for (const w of [0.13, 0.07]) poly(g, [[x, y], at(a - w, L), at(a + w, L)], fade(g, x, y, ex, ey, 'rgba(255,232,180,.62)', 'rgba(255,205,130,.2)', 'rgba(255,190,110,0)'));
    }
  }

  /** Schwebender Staub in der Farbe des Bereichs */
  motes(g, game, x0, y0) {
    const { vw, vh } = this, t = game.t, color = glow(ZONES[game.zone || 'pad'].accent), n = this.calm ? 10 : 26;
    for (let i = 0; i < n; i++) {
      const wrap = (v, m) => ((v % m) + m) % m, x = x0 + wrap(i * 173.3 + t * (4 + (i % 5) * 2) - x0, vw + 40) - 20, y = y0 + wrap(i * 97.7 - t * (3 + (i % 4) * 2) + Math.sin(t * 0.7 + i) * 12 - y0, vh + 40) - 20, s = 3 + (i % 4) * 1.6;
      g.globalAlpha = 0.3 + 0.3 * Math.sin(t * 1.3 + i * 2.1);
      g.drawImage(color, x - s, y - s, s * 2, s * 2);
    }
  }

  /** Telegrafierte Angriffe, Schüsse, Schilde und Energiefelder */
  signals(g, game, t) {
    for (const e of game.enemies) {
      if (e.dead) continue;
      if (e.kind === 'zapper' && e.mode === 'aim' && e.stun <= 0) this.lane(g, e, 236, 11, e.wait < 0.25 ? 0.8 : 0.32);
      if (e.kind === 'cleaner' && e.warn > 0) { g.globalAlpha = 0.6; const u = 1 - e.warn / 0.7; oval(g, e.x, e.y - 6, 20 + 26 * u, (20 + 26 * u) * 0.7, null, INK.red, 1.6 + 2 * u); }
      if (e.kind !== 'boss') continue;
      if (e.mode === 'aim') this.lane(g, e, 400, 28, e.wait < 0.3 ? 0.7 : 0.3);
      if (e.mode === 'lift') { const u = 1 - e.wait / 0.85; g.globalAlpha = 0.5; oval(g, e.x, e.y, 60 * u + 20, 42 * u + 14, 'rgba(255,93,74,.25)', INK.red, 2.4); }
      if (e.ring) { g.globalAlpha = clamp(1.35 - e.ring / 330, 0, 1); for (const [w, a] of [[16, 0.2], [4, 0.9]]) { g.save(); g.globalAlpha *= a; oval(g, e.x, e.y, e.ring, e.ring, null, w > 10 ? INK.violet : '#eadcff', w); g.restore(); } }
      if (e.shield > 0 && !e.calm) {
        g.globalAlpha = 0.5 + 0.14 * Math.sin(t * 5); const hit = e.flash > 0;
        oval(g, e.x, e.y - 38, 58, 56, `rgba(150,110,255,${hit ? 0.5 : 0.13})`, hit ? '#fff' : '#c3a4ff', 2.4);
        for (let i = 0; i < e.shield; i++) { const a = t * 1.6 + (i / e.full) * TAU; g.globalAlpha = 1; g.drawImage(glow(INK.violet), e.x + Math.cos(a) * 58 - 13, e.y - 38 + Math.sin(a) * 18 - 13, 26, 26); }
      }
    }
    for (const s of game.shots) {
      const r = s.kind === 'emp' ? 22 : 13, y = s.y - 10; g.globalAlpha = 1;
      g.drawImage(glow(s.kind === 'emp' ? INK.ice : INK.red), s.x - r, y - r, r * 2, r * 2); oval(g, s.x, y, r * 0.24, r * 0.24, '#fff');
      if (s.kind === 'emp') { g.globalAlpha = 0.8; for (let i = 0; i < 2; i++) { const a = Math.random() * TAU; line(g, [[s.x, y], [s.x + Math.cos(a) * 7, y + Math.sin(a) * 7], [s.x + Math.cos(a + 0.7) * 14, y + Math.sin(a + 0.7) * 14]], '#c8f6ff', 1.2); } g.globalAlpha = 0.35; line(g, [[s.x, y], [s.x - s.vx * 0.07, y - s.vy * 0.07]], INK.ice, 7); }
    }
    const pal = game.pal;
    if (pal?.zapT) { g.globalAlpha = pal.zapT / 0.18; const mx = (pal.x + pal.zap.x) / 2 + (Math.random() - 0.5) * 24, my = (pal.y - 24 + pal.zap.y) / 2 + (Math.random() - 0.5) * 24; line(g, [[pal.x, pal.y - 24], [mx, my], [pal.zap.x, pal.zap.y]], '#fff0c4', 2.4); }
    // Relais: Kern und Ring
    const cut = game.cut;
    RELAYS.forEach((r, i) => {
      const y = r.y - 70;
      if (game.save.relays[i]) {
        g.globalAlpha = 0.95; const s = 46 + Math.sin(t * 3) * 4; g.drawImage(glow(INK.amber), r.x - s, y - s, s * 2, s * 2); oval(g, r.x, y, 7.5, 7.5, '#fff3d0');
        for (const [n, v] of [[17, 1.4], [13, -2]]) { g.save(); g.translate(r.x, y); g.rotate(t * v * 0.5); oval(g, 0, 0, n, n * 0.36, null, 'rgba(255,214,140,.85)', 1.6); g.restore(); }
        g.globalAlpha = 0.12; g.fillStyle = fade(g, 0, y - 420, 0, y, 'rgba(255,190,100,0)', '#ffbe64'); g.fillRect(r.x - 9, y - 420, 18, 420);
      } else if (cut?.type === 'relay' && cut.i === i) for (let n = 0; n < 3; n++) {
        const u = clamp((cut.t - n * 0.18) / 1.05, 0, 1), e = u * u * (3 - 2 * u), a = u * 5 + n * 2.1, p = game.player, x = lerp(p.x, r.x, e) + Math.cos(a) * 34 * (1 - u) * u * 3, yy = lerp(p.y - 30, y, e) + Math.sin(a) * 20 * (1 - u) * u * 3 - Math.sin(u * Math.PI) * 30;
        g.globalAlpha = 1; g.drawImage(glow(i === 2 ? INK.violet : INK.amber), x - 24, yy - 24, 48, 48); oval(g, x, yy, 4.4, 4.4, '#fff3d0');
      }
    });
    if (game.barrier) {
      const x = BARRIER.x - 80, y = BARRIER.y; g.globalAlpha = 0.62 + 0.1 * Math.sin(t * 4); g.fillStyle = fade(g, 0, y - 50, 0, y, 'rgba(255,93,74,.08)', 'rgba(255,93,74,.5)'); g.fillRect(x, y - 48, 160, 48);
      g.globalAlpha = 0.75; for (let i = 0; i < 4; i++) { const yy = y - 6 - i * 13; line(g, Array.from({ length: 9 }, (_, n) => [x + n * 20, yy + Math.sin(t * 9 + n * 1.9 + i * 2) * 2.6]), i % 2 ? '#ff8a6a' : '#ffc0a0', 1.4); }
    }
  }
  /** Leuchtspur, die zeigt, wohin gleich gestürmt wird */
  lane(g, e, length, half, a) {
    g.save(); g.translate(e.x, e.y - 3); g.rotate(e.face); g.globalAlpha = a; g.fillStyle = fade(g, 0, 0, length, 0, 'rgba(255,93,74,.85)', 'rgba(255,140,70,0)'); g.fillRect(0, -half, length, half * 2);
    for (let i = 0; i < 4; i++) { const x = 34 + ((i * length) / 4.6 + performance.now() * 0.12) % (length * 0.8); g.globalAlpha = a * (1 - x / length); line(g, [[x - 6, -half * 0.6], [x + 3, 0], [x - 6, half * 0.6]], '#ffe0c0', 2.4); }
    g.restore();
  }

  /** Ausrufezeichen, Sprechblasen, Taste zum Benutzen und Wegweiser */
  hints(g, game, t, x0, y0) {
    if (game.mode !== 'play') return;
    const s = game.save, p = game.player, { vw, vh } = this, bounce = Math.sin(t * 4) * 2.5;
    const mark = (x, y, sign, color) => { g.font = '800 25px "Big Shoulders Display",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,10,18,.85)'; g.strokeText(sign, x, y + bounce); g.fillStyle = color; g.fillText(sign, x, y + bounce); };
    const talk = { nimbus: !s.intro ? '!' : s.mug === 2 ? '?' : '', moosbert: s.garden === 0 ? '!' : s.garden === 1 && s.bed && s.moss.length >= 5 ? '?' : '', piep: s.piep < 2 ? '!' : '' };
    for (const n of game.folk) if (talk[n.id]) mark(n.x, n.y - (n.id === 'piep' ? 44 : 68), talk[n.id], '#ffcf7a');
    if (game.pal?.lineT) this.label(g, game.pal.x, game.pal.y - 48, game.pal.line, null, Math.min(1, game.pal.lineT * 3));
    const spot = game.spot();
    if (spot && !this.touch) this.label(g, spot.x, spot.y + 22, spot.label, 'E', 1); // am Handy steht es auf der Taste

    const { to } = game.goals();
    if (!to) return;
    const cx = x0 + vw / 2, cy = y0 + vh / 2, dx = to.x - cx, dy = to.y - 20 - cy, mx = vw / 2 - 40, my = vh / 2 - (this.touch ? 128 : 66), f = Math.max(Math.abs(dx) / mx, Math.abs(dy) / my);
    if (f > 1) {
      const x = cx + dx / f, y = cy + dy / f, a = Math.atan2(dy, dx);
      g.save(); g.translate(x, y); oval(g, 0, 0, 17, 17, 'rgba(10,13,22,.8)', 'rgba(255,190,100,.5)', 1); g.rotate(a); g.translate(Math.sin(t * 5) * 1.5, 0); poly(g, [[-6, -7], [8, 0], [-6, 7], [-2.5, 0]], '#ffb75e'); g.restore();
    } else if (Math.hypot(to.x - p.x, to.y - p.y) > 90 && to !== POI.nimbus) { const y = to.y - (to === POI.tower ? 120 : RELAYS.includes(to) ? 122 : 46) + bounce; poly(g, [[to.x - 8, y - 9], [to.x + 8, y - 9], [to.x, y + 2]], '#ffb75e', 'rgba(8,10,18,.8)', 1.5); }
  }
  label(g, x, y, text, key, a) {
    const s = clamp(1.2 / this.css, 0.72, 1.15); // auf jedem Bildschirm gut lesbar
    g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(s, s); g.font = '600 13px "Work Sans",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const w = g.measureText(text).width, pad = key ? 27 : 0, W0 = w + pad + 22; box(g, -W0 / 2, -14, W0, 28, 9, 'rgba(10,13,22,.88)', 'rgba(190,210,255,.28)', 1);
    if (key) { box(g, -W0 / 2 + 7, -9, 19, 18, 5, '#ffcf8a'); g.fillStyle = '#1d1408'; g.font = '600 12px "IBM Plex Mono",monospace'; g.fillText(key, -W0 / 2 + 12.8, 0.8); g.font = '600 13px "Work Sans",sans-serif'; }
    g.fillStyle = '#edf1fa'; g.fillText(text, -W0 / 2 + 11 + pad, 0.8); g.restore();
  }
}

/** Figur für die Dialogkarte */
export function portrait(canvas, who, t, talking) {
  const g = canvas.getContext('2d'), w = canvas.width, s = w / 74;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, canvas.height);
  const big = who === 'bollo' ? 0.72 : who === 'piep' ? 1.5 : 1.12, foot = who === 'piep' ? 74 : who === 'bollo' ? 68 : 62;
  g.setTransform(s * big, 0, 0, s * big, w / 2, s * (foot + (talking ? Math.sin(t * 16) * 0.9 : 0)));
  fig.person(g, who, t, who === 'rover' ? 'ask' : null);
}
