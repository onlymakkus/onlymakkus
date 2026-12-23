// Funken, Ringe, Lichtblitze und Punktezahlen. Feste Obergrenzen, damit Multiball nicht ruckelt.
const MAX = 240, TAU = Math.PI * 2;

export class Particles {
  constructor() { this.calm = false; this.clear(); }
  clear() { this.sparks = []; this.rings = []; this.flashes = []; this.texts = []; }

  sparks_(x, y, color, n, speed, life = 0.5) {
    if (this.calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n && this.sparks.length < MAX; i++) {
      const a = Math.random() * TAU, v = speed * (0.35 + Math.random() * 0.75);
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: life * (0.5 + Math.random() * 0.7), color });
    }
  }
  burst(x, y, color, n = 14, speed = 330, life) { this.sparks_(x, y, color, n, speed, life); }
  ring(x, y, color, from, to, life = 0.4) { if (this.rings.length < 24) this.rings.push({ x, y, color, from, to, t: 0, life }); }
  /** Licht auf dem Spielfeld */
  flash(x, y, color, size = 'mid', life = 0.28) { if (this.flashes.length < 18) this.flashes.push({ x, y, color, size, t: 0, life }); }
  text(x, y, text, big, small) { if (this.texts.length > 9) this.texts.shift(); this.texts.push({ x, y, text, big, small, t: 0, life: big ? 1.3 : 0.75 }); }

  update(dt) {
    const drag = Math.exp(-2.6 * dt);
    for (const p of this.sparks) { p.t += dt; p.vx *= drag; p.vy = p.vy * drag + 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (const list of [this.rings, this.flashes, this.texts]) for (const p of list) p.t += dt;
    for (const key of ['sparks', 'rings', 'flashes', 'texts']) this[key] = this[key].filter((p) => p.t < p.life);
  }
}
