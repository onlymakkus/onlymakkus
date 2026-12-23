// Funken, Splitter, Lichtschweife, Schockwellen und Energieflug.
// Alles in CSS-Pixeln, gezeichnet wird additiv.
const TAU = Math.PI * 2;
const LIMIT = 1400;
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (t) => 1 - (1 - t) ** 3;

const dots = new Map();
function dot(color) {
  let c = dots.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, '#fff');
    r.addColorStop(0.16, '#fff');
    r.addColorStop(0.3, color);
    r.addColorStop(1, color + '00');
    g.fillStyle = r;
    g.fillRect(0, 0, 32, 32);
    dots.set(color, c);
  }
  return c;
}

const rings = new Map();
function ringImage(color) {
  let c = rings.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d'), r = g.createRadialGradient(256, 256, 205, 256, 256, 256);
    r.addColorStop(0, color + '00');
    r.addColorStop(0.85, color + '66');
    r.addColorStop(1, color + '00');
    g.fillStyle = r;
    g.fillRect(0, 0, 512, 512);
    rings.set(color, c);
  }
  return c;
}

/** Schriftzug samt Schein als fertiges Bild; der weiche Schein ist pro Bild sonst zu teuer. */
function wordImage({ text, small, size, color }, dpr) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = `800 ${size}px 'Big Shoulders Display', sans-serif`, fontSmall = `600 ${size * 0.42}px 'Work Sans', sans-serif`;
  g.font = font;
  let w = g.measureText(text).width;
  g.font = fontSmall;
  w = Math.max(w, g.measureText(small).width) + size * 2.4;
  const h = size * 3.6;
  c.width = Math.ceil(w * dpr);
  c.height = Math.ceil(h * dpr);
  g.scale(dpr, dpr);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = color;
  g.shadowBlur = size * 0.6 * dpr;
  g.fillStyle = '#fff';
  g.font = font;
  g.fillText(text, w / 2, h / 2);
  if (small) {
    g.font = fontSmall;
    g.fillStyle = color;
    g.fillText(small, w / 2, h / 2 + size * 0.78);
  }
  return { c, w, h };
}

export class Particles {
  constructor() {
    this.calm = false; // „Bewegung reduzieren“
    this.density = 1;  // sinkt automatisch auf langsamen Rechnern
    this.dpr = 1;
    this.clear();
  }

  clear() {
    this.bits = [];
    this.trails = [];
    this.rings = [];
    this.flights = [];
    this.words = [];
  }

  #bit(b) {
    if (this.bits.length < LIMIT) this.bits.push(b);
  }

  /** Ein geräumtes Feld zerspringt in Splitter und Funken. */
  shatter(x, y, size, color, push = 0) {
    const n = this.calm ? 1 : Math.round(7 * this.density);
    for (let i = 0; i < n; i++) {
      const life = rand(0.5, 1.15);
      this.#bit({
        x: x + rand(0, size), y: y + rand(0, size), vx: rand(-1, 1) * size * 5 + push, vy: rand(-9, 1) * size,
        g: size * 26, drag: 0.6, life, max: life, size: rand(0.1, 0.24) * size, color, shard: i < 3, a: rand(0, TAU), va: rand(-9, 9),
      });
    }
  }

  /** Kleine Funken beim Aufprall. */
  sparks(x, y, size, color, n) {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      const life = rand(0.18, 0.5), side = Math.random() < 0.5 ? -1 : 1;
      this.#bit({
        x: x + rand(0, size), y, vx: side * rand(1, 9) * size, vy: rand(-7, -0.5) * size,
        g: size * 30, drag: 1.6, life, max: life, size: rand(0.06, 0.15) * size, color,
      });
    }
  }

  trail(x, y0, y1, size, color) {
    this.trails.push({ x, y0, y1, size, color, t: 0, max: 0.28 });
  }

  ring(x, y, radius, color) {
    if (!this.calm) this.rings.push({ x, y, radius, color, t: 0, max: 0.75 });
  }

  /** Leuchtende Energie fliegt in einem Bogen von einem Feld ins andere. */
  flight(from, to, n, size, color, arrive) {
    const count = this.calm ? 1 : Math.round(Math.min(60, 10 + n * 7) * this.density);
    const lift = Math.hypot(to.x - from.x, to.y - from.y) * 0.32 + 40;
    let left = count;
    for (let i = 0; i < count; i++) {
      const sx = from.x + rand(-1, 1) * from.w / 2;
      this.flights.push({
        x0: sx, y0: from.y + rand(-size, size), cx: (sx + to.x) / 2 + rand(-40, 40), cy: Math.min(from.y, to.y) - lift * rand(0.35, 1.15),
        x1: to.x + rand(-2, 2), y1: to.y + rand(-1, 1) * size * n * 0.5, t: -rand(0, 0.22), max: rand(0.5, 0.72), size: rand(0.12, 0.27) * size, color,
        done: () => { if (--left === 0) arrive?.(); },
      });
    }
  }

  word(text, x, y, size, color, small = '') {
    // Mehrere Meldungen auf einmal rutschen untereinander.
    for (const w of this.words) if (w.x === x) w.y -= size * 1.15;
    const p = { text, small, x, y, size, color, t: 0, max: 1.15 };
    p.img = wordImage(p, this.dpr);
    this.words.push(p);
  }

  update(dt) {
    const keep = (list, fn) => {
      let n = 0;
      for (const p of list) if (fn(p)) list[n++] = p;
      list.length = n;
    };
    keep(this.bits, (p) => {
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.shard) p.a += p.va * dt;
      return (p.life -= dt) > 0;
    });
    keep(this.flights, (p) => {
      p.t += dt / p.max;
      if (p.t < 1) return true;
      p.done();
      return false;
    });
    for (const l of [this.trails, this.rings, this.words]) keep(l, (p) => (p.t += dt / p.max) < 1);
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const p of this.trails) {
      const w = p.size * (1 - 0.55 * p.t), x = p.x + (p.size - w) / 2;
      const g = ctx.createLinearGradient(0, p.y0, 0, p.y1);
      g.addColorStop(0, p.color + '00');
      g.addColorStop(1, p.color + 'a0');
      ctx.globalAlpha = (1 - p.t) ** 1.6 * 0.75;
      ctx.fillStyle = g;
      ctx.fillRect(x, p.y0, w, p.y1 - p.y0);
      ctx.fillStyle = '#fff';
      ctx.globalAlpha *= 0.35;
      ctx.fillRect(x + w / 2 - 0.5, p.y0 + (p.y1 - p.y0) * 0.45, 1, (p.y1 - p.y0) * 0.55);
    }

    for (const p of this.rings) {
      const r = p.radius * ease(p.t) + 1;
      ctx.globalAlpha = (1 - p.t) ** 1.4;
      ctx.drawImage(ringImage(p.color), p.x - r, p.y - r, r * 2, r * 2);
    }

    for (const p of this.bits) {
      const k = p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 1.7);
      if (p.shard) {
        const s = p.size * (0.5 + k * 0.5), c = Math.cos(p.a) * s, n = Math.sin(p.a) * s;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x + c, p.y + n);
        ctx.lineTo(p.x - n * 0.6, p.y + c * 0.6);
        ctx.lineTo(p.x - c * 0.7, p.y - n * 0.9);
        ctx.fill();
      } else {
        const s = p.size * 2.9 * (0.4 + k * 0.6);
        ctx.drawImage(dot(p.color), p.x - s / 2, p.y - s / 2, s, s);
      }
    }

    for (const p of this.flights) {
      if (p.t < 0) continue;
      for (let i = 0; i < 5; i++) {
        const t = p.t - i * 0.028;
        if (t < 0) break;
        const e = t * t * (3 - 2 * t), u = 1 - e;
        const x = u * u * p.x0 + 2 * u * e * p.cx + e * e * p.x1, y = u * u * p.y0 + 2 * u * e * p.cy + e * e * p.y1;
        const s = p.size * 3 * (1 - i * 0.16);
        ctx.globalAlpha = 0.85 - i * 0.17;
        ctx.drawImage(dot(p.color), x - s / 2, y - s / 2, s, s);
      }
    }
    ctx.restore();

    ctx.save();
    for (const p of this.words) {
      const inn = ease(Math.min(1, p.t / 0.16)), out = Math.min(1, (1 - p.t) / 0.4);
      const y = p.y - p.t * p.size * 0.9;
      ctx.globalAlpha = inn * out;
      const k = 1.25 - 0.25 * inn, w = p.img.w * k, h = p.img.h * k;
      ctx.drawImage(p.img.c, p.x - w / 2, y - h / 2, w, h);
    }
    ctx.restore();
  }
}
