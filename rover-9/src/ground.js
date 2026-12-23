// Malt den Boden eines Sektors kachelweise: Umgebung, Felswand, Bodenbelag und alles, was flach darauf liegt.
import { TAU, seeded, clamp, gapTo } from './world.js';
import { surface, rgb, rgba, mix, oval, poly, line, box, fade } from './sprites.js';

export const CHUNK = 400; // Welteinheiten je Bodenkachel
const WALL = 46; // Höhe der Felswand

const grain = (() => {
  let image;
  return () => {
    if (image) return image;
    const [c, g] = surface(256, 256), d = g.createImageData(256, 256), r = seeded(8);
    for (let i = 0; i < d.data.length; i += 4) { const v = r(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0; d.data[i + 3] = Math.abs(v - 0.5) ** 2 * 110; }
    g.putImageData(d, 0, 0);
    return (image = c);
  };
})();
const STYLE = {
  moon: { craters: 95, cracks: 70, reach: 17, crack: 0.3, glow: 0, light: '235,238,255' },
  ice: { craters: 60, cracks: 130, reach: 26, crack: 0.5, glow: 0, light: '225,246,255' },
  rust: { craters: 34, cracks: 150, reach: 20, crack: 0.8, glow: 5, light: '255,196,160' },
  station: { craters: 0, cracks: 0, light: '190,214,255' },
};

export class Ground {
  constructor(world) {
    this.world = world;
    this.def = world.def;
    this.style = STYLE[this.def.look.style];
    this.path = new Path2D();
    for (const loop of world.outline) { loop.forEach(([x, y], i) => (i ? this.path.lineTo(x, y) : this.path.moveTo(x, y))); this.path.closePath(); }
    this.scenery();
    this.tints();
  }

  scenery() {
    const { world, def, style } = this, { w, h, zones } = world, r = seeded(31 + def.id), S = 78;
    this.shards = []; this.craters = []; this.cracks = []; this.stars = [];
    if (def.look.style === 'station') { for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h; if (world.depth(x, y) > -40) this.stars.push({ x, y, s: 0.8 + r() ** 5 * 2.4, a: 0.55 + r() * 0.45, c: ['#ffffff', '#bfe4ff', '#ffe2b0'][Math.floor(r() * 3)] }); } return; }
    const at = (i, j) => { const q = seeded(i * 7919 + j * 104729 + 5); return [(i + (q() - 0.5) * 0.8) * S, (j + (q() - 0.5) * 0.8) * S]; };
    for (let j = -1; j < h / S + 1; j++) for (let i = -1; i < w / S + 1; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      for (const tri of r() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
        const x = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        if (world.depth(x, y) >= -70) this.shards.push({ tri, x, y, shade: r() ** 2.2, tint: zones[world.zoneAt(x, y)].accent, spark: r() < (style.glow ? 0.16 : 0.1) });
      }
    }
    const [px, py, prx, pry] = def.pad, open = (x, y) => Math.hypot((x - px) / (prx + 36), (y - py) / (pry + 24)) > 1 && Math.hypot((x - def.boss.x) / 300, (y - def.boss.y) / 220) > 1;
    for (let n = 0; n < 900 && this.craters.length < style.craters; n++) {
      const x = r() * w, y = r() * h, s = 9 + r() ** 2 * 34;
      if (world.depth(x, y) < -s - 14 && open(x, y) && this.craters.every((c) => Math.hypot(c.x - x, c.y - y) > c.s + s + 12)) this.craters.push({ x, y, s });
    }
    for (let n = 0; n < 1500 && this.cracks.length < style.cracks; n++) {
      let x = r() * w, y = r() * h, a = r() * TAU;
      if (world.depth(x, y) > -40 || !open(x, y)) continue;
      const pts = [[x, y]];
      for (let i = 0; i < 5; i++) { a += (r() - 0.5) * 1.5; x += Math.cos(a) * style.reach; y += Math.sin(a) * style.reach * 0.66; pts.push([x, y]); }
      this.cracks.push({ pts, x: pts[2][0], y: pts[2][1], color: zones[world.zoneAt(x, y)].accent, a: (0.35 + r()) * style.crack });
    }
  }
  /** Farbstimmung der Bereiche als winziges Bild, das weich hochgezogen wird */
  tints() {
    const S = 20, { w, h, zones, def } = this.world, [c, g] = surface(w / S, h / S, true), data = g.createImageData(c.width, c.height);
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
      const x = (i + 0.5) * S, y = (j + 0.5) * S, sum = [0, 0, 0];
      let total = 0;
      for (const id in zones) { const z = zones[id], k = 1 / (0.05 + ((x - z.x) / z.rx) ** 4 + ((y - z.y) / z.ry) ** 4) ** 2, q = rgb(z.tint); total += k; for (let n = 0; n < 3; n++) sum[n] += q[n] * k; }
      let k = 1 + (def.rough === 0 ? 0 : 0.1 * Math.sin(x * 0.011 + 2 * Math.sin(y * 0.009)) + 0.07 * Math.sin(y * 0.023 - x * 0.017));
      for (const l of def.lanes) k += 0.13 * clamp(1.2 - gapTo(x, y, ...l) / l[4], 0, 1);
      for (let n = 0; n < 3; n++) data.data[(j * c.width + i) * 4 + n] = (sum[n] / total) * k;
      data.data[(j * c.width + i) * 4 + 3] = 255;
    }
    g.putImageData(data, 0, 0);
    this.tint = c;
  }

  paint(g, cx, cy) {
    const { def, world, style, path } = this, { look } = def, [w0, w1, w2, w3, w4] = look.wall;
    const x0 = cx * CHUNK, y0 = cy * CHUNK, see = (x, y, r) => x > x0 - r && x < x0 + CHUNK + r && y > y0 - r && y < y0 + CHUNK + r;
    g.fillStyle = look.void;
    g.fillRect(x0 - 2, y0 - 2, CHUNK + 4, CHUNK + 4);
    if (look.rock) this.rocks(g, see); else this.space(g, see, x0, y0);
    // Felswand: nur dort zu sehen, wo der Boden unterhalb liegt
    for (const loop of world.outline) loop.forEach(([x1, y1], i) => {
      const [x2, y2] = loop[(i + 1) % loop.length], dx = x2 - x1, dy = y2 - y1;
      if (!see(x1, y1, 90) || dx >= 0) return;
      const light = clamp(0.5 + (0.5 * dy) / Math.hypot(dx, dy), 0, 1), e = 0.6;
      poly(g, [[x1 + e, y1 + 2], [x2 - e, y2 + 2], [x2 - e, y2 - WALL], [x1 + e, y1 - WALL]], fade(g, 0, Math.min(y1, y2) - WALL, 0, Math.max(y1, y2), mix(w0, w1, light), mix(w2, w3, light), w4));
      if (look.style === 'station') { line(g, [[x1, y1 - WALL * 0.35], [x2, y2 - WALL * 0.35]], i % 5 ? 'rgba(95,230,255,.5)' : 'rgba(255,210,122,.75)', 2.4, 'butt'); line(g, [[x1, y1 - 3], [x1, y1 - WALL]], 'rgba(5,8,18,.5)', 1.2); } else {
        const m = 0.3 + ((i * 37) % 40) / 100;
        poly(g, [[x1 + dx * m, y1 + dy * m - WALL], [x2, y2 - WALL], [x2, y2 - WALL * 0.45], [x1 + dx * m, y1 + dy * m - WALL * 0.1]], `rgba(${style.light},.09)`);
        // Aus dem Eis hängen Zapfen, aus dem Schmiedefels sickert Glut.
        if (look.style === 'ice') for (let n = 0; n < 3; n++) { const u = (n + 0.5) / 3, px = x1 + dx * u, py = y1 + dy * u - WALL; poly(g, [[px - 4, py], [px + 4, py], [px, py + 9 + ((i * 7 + n * 5) % 14)]], 'rgba(214,244,255,.6)'); }
        if (look.style === 'rust' && i % 3 === 0) line(g, [[x1 + dx * m, y1 + dy * m - WALL + 4], [x1 + dx * m - 4, y1 + dy * m - WALL * 0.5], [x1 + dx * m + 2, y1 + dy * m - 4]], 'rgba(255,122,50,.75)', 2);
      }
      line(g, [[x1, y1 - WALL], [x2, y2 - WALL]], `rgba(${style.light},${0.3 + light * 0.5})`, 1.8);
    });
    g.save();
    g.clip(path);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.tint, 0, 0, world.w, world.h);
    g.fillStyle = g.createPattern(grain(), 'repeat');
    g.fillRect(x0 - 2, y0 - 2, CHUNK + 4, CHUNK + 4);
    if (look.style === 'station' || look.style === 'rust') this.panels(g, x0, y0);
    if (look.style === 'station') this.conduits(g, see);
    for (const c of this.craters) if (see(c.x, c.y, c.s * 1.4)) this.crater(g, c);
    for (const [x, y, rx, ry] of def.ice || []) if (see(x, y, rx + 20)) this.iceSheet(g, x, y, rx, ry, see);
    for (const c of this.cracks) {
      if (!see(c.x, c.y, 120)) continue;
      line(g, c.pts.map(([x, y]) => [x, y + 1]), look.style === 'ice' ? 'rgba(8,40,70,.5)' : 'rgba(8,9,20,.55)', 2.8);
      if (style.glow) line(g, c.pts, rgba(c.color, Math.min(1, c.a) * 0.28), style.glow);
      line(g, c.pts, rgba(style.glow ? '#ffb070' : look.style === 'ice' ? '#dcf6ff' : c.color, Math.min(1, c.a)), 1.1);
    }
    this.decals(g, see);
    // Schatten der Wand auf dem Boden und dunkler Saum
    g.strokeStyle = 'rgba(8,9,20,.045)';
    g.lineJoin = 'round';
    for (let w = 4; w <= 58; w += 4.5) { g.lineWidth = w; g.stroke(path); }
    g.restore();
    g.strokeStyle = `rgba(${style.light},.2)`;
    g.lineWidth = 1.2;
    g.stroke(path);
  }

  /** Obsidian: kantige Splitter, manche mit Glanz */
  rocks(g, see) {
    const [lo, hi] = this.def.look.rock, dark = mix(lo, '#000000', 0.35), glow = this.style.glow;
    for (const s of this.shards) {
      if (!see(s.x, s.y, 90)) continue;
      const c = mix(mix(lo, hi, s.shade), s.tint, s.spark ? 0.22 : 0.05), [a, b, d] = s.tri;
      poly(g, s.tri, fade(g, a[0], a[1], d[0], d[1], c, mix(dark, mix(lo, hi, 0.7), s.shade)), dark, 0.8);
      if (glow && s.spark) line(g, [a, d], 'rgba(255,110,46,.55)', 2.2);
      if (s.shade > 0.4) line(g, [a, b], `rgba(${this.style.light},${(s.shade * 0.34).toFixed(2)})`, 1);
    }
  }
  /** Freier Blick ins All rund um die Station */
  space(g, see, x0, y0) {
    for (const [x, y, r, c] of [[420, 620, 520, '#2a3f8a'], [2050, 640, 480, '#5a2f7c'], [300, 2500, 560, '#17556e'], [2120, 2560, 560, '#7a4a2a']]) {
      if (!see(x, y, r)) continue;
      const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, rgba(c, 0.95)); f.addColorStop(1, rgba(c, 0)); g.fillStyle = f; g.fillRect(x0 - 2, y0 - 2, CHUNK + 4, CHUNK + 4);
    }
    for (const s of this.stars) if (see(s.x, s.y, 4)) { g.globalAlpha = s.a; oval(g, s.x, s.y, s.s, s.s, s.c); if (s.s > 2) { line(g, [[s.x - 6, s.y], [s.x + 6, s.y]], s.c, 0.6); line(g, [[s.x, s.y - 6], [s.x, s.y + 6]], s.c, 0.6); } }
    g.globalAlpha = 1;
    // Unterbau der Decks
    g.save(); g.translate(0, 26); g.strokeStyle = '#0a0f1c'; g.lineWidth = 40; g.lineJoin = 'round'; g.stroke(this.path); g.restore();
    g.strokeStyle = '#1b2438'; g.lineWidth = 30; g.lineJoin = 'round'; g.stroke(this.path);
    g.strokeStyle = 'rgba(120,150,210,.35)'; g.lineWidth = 32; g.setLineDash([3, 37]); g.stroke(this.path); g.setLineDash([]);
  }
  /** Bodenplatten aus Metall */
  panels(g, x0, y0) {
    const S = 80, rust = this.def.look.style === 'rust';
    for (let y = y0; y < y0 + CHUNK; y += S) for (let x = x0; x < x0 + CHUNK; x += S) {
      const q = seeded(x * 31 + y * 17 + 3), v = q();
      box(g, x + 1.5, y + 1.5, S - 3, S - 3, rust ? 2 : 7, v < 0.5 ? `rgba(0,0,8,${(0.05 + v * 0.22).toFixed(2)})` : `rgba(${this.style.light},${((v - 0.5) * 0.11).toFixed(3)})`, rust ? 'rgba(20,8,6,.45)' : 'rgba(8,12,24,.55)', 1.6);
      if (rust) for (const [a, b] of [[8, 8], [S - 8, 8], [8, S - 8], [S - 8, S - 8]]) oval(g, x + a, y + b, 1.8, 1.4, 'rgba(255,205,170,.2)');
      if (rust && v > 0.82) for (let i = 0; i < 6; i++) line(g, [[x + 16, y + 18 + i * 9], [x + S - 16, y + 18 + i * 9]], 'rgba(14,6,5,.6)', 4, 'butt');
      if (!rust && v > 0.86) { box(g, x + 18, y + 18, S - 36, S - 36, 5, null, 'rgba(143,234,255,.22)', 1.4); }
    }
  }
  /** Leuchtende Energiebahnen entlang der Wege */
  conduits(g, see) {
    this.def.lanes.forEach(([x1, y1, x2, y2], i) => {
      if (!see((x1 + x2) / 2, (y1 + y2) / 2, 320)) return;
      const c = i % 2 ? '#ffd27a' : '#5fe6ff', dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
      for (const s of [-1, 1]) {
        const p = [[x1 + nx * s * 26, y1 + ny * s * 26], [x2 + nx * s * 26, y2 + ny * s * 26]];
        line(g, p, 'rgba(6,10,20,.7)', 8); line(g, p, rgba(c, 0.25), 7); line(g, p, rgba(c, 0.95), 2);
      }
      for (let d = 40; d < l - 20; d += 60) { const x = x1 + (dx * d) / l, y = y1 + (dy * d) / l, ax = dx / l, ay = dy / l; line(g, [[x - ax * 7 + nx * 8, y - ay * 7 + ny * 8], [x, y], [x - ax * 7 - nx * 8, y - ay * 7 - ny * 8]], rgba(c, 0.35), 2.4); }
    });
  }
  crater(g, c) {
    const { light } = this.style, ice = this.def.look.style === 'ice';
    if (ice) { oval(g, c.x, c.y, c.s * 1.2, c.s * 0.6, fade(g, 0, c.y - c.s * 0.6, 0, c.y + c.s * 0.6, 'rgba(236,249,255,.5)', 'rgba(190,226,248,.1)')); return; }
    oval(g, c.x, c.y, c.s, c.s * 0.62, fade(g, 0, c.y - c.s * 0.6, 0, c.y + c.s * 0.6, 'rgba(12,13,28,.5)', 'rgba(20,22,40,.14)'));
    g.beginPath(); g.ellipse(c.x, c.y, c.s, c.s * 0.62, 0, 0.15, Math.PI - 0.15); g.strokeStyle = `rgba(${light},.32)`; g.lineWidth = 1.8; g.stroke();
    g.beginPath(); g.ellipse(c.x, c.y - 2, c.s * 1.05, c.s * 0.66, 0, Math.PI + 0.2, TAU - 0.2); g.strokeStyle = `rgba(${light},.13)`; g.lineWidth = 3; g.stroke();
  }
  /** Spiegelglatte Fläche */
  iceSheet(g, x, y, rx, ry, see) {
    const q = seeded(x + y), edge = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * TAU, k = 0.95 + q() * 0.09; return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; });
    poly(g, edge.map(([a, b]) => [a, b + 4]), 'rgba(8,26,46,.6)');
    poly(g, edge, fade(g, x - rx, y - ry, x + rx, y + ry, 'rgba(150,220,250,.62)', 'rgba(48,112,160,.72)', 'rgba(128,206,244,.6)'), 'rgba(232,250,255,.75)', 2);
    g.save(); g.beginPath(); edge.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.clip();
    for (let i = 0; i < rx * ry / 1700; i++) { const a = x + (q() * 2 - 1) * rx, b = y + (q() * 2 - 1) * ry, l = 24 + q() * 70; if (see(a, b, 100)) line(g, [[a, b], [a + l, b - l * 0.55]], `rgba(255,255,255,${(0.06 + q() * 0.22).toFixed(2)})`, 1 + q() * 7); }
    for (let i = 0; i < 9; i++) { let a = x + (q() * 2 - 1) * rx * 0.8, b = y + (q() * 2 - 1) * ry * 0.8; const pts = [[a, b]]; for (let n = 0; n < 4; n++) { a += (q() - 0.5) * 80; b += (q() - 0.5) * 46; pts.push([a, b]); } line(g, pts, 'rgba(240,252,255,.42)', 1.1); }
    g.restore();
  }

  decals(g, see) {
    const { def } = this, [px, py, prx, pry] = def.pad;
    if (see(px, py, prx + 40)) this.landing(g, px, py, prx, pry);
    if (see(def.boss.x, def.boss.y, 330)) this.arena(g, def.boss.x, def.boss.y + 10);
    for (const t of def.gates) if (see(t.x, t.y, 130)) {
      g.save(); g.translate(t.x, t.y); if (t.vertical) g.rotate(Math.PI / 2);
      box(g, -t.half, -7, t.half * 2, 14, 4, '#3a3f58', '#7d86a6', 1.2); for (let x = -t.half + 8; x < t.half - 8; x += 14) line(g, [[x, 5], [x + 6, -5]], '#ffb75e', 3, 'butt');
      g.restore();
    }
    for (const h of def.hazards || []) if (see(h.x, h.y, 110)) {
      box(g, h.x - h.hw - 5, h.y - h.hh - 5, h.hw * 2 + 10, h.hh * 2 + 10, 6, '#1a100e', '#8a5a42', 2);
      for (let x = -h.hw; x < h.hw; x += 16) for (const s of [-1, 1]) line(g, [[h.x + x, h.y + s * (h.hh + 4.5)], [h.x + x + 7, h.y + s * (h.hh + 0.5)]], '#ffb75e', 2.4, 'butt');
      for (let y = -h.hh; y < h.hh - 4; y += 15) for (let x = -h.hw; x < h.hw - 4; x += 20) box(g, h.x + x + 1, h.y + y + 1, 17, 12, 2, '#33211c', '#1a0f0d', 1);
    }
    for (const r of def.rooms || []) if (see(r.x, r.y, r.rx + 20)) { oval(g, r.x, r.y, r.rx * 0.74, r.ry * 0.74, 'rgba(95,230,255,.05)', 'rgba(95,230,255,.5)', 2); oval(g, r.x, r.y, r.rx * 0.5, r.ry * 0.5, null, 'rgba(255,210,122,.45)', 1.6); g.save(); g.translate(r.x, r.y); g.scale(1, 0.66); g.font = '800 110px "Big Shoulders Display",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(190,214,255,.2)'; g.fillText({ A: 'α', B: 'β', C: 'γ' }[r.id], 0, 4); g.restore(); }
  }
  /** Landeplattform mit OM-Zeichen, in den Farben des Sektors */
  landing(g, x, y, rx, ry) {
    const q = Math.PI / 8, k = rx / 214, tone = { moon: ['#7f86a4', '#5c6280', '#646b8a', '#4b516e'], ice: ['#86a8c4', '#587a9a', '#5f86a6', '#41617f'], rust: ['#96786a', '#6b4e44', '#7a5c50', '#543c36'], station: ['#6f80a4', '#465472', '#55658a', '#36425e'] }[this.def.look.style];
    const ring = (n, a, b, turn = 0) => Array.from({ length: n }, (_, i) => { const t = turn + (i / n) * TAU; return [x + Math.cos(t) * a, y + Math.sin(t) * b]; });
    poly(g, ring(8, rx, ry, q).map(([a, b]) => [a, b + 9]), '#1a1c2c'); poly(g, ring(8, rx, ry, q), fade(g, x - rx, y - ry, x + rx, y + ry, tone[0], tone[1]), '#aab2d0', 1.6);
    poly(g, ring(8, rx - 18, ry - 13, q), fade(g, x - rx, y - ry, x + rx, y + ry, tone[2], tone[3]), '#3a3f58', 1.4);
    for (const [a, b] of ring(8, rx, ry, q)) line(g, [[x + (a - x) * 0.62, y + (b - y) * 0.62], [x + (a - x) * 0.91, y + (b - y) * 0.91]], 'rgba(30,33,50,.55)', 1.6);
    g.setLineDash([22, 13]); oval(g, x, y, rx * 0.6, ry * 0.59, null, '#ffb75e', 4.5); g.setLineDash([]); oval(g, x, y, rx * 0.47, ry * 0.46, 'rgba(30,33,52,.35)', 'rgba(170,180,214,.5)', 1.4);
    g.save(); g.translate(x, y + 2); g.scale(k, 0.62 * k); g.font = '800 92px "Big Shoulders Display",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(242,236,222,.8)'; g.fillText('OM', 0, 4); g.restore();
    for (const [a, b] of ring(8, rx - 10, ry - 7, 0)) oval(g, a, b, 4, 2.8, '#ffd69a', '#2b2f45', 1.6);
  }
  /** Runder Kampfplatz aus Plattenringen */
  arena(g, x, y) {
    const [base, rim, lo, hi, core, glow, R] = { moon: ['#1d1a33', '#9189bd', '#544e78', '#7a73a4', '#4a4470', '#b48cff', 290], ice: ['#0b2238', '#a8dcff', '#33658c', '#6fa9d0', '#28527a', '#8fe6ff', 280], rust: ['#1b0e0b', '#c08060', '#4e332b', '#7d5444', '#3a211b', '#ff7a3c', 290], station: ['#0a1020', '#8fb4e8', '#33415f', '#54678f', '#26304a', '#ffd27a', 300] }[this.def.look.style];
    g.save(); g.translate(x, y); g.scale(1, 0.72);
    oval(g, 0, 8, R + 2, R + 2, base); oval(g, 0, 0, R, R, mix(lo, hi, 0.4), rim, 2.4);
    for (let ringNo = 0; ringNo < 4; ringNo++) {
      const r0 = 60 + ringNo * 56, n = 8 + ringNo * 4, q = seeded(40 + ringNo);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU + ringNo * 0.2, a1 = a0 + TAU / n;
        if (q() < 0.07) continue;
        g.beginPath(); g.arc(0, 0, r0 + 53, a0 + 0.012, a1 - 0.012); g.arc(0, 0, r0, a1 - 0.012, a0 + 0.012, true); g.closePath();
        g.fillStyle = mix(lo, hi, q()); g.fill(); g.strokeStyle = 'rgba(16,14,30,.8)'; g.lineWidth = 1.6; g.stroke();
      }
    }
    oval(g, 0, 0, 56, 56, core, glow, 2.4); oval(g, 0, 0, 42, 42, null, rgba(glow, 0.5), 1.4);
    if (this.def.id > 1) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; line(g, [[Math.cos(a) * 62, Math.sin(a) * 62], [Math.cos(a) * (R - 12), Math.sin(a) * (R - 12)]], rgba(glow, 0.4), 2.4); }
    g.restore();
  }
}
