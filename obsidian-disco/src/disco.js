// Die Discokugel: facettierte Kugel, Kategorie-Rad und Timer-Ring auf einem Canvas.
// Das Rad kommt immer auf dem Feld zum Stehen, das der Host ausgelost hat, so sehen
// alle Handys dasselbe.
import { SPIN_MS } from './game.js';

const TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const RED = rgb('#ff4a26'), AMBER = rgb('#ffb43d'), CYAN = rgb('#35d6f0'), WHITE = [255, 250, 244];

// Bremst weich aus: schneller Start, langes Ausrollen
const ease = (t) => 1 - (1 - t) ** 3.4;

// ---------- Spiegelkacheln der Kugel, einmal berechnet ----------
const TILES = [];
{
  const bands = 15;
  // Fester Zufall, damit die Kugel auf jedem Gerät gleich funkelt
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let b = 0; b < bands; b++) {
    const la0 = -Math.PI / 2 + (b / bands) * Math.PI, la1 = la0 + Math.PI / bands, la = (la0 + la1) / 2;
    const n = Math.max(5, Math.round(Math.cos(la) * bands * 2));
    for (let i = 0; i < n; i++) {
      const g = 0.05; // Fuge
      TILES.push({
        la: la + (rnd() - 0.5) * 0.16, lo: ((i + 0.5) / n) * TAU + (rnd() - 0.5) * 0.2,
        a0: ((i + g) / n) * TAU, a1: ((i + 1 - g) / n) * TAU, l0: la0 + g * 0.2, l1: la1 - g * 0.2, tint: rnd(),
      });
    }
  }
}
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
// Halbvektoren zwischen Lichtquelle und Betrachter
const LIGHTS = [
  { h: norm([-0.55, -0.5, 1]), c: WHITE, p: 26, s: 1.1 },
  { h: norm([-0.95, 0.15, 0.75]), c: RED, p: 7, s: 0.9 },
  { h: norm([0.95, 0.2, 0.7]), c: CYAN, p: 7, s: 0.8 },
  { h: norm([0.2, 0.95, 0.8]), c: AMBER, p: 9, s: 0.7 },
];

export class Disco {
  /** onClick(tempo) bei jedem Stift, onLand() wenn das Rad steht */
  constructor(canvas, { onClick = () => {}, onLand = () => {} } = {}) {
    Object.assign(this, { canvas, onClick, onLand });
    this.ctx = canvas.getContext('2d');
    this.segments = [];
    this.angle = 0;
    this.ball = 0;
    this.glow = 0;
    this.timer = null; // { frac(), hot }
    this.spinning = null;
    this.lit = -1;
    this.last = 0;
    new ResizeObserver(() => this.#size()).observe(canvas);
    document.addEventListener('visibilitychange', () => this.#run());
  }

  /** segments: [{ wheel, color }], leer = nur Kugel */
  setWheel(segments) {
    const key = segments.map((s) => s.wheel + s.color).join();
    if (key === this.wheelKey) return;
    this.wheelKey = key;
    this.segments = segments;
    this.spinning = null;
    this.lit = -1;
    this.wheel = null;
    this.draw();
  }
  setTimer(timer) { this.timer = timer; }

  /** age: wie lange die Drehung beim Host schon läuft */
  spin(seg, age = 0) {
    const n = this.segments.length;
    if (!n) return;
    // Feld liegt mittig unter dem Zeiger, kleine Abweichung wirkt echter
    const off = (((seg * 7919) % 100) / 100 - 0.5) * 0.5;
    const to = -((seg + 0.5 + off) / n) * TAU;
    const from = this.angle % TAU;
    const ms = calm.matches ? 500 : SPIN_MS;
    const turns = calm.matches ? 0 : 5;
    this.lit = -1;
    this.glow = 0;
    this.spinning = { from, by: ((((to - from) % TAU) + TAU) % TAU) + turns * TAU, seg, ms, start: performance.now() - age };
    if (age > ms) this.#land(true);
    this.#run();
  }
  /** Zurück auf Anfang, kein Feld leuchtet */
  clear() {
    this.spinning = null;
    this.lit = -1;
    this.glow = 0;
    this.#run();
  }
  #land(silent) {
    const s = this.spinning;
    this.angle = (s.from + s.by) % TAU;
    this.lit = s.seg;
    this.spinning = null;
    if (silent) this.glow = 1;
    this.onLand(!!silent);
  }

  #size() {
    const w = this.canvas.clientWidth;
    if (!w) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.dpr = dpr;
    this.r = (w / 2) * dpr;
    this.canvas.width = this.canvas.height = Math.round(w * dpr);
    this.wheel = null;
    this.draw();
    this.#run();
  }
  get visible() { return !document.hidden && this.canvas.clientWidth > 0; }
  #run() {
    if (this.frame || !this.visible) return;
    this.last = performance.now();
    const loop = (now) => {
      this.frame = 0;
      if (!this.visible) return;
      this.frame = requestAnimationFrame(loop);
      // Im Leerlauf reicht halbe Bildrate, das schont den Akku.
      if (!this.spinning && now - this.last < 30) return;
      this.#step(now, Math.min(60, now - this.last) / 1000);
      this.last = now;
      this.draw();
    };
    this.frame = requestAnimationFrame(loop);
  }
  #step(now, dt) {
    let speed = 0.16;
    const s = this.spinning;
    if (s) {
      const t = Math.min(1, (now - s.start) / s.ms), old = this.angle;
      this.angle = s.from + s.by * ease(t);
      speed = 0.3 + 7 * (1 - t) ** 2;
      const n = this.segments.length, step = TAU / n / 2; // Stifte an jeder Kante und in der Mitte
      if (Math.floor(old / step) !== Math.floor(this.angle / step) && now - (this.clicked ?? 0) > 28) {
        this.clicked = now;
        this.kick = 1;
        this.onClick(Math.min(1, (1 - t) * 1.3));
      }
      if (t === 1) this.#land(false);
    } else if (this.lit >= 0) this.glow = Math.min(1, this.glow + dt * 3);
    this.kick = Math.max(0, (this.kick ?? 0) - dt * 9);
    if (!calm.matches) this.ball += dt * speed;
  }

  // ---------- Zeichnen ----------
  draw() {
    const { ctx, r } = this;
    if (!r) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, r * 2, r * 2);
    ctx.translate(r, r);
    const wheel = this.segments.length > 0;
    if (wheel) this.#drawWheel();
    this.#drawBall(r * (wheel ? 0.53 : 0.74));
    this.#drawTimer();
    if (wheel) this.#drawPointer();
  }

  #sector(c, from, to, r0, r1) {
    c.beginPath();
    c.arc(0, 0, r1, from, to);
    c.arc(0, 0, r0, to, from, true);
    c.closePath();
  }
  #drawWheel() {
    const { r, ctx, segments } = this, n = segments.length, w = TAU / n, r0 = r * 0.575, r1 = r * 0.865;
    if (!this.wheel) {
      const cv = this.wheel = document.createElement('canvas');
      cv.width = cv.height = r * 2;
      const c = cv.getContext('2d');
      c.translate(r, r);
      segments.forEach((s, i) => {
        const col = rgb(s.color), a = -Math.PI / 2 + i * w, gap = 0.018;
        this.#sector(c, a + gap, a + w - gap, r0, r1);
        const g = c.createRadialGradient(0, 0, r0, 0, 0, r1);
        g.addColorStop(0, rgba(col, 0.1));
        g.addColorStop(0.7, rgba(col, 0.24));
        g.addColorStop(1, rgba(col, 0.5));
        c.fillStyle = '#0d0e12';
        c.fill();
        c.fillStyle = g;
        c.fill();
        c.lineWidth = r * 0.03; c.strokeStyle = rgba(col, 0.13); c.stroke();
        c.lineWidth = r * 0.009; c.strokeStyle = rgba(col, 0.95); c.stroke();
        // Glanzkante
        c.beginPath(); c.arc(0, 0, r1 - r * 0.02, a + gap * 2.5, a + w - gap * 2.5);
        c.lineWidth = r * 0.006; c.strokeStyle = 'rgba(255,255,255,.4)'; c.stroke();
        if (r / this.dpr > 100) this.#curved(c, s.wheel, a + w / 2, r * 0.715, w * 0.84);
        // Stifte
        for (const p of [a, a + w / 2]) {
          c.beginPath(); c.arc(Math.cos(p) * r1 * 1.015, Math.sin(p) * r1 * 1.015, r * 0.009, 0, TAU);
          c.fillStyle = '#d9d3cb'; c.fill();
        }
      });
    }
    ctx.save();
    ctx.rotate(this.angle);
    ctx.globalAlpha = this.lit >= 0 ? 1 - this.glow * 0.62 : 1;
    ctx.drawImage(this.wheel, -r, -r);
    ctx.globalAlpha = 1;
    if (this.lit >= 0) {
      const s = segments[this.lit], col = rgb(s.color), a = -Math.PI / 2 + this.lit * w, g = this.glow;
      this.#sector(ctx, a + 0.018, a + w - 0.018, r0, r1);
      ctx.fillStyle = rgba(col, 0.92 * g);
      ctx.fill();
      ctx.lineWidth = r * 0.07; ctx.strokeStyle = rgba(col, 0.16 * g); ctx.stroke();
      ctx.lineWidth = r * 0.03; ctx.strokeStyle = rgba(col, 0.3 * g); ctx.stroke();
      if (r / this.dpr > 100 && g > 0.4) this.#curved(ctx, s.wheel, a + w / 2, r * 0.715, w * 0.84, '#0b0c0f');
    }
    ctx.restore();
  }
  #curved(c, text, mid, radius, max, color = '#f7f3ee') {
    let size = this.r * 0.125;
    const font = () => { c.font = `800 ${size}px 'Big Shoulders Display', 'Arial Narrow', sans-serif`; };
    font();
    const wide = c.measureText(text).width / radius;
    if (wide > max) { size *= max / wide; font(); }
    const widths = [...text].map((ch) => c.measureText(ch).width / radius);
    let a = mid - widths.reduce((x, y) => x + y, 0) / 2;
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    [...text].forEach((ch, i) => {
      a += widths[i] / 2;
      c.save();
      c.rotate(a + Math.PI / 2);
      c.fillText(ch, 0, -radius);
      c.restore();
      a += widths[i] / 2;
    });
  }

  #drawBall(R) {
    const { ctx, ball } = this, col = this.lit >= 0 ? rgb(this.segments[this.lit].color) : null, g = this.glow;
    // Schein hinter der Kugel
    const halo = ctx.createRadialGradient(0, 0, R * 0.9, 0, 0, R * 1.12);
    halo.addColorStop(0, col ? rgba(col, 0.5 * g) : 'rgba(255,120,50,.14)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.12, 0, TAU); ctx.fill();
    ctx.fillStyle = '#050608';
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();

    const stars = [], tilt = 0.32, ct = Math.cos(tilt), st = Math.sin(tilt);
    const point = (la, lo) => {
      const c = Math.cos(la), x = c * Math.sin(lo), y = Math.sin(la), z = c * Math.cos(lo);
      return [x, y * ct - z * st, y * st + z * ct];
    };
    for (const t of TILES) {
      const mid = point((t.l0 + t.l1) / 2, (t.a0 + t.a1) / 2 + ball);
      if (mid[2] < 0.03) continue;
      const v = point(t.la, t.lo + ball);
      let cr = 13 + t.tint * 20, cg = 14 + t.tint * 20, cb = 19 + t.tint * 22, top = 0;
      for (const L of LIGHTS) {
        const d = v[0] * L.h[0] + v[1] * L.h[1] + v[2] * L.h[2];
        if (d <= 0) continue;
        const k = d ** L.p * L.s, c = col && L.c !== WHITE ? L.c.map((x, i) => x + (col[i] - x) * g * 0.8) : L.c;
        cr += c[0] * k; cg += c[1] * k; cb += c[2] * k;
        if (L.c === WHITE) top = k;
      }
      const edge = 0.35 + 0.65 * mid[2];
      ctx.fillStyle = `rgb(${Math.min(255, cr * edge) | 0},${Math.min(255, cg * edge) | 0},${Math.min(255, cb * edge) | 0})`;
      ctx.beginPath();
      [[t.l0, t.a0], [t.l0, t.a1], [t.l1, t.a1], [t.l1, t.a0]].forEach(([la, lo], i) => {
        const p = point(la, lo + ball);
        if (i) ctx.lineTo(p[0] * R, p[1] * R); else ctx.moveTo(p[0] * R, p[1] * R);
      });
      ctx.fill();
      if (top > 0.93) stars.push([mid[0] * R, mid[1] * R, top]);
    }
    // Lichtsterne auf den hellsten Kacheln
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, k] of stars) {
      const s = R * 0.34 * (k - 0.86) * 3;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const l = ctx.createLinearGradient(x - dx * s, y - dy * s, x + dx * s, y + dy * s);
        l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, 'rgba(255,250,240,.75)'); l.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = l; ctx.lineWidth = R * 0.014;
        ctx.beginPath(); ctx.moveTo(x - dx * s, y - dy * s); ctx.lineTo(x + dx * s, y + dy * s); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  #drawTimer() {
    const { ctx, r } = this, R = r * 0.945, t = this.timer?.();
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
    ctx.lineWidth = r * 0.022; ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.stroke();
    if (!t || t.frac <= 0) return;
    const col = t.hot ? RED : AMBER, a = -Math.PI / 2, pulse = t.hot ? 0.6 + 0.4 * Math.cos(performance.now() / 80) : 1;
    for (const [w, o] of [[0.1, 0.1], [0.06, 0.2], [0.026, 1]]) {
      ctx.beginPath(); ctx.arc(0, 0, R, a, a + TAU * t.frac);
      ctx.lineWidth = r * w; ctx.strokeStyle = rgba(col, w < 0.03 ? o : o * pulse); ctx.stroke();
    }
    const e = a + TAU * t.frac;
    if (t.frac < 1) { ctx.beginPath(); ctx.arc(Math.cos(e) * R, Math.sin(e) * R, r * 0.02, 0, TAU); ctx.fillStyle = '#fff6e6'; ctx.fill(); }
  }
  #drawPointer() {
    const { ctx, r } = this;
    ctx.save();
    ctx.translate(0, -r * 0.93);
    ctx.rotate(-0.28 * (this.kick ?? 0));
    ctx.beginPath(); ctx.moveTo(-r * 0.05, -r * 0.045); ctx.lineTo(r * 0.05, -r * 0.045); ctx.lineTo(0, r * 0.115); ctx.closePath();
    ctx.fillStyle = '#fbf7f1'; ctx.fill();
    ctx.lineWidth = r * 0.018; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b0c0f'; ctx.stroke();
    ctx.restore();
  }
}
