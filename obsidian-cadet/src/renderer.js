// Zeichnet den Tisch auf genau eine Fläche. Alles Unbewegte und jeder Lichtschein ist
// einmal je Auflösung vorgezeichnet und wird danach nur noch kopiert, nie skaliert.
// 2.5D: Wände haben eine Höhe. Ihr Fuß steht am physikalischen Ort, die Oberkante liegt darüber.
import { ARCH, ARCS, BALL, BUMPERS, FLIPPER, GATES, H, LANE, LANES, MID, POSTS, RAIL, RAMP, ROLLOVERS, SLINGS, SPINNER, TARGETS, W, WALLS } from './table.js';
import { Particles } from './particles.js';
import { RANKS } from './missions.js';

export const CYAN = '#4fe3ff', MAGENTA = '#ff3fa8', AMBER = '#ffb43c', WHITE = '#eef6ff';
const POWER = [MAGENTA, AMBER, CYAN]; // Farbe der Bumper je Stufe
const LIFT = 8, TAU = Math.PI * 2;
const DISPLAY = "'Big Shoulders Display', 'Arial Narrow', sans-serif";
const PLANET = { x: MID, y: 552, r: 76 };
const FLASH = { small: 60, mid: 105, big: 190 };

const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
/** Fester Zufall, damit die Sterne nach jedem Größenwechsel am selben Platz stehen */
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

const trace = (g, pts, close) => { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
/** Innenraum: linke Wand, großer Bogen, rechte Wand der Abschussbahn */
function field(g) {
  g.moveTo(20, H); g.lineTo(20, 650); g.lineTo(52, 610); g.lineTo(52, 510); g.lineTo(20, 470); g.lineTo(20, 270);
  g.arc(ARCH.x, ARCH.y, ARCH.outer, Math.PI, 0);
  g.lineTo(520, H); g.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.fx = new Particles();
    this.calm = false;
    this.quality = 1;
    this.shake = 0;
    this.time = 0;
    this.pop = [0, 0, 0];
    this.slap = [0, 0];
    this.flap = [0, 0];
    this.bright = { color: WHITE, t: 0 };
    this.trails = new WeakMap();
    this.sprites = new Map();
  }

  resize(cssWidth) {
    this.css = cssWidth;
    this.s = Math.max(0.5, cssWidth / W * Math.min(devicePixelRatio || 1, 2) * this.quality);
    this.canvas.width = Math.round(W * this.s);
    this.canvas.height = Math.round(H * this.s);
    this.sprites.clear();
    this.floor = this.bake(W, H, (g) => this.paintFloor(g));
    this.walls = this.bake(W, H, (g) => this.paintWalls(g));
    this.over = this.bake(W, H, (g) => this.paintRail(g));
  }
  /** Weniger Pixel für langsame Rechner */
  relax() { this.quality *= 0.8; this.resize(this.css); }

  // ---------- Vorzeichnen ----------
  bake(w, h, paint) {
    const pw = Math.max(1, Math.ceil(w * this.s)), ph = Math.max(1, Math.ceil(h * this.s));
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(pw, ph) : Object.assign(document.createElement('canvas'), { width: pw, height: ph });
    const g = c.getContext('2d');
    g.scale(this.s, this.s);
    paint(g);
    return c.transferToImageBitmap ? c.transferToImageBitmap() : c;
  }
  sprite(key, size, paint) {
    let s = this.sprites.get(key);
    if (!s) this.sprites.set(key, s = this.bake(size, size, (g) => { g.translate(size / 2, size / 2); paint(g); }));
    return s;
  }
  glow(color, r) {
    return this.sprite(`glow${color}${r}`, r * 2, (g) => {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
      f.addColorStop(0, rgba(color, 0.85)); f.addColorStop(0.25, rgba(color, 0.36)); f.addColorStop(0.6, rgba(color, 0.09)); f.addColorStop(1, rgba(color, 0));
      g.fillStyle = f;
      g.fillRect(-r, -r, r * 2, r * 2);
    });
  }
  /** Mittig und auf ganze Bildpunkte gerundet kopieren */
  stamp(img, x, y, alpha = 1) {
    if (alpha <= 0.01) return;
    const { g, s } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = Math.min(1, alpha);
    g.drawImage(img, Math.round(x * s - img.width / 2), Math.round(y * s - img.height / 2));
    g.globalAlpha = 1;
    g.setTransform(s, 0, 0, s, 0, 0);
  }
  light(color, r, x, y, alpha) {
    this.g.globalCompositeOperation = 'lighter';
    this.stamp(this.glow(color, r), x, y, alpha);
    this.g.globalCompositeOperation = 'source-over';
  }

  paintFloor(g) {
    const random = seeded(4711);
    g.fillStyle = '#05060c';
    g.fillRect(0, 0, W, H);
    g.save();
    g.beginPath(); field(g); g.clip();
    const base = g.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#111830'); base.addColorStop(0.5, '#0a0e1c'); base.addColorStop(1, '#070910');
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    const haze = (x, y, r, color, a) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, rgba(color, a)); f.addColorStop(1, rgba(color, 0)); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); };
    haze(265, 235, 260, '#7a2ea8', 0.3);
    haze(110, 480, 230, '#1c6fa8', 0.22);
    haze(400, 700, 230, '#a83a4e', 0.13);
    for (let i = 0; i < 230; i++) {
      g.fillStyle = `rgba(220,232,255,${0.12 + random() ** 4 * 0.75})`;
      const r = 0.4 + random() ** 3 * 1.1;
      g.beginPath(); g.arc(random() * W, random() * H, r, 0, TAU); g.fill();
    }
    // Schliffkanten im Obsidian
    for (let i = 0; i < 9; i++) {
      const x = random() * 480, y = 80 + random() * 820, w = 90 + random() * 150;
      const f = g.createLinearGradient(x, y, x + w, y + w * 0.7);
      f.addColorStop(0, 'rgba(170,200,255,.045)'); f.addColorStop(1, 'rgba(170,200,255,0)');
      g.fillStyle = f;
      g.beginPath(); trace(g, [[x, y], [x + w, y + 14 + random() * 40], [x + w * 0.55, y + w * 0.75]], true); g.fill();
    }

    // Planet mit Lichtsichel, darauf steht später der Rang
    const { x, y, r } = PLANET;
    haze(x - 26, y - 34, r * 1.9, '#3b7bd6', 0.24);
    const body = g.createRadialGradient(x - 30, y - 38, 8, x, y, r);
    body.addColorStop(0, '#2a4673'); body.addColorStop(0.5, '#121c36'); body.addColorStop(1, '#070a14');
    g.fillStyle = body;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.save();
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
    g.strokeStyle = 'rgba(130,190,255,.09)';
    for (let i = -4; i < 5; i++) { g.lineWidth = 3 + (i & 1) * 5; g.beginPath(); g.ellipse(x, y + i * 19, r * 1.25, 13, -0.24, 0, TAU); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(150,215,255,.75)';
    g.lineWidth = 1.6;
    g.beginPath(); g.arc(x, y, r - 0.8, Math.PI * 0.86, Math.PI * 1.7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.1)';
    g.lineWidth = 5;
    g.beginPath(); g.arc(x, y, r + 13, 0, TAU); g.stroke();

    // Fahrspuren der drei Schüsse
    const lane = (pts, color) => { g.strokeStyle = rgba(color, 0.12); g.lineWidth = 20; g.lineCap = 'round'; g.beginPath(); g.moveTo(...pts[0]); g.quadraticCurveTo(...pts[1], ...pts[2]); g.stroke(); };
    lane([[120, 492], [44, 390], [41, 300]], CYAN);
    lane([[370, 508], [392, 460], [404, 425]], CYAN);
    g.fillStyle = 'rgba(255,255,255,.035)';
    g.fillRect(LANE.left, 270, LANE.right - LANE.left, H);
    // Markierungen der Abschussbahn
    for (let i = 0; i < 7; i++) { g.strokeStyle = rgba(CYAN, 0.1 + i * 0.03); g.lineWidth = 2; g.beginPath(); trace(g, [[489, 800 - i * 70], [499, 790 - i * 70], [509, 800 - i * 70]]); g.stroke(); }

    // Unbeleuchtete Einsätze
    const dark = (px, py, rr, color) => { g.fillStyle = 'rgba(3,5,10,.8)'; g.strokeStyle = rgba(color, 0.4); g.lineWidth = 1.2; g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill(); g.stroke(); };
    this.lamps().forEach((l) => dark(l.x, l.y, l.r, l.color));
    for (const a of this.arrows()) { g.fillStyle = 'rgba(3,5,10,.8)'; g.strokeStyle = rgba(a.color, 0.4); g.lineWidth = 1.2; g.beginPath(); trace(g, this.arrow(a), true); g.fill(); g.stroke(); }
    // Weiche Schlagschatten der Wände
    g.shadowColor = 'rgba(0,0,0,.85)';
    g.shadowBlur = 11 * this.s;
    g.shadowOffsetY = 7 * this.s;
    g.strokeStyle = '#05070d';
    g.lineCap = g.lineJoin = 'round';
    this.eachWall((path, r) => { g.lineWidth = r * 2 + 2; g.beginPath(); path(g); g.stroke(); });
    for (const b of BUMPERS) { g.beginPath(); g.arc(b.x, b.y + 4, b.r, 0, TAU); g.fillStyle = '#05070d'; g.fill(); }
    g.restore();
  }

  lamps() {
    return [
      ...TARGETS.map((t, i) => ({ kind: 'target', i, x: t.side === 'drop' ? 108 : 2 * MID - 108, y: t.y, r: 6.5, color: AMBER })),
      ...RANKS.map((_, i) => { const a = Math.PI * (0.83 - i * 0.165); return { kind: 'rank', i, x: PLANET.x + Math.cos(a) * 118, y: PLANET.y + Math.sin(a) * 118, r: 8, color: CYAN }; }),
      ...ROLLOVERS.map((p, i) => ({ kind: 'roll', i, x: p.x, y: p.y, r: 6.5, color: CYAN })),
      ...LANES.map((p, i) => ({ kind: 'lane', i, x: p.x, y: p.y, r: 5.5, color: p.kind === 'in' ? CYAN : MAGENTA })),
      { kind: 'saver', i: 0, x: MID, y: 916, r: 9, color: AMBER },
    ];
  }
  arrows() {
    return [
      { lamp: 'loop', x: 113, y: 474, a: -2.05, color: CYAN }, { lamp: 'loop', x: 385, y: 466, a: -1.21, color: CYAN },
      { lamp: 'drop', x: 136, y: 560, a: Math.PI, color: AMBER }, { lamp: 'stand', x: 2 * MID - 136, y: 560, a: 0, color: AMBER },
      { lamp: 'bumper', x: 262, y: 398, a: -Math.PI / 2, color: MAGENTA },
    ];
  }
  arrow({ x, y, a }) {
    const c = Math.cos(a), s = Math.sin(a);
    return [[13, 0], [-7, -9], [-3, 0], [-7, 9]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
  }

  /** Alle Wände als Pfade, mit halber Dicke und Leuchtfarbe */
  eachWall(each) {
    WALLS.forEach((w, i) => each((g) => trace(g, w.pts), w.r, i === 2 ? '#7f9dff' : CYAN));
    for (const a of ARCS) each((g) => { g.moveTo(a.x + Math.cos(a.a0) * a.R, a.y + Math.sin(a.a0) * a.R); g.arc(a.x, a.y, a.R, a.a0, a.a1); }, a.r, CYAN);
    for (const p of POSTS) each((g) => { g.moveTo(p.x, p.y0); g.lineTo(p.x, p.y1); }, p.r, WHITE);
    each((g) => trace(g, RAMP.wall.pts), RAMP.wall.r, CYAN);
    for (const s of SLINGS) each((g) => trace(g, [s.a, s.b, s.c], true), s.r, MAGENTA);
  }

  paintWalls(g) {
    g.lineCap = g.lineJoin = 'round';
    // Rahmen aus Obsidianglas außerhalb des Spielfelds, zwei Bögen als Schliff
    g.save();
    g.translate(0, -LIFT);
    g.beginPath(); g.rect(-5, -5, W + 10, H + 30); field(g);
    const slab = g.createLinearGradient(0, 0, W, 420);
    slab.addColorStop(0, '#1b2338'); slab.addColorStop(0.35, '#0c101d'); slab.addColorStop(0.7, '#0a0d18'); slab.addColorStop(1, '#1a1430');
    g.fillStyle = slab;
    g.fill('evenodd');
    g.lineWidth = 1;
    for (const k of [14, 22]) { g.strokeStyle = `rgba(190,215,255,${0.2 - k * 0.006})`; g.beginPath(); g.arc(ARCH.x, ARCH.y, ARCH.outer + k, -Math.PI * 0.86, -Math.PI * 0.14); g.stroke(); }
    g.restore();

    // Glaskörper: Füße, Flanke, Oberkante
    const glass = (pts, color) => {
      g.beginPath(); trace(g, pts.map(([x, y]) => [x, y - LIFT]), true);
      const ys = pts.map((p) => p[1]), f = g.createLinearGradient(0, Math.min(...ys) - LIFT, 0, Math.max(...ys));
      f.addColorStop(0, rgba(color, 0.34)); f.addColorStop(0.5, rgba(color, 0.09)); f.addColorStop(1, 'rgba(8,11,20,.72)');
      g.fillStyle = 'rgba(8,11,20,.86)'; g.fill();
      g.fillStyle = f; g.fill();
    };
    this.eachWall((path, r, color) => {
      for (let k = 2; k >= -LIFT + 1; k--) {
        const t = (2 - k) / (LIFT + 1);
        g.strokeStyle = `rgb(${10 + 16 * t},${14 + 26 * t},${26 + 44 * t})`;
        g.lineWidth = r * 2;
        g.save(); g.translate(0, k); g.beginPath(); path(g); g.stroke(); g.restore();
      }
    });
    for (const s of SLINGS) glass([s.a, s.b, s.c], MAGENTA);
    glass(RAMP.wall.pts, CYAN);
    this.eachWall((path, r, color) => {
      g.save();
      g.translate(0, -LIFT);
      g.strokeStyle = rgba(color, 0.22); g.lineWidth = r * 2 + 2; g.beginPath(); path(g); g.stroke();
      g.shadowColor = color; g.shadowBlur = 9 * this.s;
      g.strokeStyle = color; g.lineWidth = 1.7; g.beginPath(); path(g); g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 0.6; g.beginPath(); path(g); g.stroke();
      g.restore();
    });

    // Blenden unten, unter denen die verlorene Kugel verschwindet
    for (const m of [1, -1]) {
      const X = (x) => (m > 0 ? x : 2 * MID - x), pts = [[20, 884], [66, 884], [150, 914], [204, 962], [20, 962]].map(([x, y]) => [X(x), y]);
      g.beginPath(); trace(g, pts, true);
      const f = g.createLinearGradient(0, 880, 0, 960);
      f.addColorStop(0, '#1c2540'); f.addColorStop(1, '#090c16');
      g.fillStyle = f; g.fill();
      g.strokeStyle = CYAN; g.lineWidth = 1.5; g.shadowColor = CYAN; g.shadowBlur = 8 * this.s;
      g.beginPath(); trace(g, pts.slice(0, 4)); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(225,238,255,.8)';
      g.font = `800 21px ${DISPLAY}`;
      g.textAlign = 'center';
      g.fillText(m > 0 ? 'OBSIDIAN' : 'CADET', X(m > 0 ? 86 : 78), 940);
    }
  }

  /** Glasschiene der Rampe: zwei Drähte, dazwischen ein Hauch Glas */
  paintRail(g) {
    const pts = RAIL.pts.slice(7).map(([x, y]) => [x, y - LIFT * 1.5]);
    g.lineCap = 'butt'; g.lineJoin = 'round';
    const offset = (d) => pts.map(([x, y], i) => { const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay); return [x - (by - ay) / l * d, y + (bx - ax) / l * d]; });
    g.strokeStyle = 'rgba(120,205,255,.07)'; g.lineWidth = 22; g.beginPath(); trace(g, pts); g.stroke();
    for (const d of [-11, 11]) {
      const side = offset(d);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3;
      g.save(); g.translate(3, 12); g.beginPath(); trace(g, side); g.stroke(); g.restore();
      g.strokeStyle = rgba(CYAN, 0.2); g.lineWidth = 5; g.beginPath(); trace(g, side); g.stroke();
      g.strokeStyle = '#bff3ff'; g.lineWidth = 1.5; g.beginPath(); trace(g, side); g.stroke();
    }
    const a = offset(-11), b = offset(11);
    g.strokeStyle = 'rgba(150,225,255,.4)'; g.lineWidth = 1.2;
    for (let i = 14; i < pts.length; i += 15) { g.beginPath(); g.moveTo(...a[i]); g.lineTo(...b[i]); g.stroke(); }
  }

  // ---------- Reaktionen ----------
  jolt(n) { if (!this.calm) this.shake = Math.min(9, Math.max(this.shake, n)); }
  blaze(color, t = 0.5) { this.bright = { color, t, life: t }; }
  reset() { this.fx.clear(); this.shake = 0; this.bright.t = 0; }

  // ---------- Ein Bild ----------
  draw(game, dt) {
    const { g, s, fx } = this;
    this.time += dt;
    fx.update(dt);
    for (const list of [this.pop, this.slap, this.flap]) list.forEach((v, i) => { list[i] = Math.max(0, v - dt * 4.5); });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.drawImage(this.floor, 0, 0);
    g.setTransform(s, 0, 0, s, 0, 0);

    // Sanft atmender Hintergrund, im Multiball schneller und in Magenta
    const breath = 0.5 + 0.5 * Math.sin(this.time * (game.multi ? 5 : 1.1));
    this.light(game.multi ? MAGENTA : '#5a7dff', 230, 262, 250, 0.1 + 0.13 * breath);
    this.light(game.multi ? AMBER : '#2f9fd0', 230, PLANET.x, PLANET.y + 40, 0.08 + 0.1 * (1 - breath));

    this.drawLamps(game);
    for (const f of fx.flashes) this.light(f.color, FLASH[f.size], f.x, f.y, (1 - f.t / f.life) ** 1.5 * 0.8);
    this.drawPlanet(game);
    this.drawTargets(game);
    this.drawGates(game);

    const balls = game.balls.map((b) => ({ b, ...game.place(b) }));
    for (const p of balls) this.trail(p, dt, game);
    const low = balls.filter((p) => !p.b.rail);
    for (const p of low) this.stamp(this.shade(), p.x + 3, p.y + 5);
    // Bumper stehen hoch: Kugeln dahinter zuerst, davor danach
    const near = (p) => BUMPERS.some((c) => Math.abs(p.x - c.x) < 45 && p.y > c.y && p.y - c.y < 50);
    for (const p of low) if (!near(p)) this.chrome(p);
    this.drawBumpers(game);
    for (const p of low) if (near(p)) this.chrome(p);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.walls, 0, 0);
    g.setTransform(s, 0, 0, s, 0, 0);
    this.drawSlings();
    this.drawFlippers(game);
    this.drawPlunger(game);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.over, 0, 0);
    g.setTransform(s, 0, 0, s, 0, 0);
    for (const p of balls) if (p.b.rail) this.chrome({ x: p.x, y: p.y - LIFT * 1.5 });
    this.drawFx();
    this.drawTable(dt);
  }

  drawLamps(game) {
    const { g } = this, blink = Math.sin(this.time * 7) > -0.2, wants = game.mission.lamp, moving = !game.over;
    const lit = (l) => {
      if (l.kind === 'target') return game.multi ? Math.floor(this.time * 9 + l.i) % 3 === 0 : game.lit[l.i];
      if (l.kind === 'rank') return l.i <= game.rank;
      if (l.kind === 'roll') return game.roll[l.i];
      if (l.kind === 'saver') return game.saver > 0 && (game.saver > 3 || blink);
      return LANES[l.i].kind === 'in' || false;
    };
    for (const l of this.lamps()) {
      if (!lit(l)) continue;
      this.light(l.color, 24, l.x, l.y, 0.75);
      g.fillStyle = l.color; g.beginPath(); g.arc(l.x, l.y, l.r - 1.2, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(l.x - 1, l.y - 1.4, l.r * 0.42, 0, TAU); g.fill();
    }
    for (const a of this.arrows()) {
      const on = wants === a.lamp || (wants === 'targets' && (a.lamp === 'drop' || a.lamp === 'stand')) || (game.multi && a.lamp === 'loop');
      if (!on || !blink || !moving) continue;
      this.light(a.color, 34, a.x, a.y, 0.7);
      g.fillStyle = a.color; g.beginPath(); trace(g, this.arrow(a), true); g.fill();
    }
  }

  /** Rang auf dem Planeten, der Ring darum zeigt den Fortschritt im Auftrag */
  drawPlanet(game) {
    const { g } = this, { x, y, r } = PLANET, part = game.progress / game.mission.goal;
    if (part > 0) {
      g.lineCap = 'round';
      for (const [w, a] of [[10, 0.22], [4, 1]]) { g.strokeStyle = rgba(AMBER, a); g.lineWidth = w; g.beginPath(); g.arc(x, y, r + 13, -Math.PI / 2, -Math.PI / 2 + TAU * part); g.stroke(); }
    }
    this.stamp(this.sprite(`rank${game.rank}`, 160, (t) => {
      const name = RANKS[game.rank].toUpperCase();
      t.textAlign = 'center';
      t.textBaseline = 'middle';
      t.font = `800 36px ${DISPLAY}`;
      const k = Math.min(1, 128 / t.measureText(name).width);
      t.scale(k, k);
      t.shadowColor = CYAN; t.shadowBlur = 12 * this.s;
      t.fillStyle = WHITE;
      t.fillText(name, 0, 0);
    }), x, y);
  }

  drawTargets(game) {
    const { g } = this;
    g.lineCap = 'round';
    for (const t of game.physics.targets) {
      if (t.down) { g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 4; g.beginPath(); g.moveTo(t.x, t.y - t.half + 2); g.lineTo(t.x, t.y + t.half - 2); g.stroke(); continue; }
      const line = (dy, w, color) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(t.x, t.y - t.half + 2 + dy); g.lineTo(t.x, t.y + t.half - 2 + dy); g.stroke(); };
      line(1, 6, '#3a2508'); line(-LIFT / 2, 6, '#7a4d10'); line(-LIFT, 9, rgba(AMBER, 0.25)); line(-LIFT, 5, AMBER); line(-LIFT, 1.6, '#fff3d8');
    }
  }

  drawGates(game) {
    const { g } = this;
    GATES.forEach((o, i) => {
      const k = this.flap[i], mx = (o.bx - o.ax), my = (o.by - o.ay);
      const draw = (w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(o.bx, o.by - LIFT); g.lineTo(o.bx - mx * (1 - k * 0.35) + o.nx * k * 26, o.by - my * (1 - k * 0.35) - LIFT + o.ny * k * 26); g.stroke(); };
      draw(5, rgba(AMBER, 0.25)); draw(2, AMBER);
    });
    // Spinner: dreht sich um die Querachse, sichtbar ist nur seine wechselnde Höhe
    const h = 11 * Math.cos(game.spin * Math.PI);
    g.fillStyle = h > 0 ? rgba(CYAN, 0.75) : rgba(MAGENTA, 0.75);
    g.fillRect(SPINNER.x - 15, SPINNER.y - Math.abs(h), 30, Math.abs(h) * 2 + 1);
    g.strokeStyle = WHITE; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(SPINNER.x - SPINNER.half, SPINNER.y); g.lineTo(SPINNER.x + SPINNER.half, SPINNER.y); g.stroke();
  }

  shade() {
    return this.sprite('shade', 40, (g) => { const f = g.createRadialGradient(0, 0, 3, 0, 0, 15); f.addColorStop(0, 'rgba(0,0,0,.75)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(-20, -20, 40, 40); });
  }
  chrome({ x, y }) {
    this.stamp(this.sprite('ball', BALL * 2 + 4, (g) => {
      const r = BALL;
      g.save();
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
      // Chrom: heller Himmel, harter dunkler Horizont, Widerschein vom Boden
      const f = g.createLinearGradient(-2, -r, 2, r);
      [[0, '#ffffff'], [0.3, '#c9d6ea'], [0.47, '#7d8ca8'], [0.52, '#1a2133'], [0.68, '#46557a'], [0.88, '#a9c4e6'], [1, '#5f7699']].forEach((c) => f.addColorStop(...c));
      g.fillStyle = f; g.fillRect(-r, -r, 2 * r, 2 * r);
      const rim = g.createRadialGradient(-2.5, -3, r * 0.45, 0, 0, r);
      rim.addColorStop(0, 'rgba(8,12,24,0)'); rim.addColorStop(1, 'rgba(8,12,24,.7)');
      g.fillStyle = rim; g.fillRect(-r, -r, 2 * r, 2 * r);
      g.fillStyle = 'rgba(79,227,255,.35)'; g.beginPath(); g.ellipse(1, r * 0.66, r * 0.6, 1.9, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-3.4, -4.6, 3.1, 2, -0.6, 0, TAU); g.fill();
      g.restore();
    }), x, y);
  }

  trail(p, dt, game) {
    const { g } = this, up = p.b.rail ? LIFT * 1.5 : 0;
    let t = this.trails.get(p.b);
    if (!t) this.trails.set(p.b, t = []);
    if (dt) t.unshift({ x: p.x, y: p.y - up, at: this.time });
    while (t.length && this.time - t.at(-1).at > 0.17) t.pop();
    const heat = Math.min(1, Math.max(0, (Math.hypot(p.b.vx, p.b.vy) - 380) / 900));
    if (!heat || t.length < 2) return;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'butt'; // runde Enden würden sich überlappen und als Perlenkette aufleuchten
    for (let i = 1; i < t.length; i++) {
      const k = 1 - (this.time - t[i].at) / 0.17;
      g.strokeStyle = rgba(game.multi ? '#ff7ac4' : CYAN, (k * k * heat * 0.55).toFixed(3));
      g.lineWidth = 2 + k * BALL * 1.35;
      g.beginPath(); g.moveTo(t[i - 1].x, t[i - 1].y); g.lineTo(t[i].x, t[i].y); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    this.light(CYAN, 34, p.x, p.y - up, heat * 0.5);
  }

  drawBumpers(game) {
    const { g } = this, color = POWER[game.power];
    BUMPERS.forEach((b, i) => {
      const k = this.pop[i], size = b.r * 2 + 30;
      this.light(color, 74, b.x, b.y, 0.32 + 0.68 * k);
      this.stamp(this.sprite(`bumper${color}`, size, (t) => {
        const r = b.r, disc = (y, rr) => { t.beginPath(); t.arc(0, y, rr, 0, TAU); };
        for (let q = 5; q > -LIFT; q--) { disc(q, r - 1); const v = (5 - q) / 13; t.fillStyle = `rgb(${18 + 30 * v},${16 + 18 * v},${34 + 40 * v})`; t.fill(); }
        const top = t.createRadialGradient(-8, -LIFT - 10, 2, 0, -LIFT, r);
        top.addColorStop(0, '#39466e'); top.addColorStop(0.55, '#121730'); top.addColorStop(1, '#090c18');
        disc(-LIFT, r); t.fillStyle = top; t.fill();
        t.shadowColor = color; t.shadowBlur = 11 * this.s;
        t.strokeStyle = color; t.lineWidth = 3; disc(-LIFT, r - 2); t.stroke();
        t.lineWidth = 1.8; disc(-LIFT, r * 0.56); t.stroke();
        // Kompassrose in der Mitte
        t.fillStyle = color;
        t.beginPath();
        for (let q = 0; q < 8; q++) { const a = q * TAU / 8 - Math.PI / 2, rr = q % 2 ? 3 : 11; t.lineTo(Math.cos(a) * rr, Math.sin(a) * rr - LIFT); }
        t.closePath(); t.fill();
        t.shadowBlur = 0;
        t.strokeStyle = 'rgba(255,255,255,.6)'; t.lineWidth = 1.6; t.lineCap = 'round';
        t.beginPath(); t.arc(0, -LIFT, r * 0.79, -2.7, -1.6); t.stroke();
      }), b.x, b.y);
      if (k <= 0) return;
      g.globalAlpha = k;
      g.fillStyle = WHITE; g.beginPath(); g.arc(b.x, b.y - LIFT, b.r * 0.56, 0, TAU); g.fill();
      g.strokeStyle = WHITE; g.lineWidth = 3.4; g.beginPath(); g.arc(b.x, b.y - LIFT, b.r - 2 + (1 - k) * 5, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    });
  }

  drawSlings() {
    const { g } = this;
    SLINGS.forEach((o, i) => {
      const k = this.slap[i];
      if (k <= 0) return;
      const out = (i ? -1 : 1) * k * 11, mx = (o.a[0] + o.c[0]) / 2 + out, my = (o.a[1] + o.c[1]) / 2 - k * 6 - LIFT;
      g.globalAlpha = k;
      g.fillStyle = rgba(MAGENTA, 0.45); g.beginPath(); trace(g, [o.a, o.b, o.c].map(([x, y]) => [x, y - LIFT]), true); g.fill();
      g.strokeStyle = WHITE; g.lineWidth = 3; g.beginPath(); g.moveTo(o.a[0], o.a[1] - LIFT); g.quadraticCurveTo(mx, my, o.c[0], o.c[1] - LIFT); g.stroke();
      g.globalAlpha = 1;
    });
  }

  drawFlippers(game) {
    const { g } = this, { length: L, base, tip } = FLIPPER, lean = Math.asin((base - tip) / L);
    const shape = () => { g.beginPath(); g.arc(0, 0, base, Math.PI / 2 + lean, -Math.PI / 2 - lean); g.arc(L, 0, tip, -Math.PI / 2 - lean, Math.PI / 2 + lean); g.closePath(); };
    for (const f of game.physics.flippers) {
      const color = game.tilt ? '#5b6478' : f.on ? '#ff8fd0' : MAGENTA;
      const pose = (dy) => { g.save(); g.translate(f.x, f.y + dy); g.scale(-f.side, 1); g.rotate(f.angle); };
      pose(5); shape(); g.fillStyle = 'rgba(0,0,0,.55)'; g.fill(); g.restore();
      for (let k = 1; k >= -LIFT + 2; k -= 2) { pose(k); shape(); g.fillStyle = `rgb(${34 - k * 2},${14 - k},${36 - k * 3})`; g.fill(); g.restore(); }
      pose(-LIFT);
      shape();
      g.fillStyle = '#120d1e'; g.fill();
      g.strokeStyle = rgba(color, 0.3); g.lineWidth = 6; g.stroke();
      g.strokeStyle = color; g.lineWidth = 2; g.stroke();
      // Lichtkante im Glas und Gelenk
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(6, -base * 0.5); g.lineTo(L - 6, -tip * 0.4); g.stroke();
      g.fillStyle = color; g.beginPath(); g.arc(0, 0, 4.4, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 1.8, 0, TAU); g.fill();
      g.restore();
    }
  }

  /** Kolben mit Feder, links daneben die Energie in zwölf Stufen */
  drawPlunger(game) {
    const { g } = this, pull = game.charge * 34, top = LANE.rest + BALL + 2 + pull;
    g.strokeStyle = '#8fa6cc'; g.lineWidth = 2; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i <= 12; i++) g.lineTo(LANE.x + (i % 2 ? 9 : -9), top + 8 + (H - top - 6) * i / 12);
    g.stroke();
    g.fillStyle = '#22304f'; g.fillRect(LANE.x - 13, top, 26, 8);
    g.fillStyle = CYAN; g.fillRect(LANE.x - 13, top, 26, 2);
    if (!game.charge) return;
    const steps = Math.ceil(game.charge * 12), full = game.charge >= 1 && Math.sin(this.time * 30) > 0;
    for (let i = 0; i < 12; i++) {
      const c = i < 5 ? CYAN : i < 9 ? AMBER : MAGENTA;
      g.fillStyle = i < steps ? (full ? WHITE : c) : 'rgba(255,255,255,.08)';
      g.fillRect(LANE.left + 6, 842 - i * 15, 5, 11);
      g.fillRect(LANE.right - 11, 842 - i * 15, 5, 11);
    }
    this.light(steps > 9 ? MAGENTA : steps > 5 ? AMBER : CYAN, 60, LANE.x, LANE.rest, game.charge * 0.8);
  }

  drawFx() {
    const { g, fx } = this;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const p of fx.sparks) {
      g.globalAlpha = 1 - p.t / p.life;
      g.strokeStyle = p.color; g.lineWidth = 1.9;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022); g.stroke();
    }
    for (const r of fx.rings) {
      const k = r.t / r.life;
      g.globalAlpha = (1 - k) ** 1.4;
      g.strokeStyle = r.color; g.lineWidth = 1 + 4 * (1 - k);
      g.beginPath(); g.arc(r.x, r.y, r.from + (r.to - r.from) * (1 - (1 - k) ** 3), 0, TAU); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    g.textAlign = 'center';
    for (const t of fx.texts) {
      const k = t.t / t.life;
      g.globalAlpha = Math.min(1, (1 - k) * 2.2);
      g.font = `800 ${t.big ? 34 : 19}px ${DISPLAY}`;
      const y = t.y - 16 - 34 * (1 - (1 - k) ** 2), half = g.measureText(t.text).width / 2, x = Math.max(24 + half, Math.min(474 - half, t.x));
      g.lineWidth = 4; g.strokeStyle = 'rgba(5,7,14,.85)'; g.lineJoin = 'round'; g.strokeText(t.text, x, y);
      g.fillStyle = t.big ? AMBER : WHITE; g.fillText(t.text, x, y);
    }
    g.globalAlpha = 1;
  }

  /** Neonblitz über alles und Rütteln in ganzen Bildpunkten */
  drawTable(dt) {
    const { g, bright } = this;
    if (bright.t > 0) {
      g.globalAlpha = (bright.t / bright.life) ** 2 * (this.calm ? 0.15 : 0.55);
      g.fillStyle = bright.color; g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      bright.t -= dt;
    }
    const n = this.shake;
    this.shake = n < 0.6 ? 0 : n * Math.exp(-9 * dt);
    const to = n ? `translate(${Math.round((Math.random() - 0.5) * 2 * n)}px, ${Math.round((Math.random() - 0.5) * 2 * n)}px)` : '';
    if (to !== this.moved) { this.canvas.style.transform = to; this.moved = to; }
  }
}
