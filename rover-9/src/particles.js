// Funken, Ringe, Staub und Herzchen. Alles Leuchtende wird nach dem Licht gezeichnet.
import { TAU } from './world.js';
import { INK, glow, oval } from './sprites.js';
import { heart } from './figures.js';

const MAX = 320;
export class Particles {
  constructor() { this.dots = []; this.rings = []; this.arcs = []; this.ghosts = []; this.puffs = []; this.hearts = []; this.calm = false; }

  burst({ x, y, color, n, speed }) {
    if (this.calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n && this.dots.length < MAX; i++) {
      const a = Math.random() * TAU, v = speed * (0.25 + Math.random() * 0.75);
      this.dots.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8 - speed * 0.25, t: 0, life: 0.3 + Math.random() * 0.5, s: 3 + Math.random() * 5, color: INK[color] || color });
    }
  }
  ring({ x, y, color, r }) { this.rings.push({ x, y, r, color: INK[color], t: 0, life: 0.35 + r / 500 }); }
  arc(o) { this.arcs.push({ ...o, t: 0, life: 0.22 }); }
  ghost(o) { this.ghosts.push({ ...o, t: 0, life: 0.26 }); }
  dust({ x, y }) { if (this.puffs.length < 60) this.puffs.push({ x, y, vx: (Math.random() - 0.5) * 16, vy: -6 - Math.random() * 10, r: 3 + Math.random() * 3, t: 0, life: 0.5 + Math.random() * 0.3 }); }
  /** Dampf steigt höher und bleibt länger als Staub. */
  steam({ x, y }) { if (this.puffs.length < 60) this.puffs.push({ x: x + (Math.random() - 0.5) * 12, y, vx: (Math.random() - 0.5) * 10, vy: -26 - Math.random() * 18, r: 4 + Math.random() * 4, t: 0, life: 1 + Math.random() * 0.6 }); }
  love({ x, y }) { for (let i = 0; i < 6; i++) this.hearts.push({ x: x + (Math.random() - 0.5) * 34, y: y - Math.random() * 12, v: 24 + Math.random() * 26, w: Math.random() * TAU, t: -i * 0.09, life: 1.3, s: 3.4 + Math.random() * 3 }); }

  update(dt) {
    for (const k of ['dots', 'rings', 'arcs', 'ghosts', 'puffs', 'hearts']) {
      const list = this[k];
      let n = 0;
      for (const p of list) { p.t += dt; if (p.t < p.life) list[n++] = p; }
      list.length = n;
    }
    const drag = Math.exp(-3.2 * dt);
    for (const p of this.dots) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= drag; p.vy = p.vy * drag + 90 * dt; }
    for (const p of this.puffs) { p.x += p.vx * dt; p.y += p.vy * dt; }
    for (const p of this.hearts) if (p.t > 0) { p.y -= p.v * dt; p.x += Math.sin(p.t * 5 + p.w) * 10 * dt; }
  }

  /** Staub liegt in der Welt und wird mit beleuchtet. */
  drawDust(g) {
    for (const p of this.puffs) { const u = p.t / p.life; g.globalAlpha = 0.4 * (1 - u); oval(g, p.x, p.y, p.r * (1 + u * 1.6), p.r * (0.7 + u), '#b9b4c8'); }
    g.globalAlpha = 1;
  }
  drawLight(g) {
    for (const p of this.ghosts) {
      const u = 1 - p.t / p.life;
      g.globalAlpha = u * 0.34;
      g.fillStyle = INK.ice;
      g.beginPath();
      g.roundRect(p.x - 16, p.y - 33, 32, 32, 11);
      g.fill();
    }
    for (const p of this.dots) { const u = 1 - p.t / p.life, s = p.s * (0.5 + u); g.globalAlpha = u; g.drawImage(glow(p.color), p.x - s * 1.6, p.y - s * 1.6, s * 3.2, s * 3.2); g.fillStyle = '#fff'; g.fillRect(p.x - s * 0.13, p.y - s * 0.13, s * 0.26, s * 0.26); }
    for (const p of this.rings) { const u = p.t / p.life, e = 1 - (1 - u) ** 3; g.globalAlpha = (1 - u) * 0.8; oval(g, p.x, p.y, p.r * e, p.r * e * 0.62, null, p.color, 1.5 + 5 * (1 - u)); }
    for (const p of this.arcs) {
      const u = p.t / p.life, r = p.range * (0.62 + 0.38 * Math.min(1, u * 2.4)), sweep = 1.25, from = p.a - sweep, to = p.a - sweep + sweep * 2 * Math.min(1, u * 1.9 + 0.2);
      g.lineCap = 'round';
      for (const [w, a, c] of [[26 + p.level * 7, 0.14, '#ff9a4a'], [12 + p.level * 3, 0.4, '#ffc46b'], [3.6, 0.95, '#fff6dd']]) {
        g.globalAlpha = a * (1 - u);
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.ellipse(p.x, p.y, r - 8, (r - 8) * 0.84, 0, from, to);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
  drawHearts(g) {
    for (const p of this.hearts) { if (p.t < 0) continue; const u = p.t / p.life; g.globalAlpha = Math.min(1, (1 - u) * 2); heart(g, p.x, p.y, p.s * Math.min(1, u * 6), '#ff8fb0'); }
    g.globalAlpha = 1;
  }
}
