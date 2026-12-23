// Partikel, Lichter, Schockwellen, Blitze und Bodenflecken. Alles hat feste
// Obergrenzen: Bei großen Explosionen fallen Funken weg, nicht die Bildrate.
import { HOT, PALE, TOXIN, VIOLET, ICE, RED, AMBER, WHITE } from './colors.js';
import { Pool } from './pool.js';

const TAU = Math.PI * 2;
const rnd = Math.random;
export const FLAT = 0.74;

export class Particles {
  constructor(max = 900) {
    this.sparks = new Pool(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, color: 0, drag: 1, fall: 0 }), max);
    this.smoke = new Pool(() => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1 }), 90);
    this.lights = new Pool(() => ({ x: 0, y: 0, r: 0, life: 0, max: 1, color: 0, a: 1 }), 18);
    this.rings = new Pool(() => ({ x: 0, y: 0, r: 0, life: 0, max: 1, color: 0 }), 14);
    this.arcs = new Pool(() => ({ pts: new Float32Array(200), n: 0, life: 0, max: 1, width: 3, color: ICE }), 10);
    this.beams = new Pool(() => ({ x0: 0, y0: 0, x1: 0, y1: 0, w: 1, life: 0, max: 1, hot: false }), 8);
    this.numbers = new Pool(() => ({ x: 0, y: 0, text: '', look: 0, life: 0, max: 1, vx: 0 }), 90);
    // Bodenflecken als Ringspeicher: Der älteste Fleck macht dem neuesten Platz.
    this.stains = Array.from({ length: 260 }, () => ({ x: 0, y: 0, size: 0, kind: 0, look: 0 }));
    this.nextStain = 0;
    this.scorches = Array.from({ length: 70 }, () => ({ x: 0, y: 0, size: 0, look: 0 }));
    this.nextScorch = 0;
    this.quality = 1;
    this.shake = 0;
    this.freeze = 0; // Hit-Stop: so lange steht die Welt
    this.calm = false;
  }
  clear() {
    for (const p of [this.sparks, this.smoke, this.lights, this.rings, this.arcs, this.beams, this.numbers]) p.clear();
    for (const s of [...this.stains, ...this.scorches]) s.size = 0;
    this.shake = this.freeze = 0;
  }

  // ---------- Bausteine ----------
  spark(x, y, color, speed, life, size, { z = 8, up = 60, angle = rnd() * TAU, spread = 0, fall = 260, drag = 3 } = {}) {
    // Je voller der Vorrat, desto eher wird ein Funke ausgelassen.
    if (rnd() > this.quality * 1.15 - (this.sparks.n / this.sparks.items.length) * 0.8) return;
    const s = this.sparks.spawn();
    if (!s) return;
    const a = angle + (rnd() - 0.5) * spread, v = speed * (0.35 + rnd() * 0.65);
    s.x = x; s.y = y; s.z = z; s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v * FLAT; s.vz = up * (0.3 + rnd());
    s.life = s.max = life * (0.6 + rnd() * 0.4); s.size = size * (0.7 + rnd() * 0.6); s.color = color; s.fall = fall; s.drag = drag;
  }
  light(x, y, r, color, life = 0.28, a = 1) {
    const l = this.lights.spawn();
    if (!l) return;
    l.x = x; l.y = y; l.r = r; l.life = l.max = life; l.color = color; l.a = a;
  }
  ring(x, y, r, color, life = 0.45) {
    const g = this.rings.spawn();
    if (!g) return;
    g.x = x; g.y = y; g.r = r; g.life = g.max = life; g.color = color;
  }
  puff(x, y, size, life = 1.1, vy = -26) {
    const s = this.quality < 0.5 ? null : this.smoke.spawn();
    if (!s) return;
    s.x = x + (rnd() - 0.5) * size * 0.6; s.y = y + (rnd() - 0.5) * size * 0.4; s.vx = (rnd() - 0.5) * 24; s.vy = vy * (0.6 + rnd() * 0.8);
    s.life = s.max = life * (0.7 + rnd() * 0.6); s.size = size;
  }
  stain(x, y, size, kind) {
    const s = this.stains[this.nextStain++ % this.stains.length];
    s.x = x; s.y = y; s.size = size; s.kind = kind;
  }
  scorch(x, y, size) {
    const s = this.scorches[this.nextScorch++ % this.scorches.length];
    s.x = x; s.y = y; s.size = size; s.look = Math.floor(rnd() * 3);
  }
  stop(seconds) { if (!this.calm) this.freeze = Math.max(this.freeze, seconds); }
  number(x, y, value, look) {
    if (look !== 1 && rnd() > this.quality * 1.3) return; // kritische Treffer immer
    const n = this.numbers.spawn();
    if (!n) return;
    n.x = x + (rnd() - 0.5) * 16; n.y = y; n.text = String(Math.max(1, Math.round(value))); n.look = look; n.vx = (rnd() - 0.5) * 34;
    n.life = n.max = look === 1 ? 0.75 : 0.5;
  }
  beam(x0, y0, x1, y1, w, hot) {
    const b = this.beams.spawn();
    if (!b) return;
    b.x0 = x0; b.y0 = y0; b.x1 = x1; b.y1 = y1; b.w = w; b.hot = hot; b.life = b.max = hot ? 0.42 : 0.28;
  }
  jolt(n) { if (!this.calm) this.shake = Math.min(1, this.shake + n); }
  /** Gezackter Blitz entlang der Punkte x, y, x, y … */
  bolt(pts, n, color, width, life) {
    const b = this.arcs.spawn();
    if (!b) return;
    let k = 0;
    const put = (x, y) => { if (k < b.pts.length - 1) { b.pts[k++] = x; b.pts[k++] = y; } };
    put(pts[0], pts[1]);
    for (let i = 1; i < n; i++) {
      const x0 = pts[i * 2 - 2], y0 = pts[i * 2 - 1], x1 = pts[i * 2], y1 = pts[i * 2 + 1], len = Math.hypot(x1 - x0, y1 - y0) || 1, steps = Math.min(7, Math.ceil(len / 24));
      for (let s = 1; s < steps; s++) {
        const t = s / steps, off = (rnd() - 0.5) * Math.min(30, len * 0.3);
        put(x0 + (x1 - x0) * t - ((y1 - y0) / len) * off, y0 + (y1 - y0) * t + ((x1 - x0) / len) * off);
      }
      put(x1, y1);
    }
    b.n = k; b.color = color; b.width = width; b.life = b.max = life;
  }
  explosion(x, y, r, color, { scorch = true, jolt = 0.2 } = {}) {
    const n = Math.round(10 + r * 0.28);
    this.light(x, y, r * 2.6, color, 0.4);
    this.light(x, y, r * 1.1, WHITE, 0.14);
    this.ring(x, y, r * 1.35, color);
    for (let i = 0; i < n; i++) this.spark(x, y, i % 4 ? color : PALE, r * 6, 0.6, 7 + r * 0.05, { up: 130 });
    for (let i = 0; i < n * 0.35; i++) this.spark(x, y, AMBER, r * 2.2, 0.9, 11 + r * 0.06, { up: 50, fall: 60 });
    for (let i = 0; i < 3 + r * 0.04; i++) this.puff(x, y, r * 0.9);
    if (scorch) this.scorch(x, y, r * 2.3);
    this.jolt(jolt);
  }

  update(dt) {
    const run = (pool, fn) => { for (let i = pool.n - 1; i >= 0; i--) { const q = pool.items[i]; if ((q.life -= dt) <= 0) pool.free(i); else fn?.(q); } };
    run(this.sparks, (s) => {
      const k = Math.exp(-dt * s.drag);
      s.vx *= k; s.vy *= k; s.vz -= s.fall * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.z < 0) { s.z = 0; s.vz *= -0.35; }
    });
    run(this.smoke, (s) => { s.x += s.vx * dt; s.y += s.vy * dt; s.size += dt * 26; });
    run(this.lights); run(this.rings); run(this.arcs); run(this.beams);
    run(this.numbers, (n) => { n.x += n.vx * dt; n.y -= (20 + 90 * (n.life / n.max) ** 2) * dt; });
    this.shake = Math.max(0, this.shake - dt * 2.4);
  }
}

/**
 * Übersetzt Ereignisse der Spielwelt in Bild und Ton.
 * ui bekommt alles, was außerhalb der Zeichenfläche passiert.
 */
export function createEffects(p, sound, ui) {
  const count = (n) => Math.max(1, Math.round(n * p.quality));
  const spray = (n, x, y, color, speed, life, size, o) => { for (let i = 0; i < count(n); i++) p.spark(x, y, color, speed, life, size, o); };
  /** Kleine Treffer kurz hintereinander werden zu einer Zahl zusammengezogen. */
  const flush = (e) => { if (e.shown >= 0.5) p.number(e.x, e.y - e.r - 14, e.shown, 0); e.shown = 0; };
  return {
    shoot(hero, a, big) {
      sound.shoot(big);
      p.light(hero.x + Math.cos(a) * 32, hero.y + Math.sin(a) * 32 * FLAT - 16, big ? 90 : 42, HOT, 0.08, 0.5);
    },
    shard(x, y) { sound.shard(); p.light(x, y - 24, 30, ICE, 0.06, 0.6); },
    impact(x, y, look) { const c = look === 2 ? ICE : HOT; for (let i = 0; i < count(2); i++) p.spark(x, y, i ? c : PALE, 150, 0.22, 5, { z: 12 }); },
    hit(e, dmg, crit, blocked) {
      if (crit) p.number(e.x, e.y - e.r - 20, dmg, 1);
      else if (blocked) { if (rnd() < 0.5) p.number(e.x, e.y - e.r - 14, dmg, 2); } else {
        e.shown += dmg;
        const now = performance.now();
        if (now - e.shownAt > 170 || e.hp <= 0) { e.shownAt = now; flush(e); }
      }
      if (rnd() < 0.6) p.spark(e.x, e.y, blocked ? ICE : e.t.color, 130, 0.35, 5, { z: 12, up: 90 });
      if (blocked) sound.block();
    },
    shieldDown(e) { p.ring(e.x, e.y, e.r * 3, AMBER, 0.35); spray(12, e.x, e.y, AMBER, 240, 0.45, 6, { z: 18 }); sound.shieldBreak(); },
    grind(x, y) { for (let i = 0; i < count(3); i++) p.spark(x, y, i ? HOT : PALE, 260, 0.3, 5); sound.grind(); },
    death(e) {
      flush(e);
      const n = e.t.big ? 16 : e.r > 11 ? 8 : 5;
      spray(n, e.x, e.y, e.t.color, 90 + e.r * 6, 0.5, 5 + e.r * 0.12, { z: 10, up: 120 });
      p.stain(e.x, e.y, 26 + e.r * 2.6, e.t.goo);
      if (e.t.big) { p.explosion(e.x, e.y, 62, e.t.color, { jolt: 0.16 }); sound.boom(0.5); return; }
      if (e.r > 11) p.light(e.x, e.y, 60, e.t.color, 0.18, 0.7);
      if (e.type === 'drohne') { p.light(e.x, e.y - 10, 70, HOT, 0.2, 0.8); p.scorch(e.x, e.y, 46); }
      sound.squish();
    },
    eliteDown(e) { p.explosion(e.x, e.y, 105, AMBER, { jolt: 0.35 }); p.ring(e.x, e.y, 170, HOT, 0.6); p.stop(0.05); sound.boom(0.8); sound.elite(); },
    eaten(e) { spray(4, e.x, e.y, HOT, 80, 0.3, 6, { z: 16, up: 40, fall: 0 }); sound.gulp(); },
    pickup(o) { if (o.coin) { sound.coin(); spray(5, o.x, o.y, AMBER, 120, 0.35, 5, { z: 14 }); } else sound.pickup(o.tier); },
    pay(n) { ui.pay(n); },
    chain(pts, n, big) {
      p.bolt(pts, n, big ? VIOLET : ICE, big ? 5 : 3.4, big ? 0.28 : 0.2);
      for (let i = 1; i < n; i++) { if (i % 2) p.light(pts[i * 2], pts[i * 2 + 1], big ? 80 : 58, ICE, 0.16, 0.8); p.spark(pts[i * 2], pts[i * 2 + 1], ICE, 160, 0.3, 5); }
      sound.zap();
    },
    rail(x, y, dx, dy, len, w, big) {
      p.beam(x, y - 16, x + dx * len, y + dy * len - 10, w, big);
      p.light(x, y - 14, big ? 170 : 90, HOT, 0.25);
      for (let i = 1; i < (big ? 9 : 5); i++) { const d = i * (big ? 85 : 130); p.light(x + dx * d, y + dy * d - 10, big ? 130 : 70, HOT, 0.25, 0.7); spray(2, x + dx * d, y + dy * d, HOT, 160, 0.4, 5, { up: 80 }); if (big) p.scorch(x + dx * d, y + dy * d, 80); }
      p.jolt(big ? 0.28 : 0.1);
      sound.rail(big);
    },
    freeze(hero, r) { p.ring(hero.x, hero.y, r * 1.08, ICE, 0.5); p.light(hero.x, hero.y, r, ICE, 0.35, 0.6); spray(22, hero.x, hero.y, ICE, r * 4, 0.5, 6, { up: 30 }); sound.freeze(); },
    burst(x, y, r, look) {
      if (look === 'storm') { p.light(x, y, r * 1.8, ICE, 0.2); return; }
      if (look === 'fuse') { p.explosion(x, y, r, RED, { jolt: 0.12 }); sound.boom(0.55); return; }
      // Die Supernova trifft mehrmals pro Sekunde, ihre Explosion ist deshalb schlank gebaut.
      p.light(x, y, r * 1.9, HOT, 0.26);
      p.light(x, y, r * 0.8, WHITE, 0.12);
      spray(12, x, y, AMBER, r * 6, 0.45, 8, { up: 110 });
      if (rnd() < 0.3) p.scorch(x, y, r * 1.8);
      p.jolt(0.05);
      sound.boom(0.3);
    },
    emp(hero, r) {
      p.ring(hero.x, hero.y, r * 1.15, ICE, 0.65);
      p.ring(hero.x, hero.y, r * 0.7, WHITE, 0.45);
      p.light(hero.x, hero.y, r * 1.3, ICE, 0.6);
      const pts = new Float32Array(4);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + rnd();
        pts[0] = hero.x; pts[1] = hero.y - 12; pts[2] = hero.x + Math.cos(a) * r * 0.95; pts[3] = hero.y + Math.sin(a) * r * 0.95;
        p.bolt(pts, 2, ICE, 4, 0.35);
      }
      p.jolt(0.6); p.stop(0.07);
      sound.emp();
      ui.flash('ice');
    },
    overdrive(hero) { p.ring(hero.x, hero.y, 150, HOT, 0.4); p.light(hero.x, hero.y, 220, HOT, 0.5); spray(20, hero.x, hero.y, HOT, 380, 0.5, 7, { z: 16 }); p.jolt(0.2); sound.overdrive(); },
    stasis(hero, r) { p.ring(hero.x, hero.y, r * 1.05, VIOLET, 0.8); p.ring(hero.x, hero.y, r * 0.6, ICE, 0.6); p.light(hero.x, hero.y, r, VIOLET, 0.6, 0.7); sound.stasis(); },
    evolve(hero) { p.explosion(hero.x, hero.y, 150, AMBER, { jolt: 0.6, scorch: false }); p.ring(hero.x, hero.y, 300, HOT, 0.9); ui.flash('hot'); sound.fanfare(); },
    brood(e) { spray(10, e.x, e.y, TOXIN, 160, 0.5, 7, { z: 20, up: 140 }); sound.brood(); },
    aim() { sound.aim(); },
    fuse() { sound.fuse(); },
    kamikaze(e, r) { p.explosion(e.x, e.y, r, RED, { jolt: 0.45 }); p.stop(0.05); sound.boom(0.8); },
    foeFire(e) { p.light(e.x, e.y - 14, e.r * 2.6, RED, 0.2); sound.foeShot(); },
    shotLands(s) { spray(8, s.x, s.y, RED, 200, 0.35, 6); },
    telegraph() { sound.telegraph(); },
    dash() { p.jolt(0.12); sound.dash(); },
    slam(x, y, r) { p.explosion(x, y, r, RED, { jolt: 0.45 }); sound.boom(0.8); },
    blast(x, y, r) { p.explosion(x, y, r, RED, { jolt: 0.16 }); sound.boom(0.6); },
    shock(x, y, r) { p.ring(x, y, r / 0.86, RED, 0.35); p.jolt(0.25); sound.boom(0.7); },
    beam(x, y, dx, dy, len) {
      const pts = new Float32Array([x, y - 20, x + dx * len, y + dy * len]);
      p.bolt(pts, 2, RED, 16, 0.3);
      for (let i = 1; i < 6; i++) { p.light(x + (dx * len * i) / 6, y + (dy * len * i) / 6, 110, RED, 0.3); p.scorch(x + (dx * len * i) / 6, y + (dy * len * i) / 6, 70); }
      p.jolt(0.25);
      sound.boom(0.7);
    },
    hurt(hero, contact) {
      if (!contact) { p.jolt(0.35); hero.hurt = 1; spray(8, hero.x, hero.y, RED, 200, 0.4, 6, { z: 18 }); } else hero.hurt = Math.max(hero.hurt, 0.4);
      sound.hurt(contact);
    },
    shieldBreak(hero) { p.ring(hero.x, hero.y, 70, ICE, 0.35); spray(14, hero.x, hero.y, ICE, 260, 0.45, 6, { z: 18 }); sound.shieldBreak(); },
    playerDown(hero) { p.explosion(hero.x, hero.y, 150, HOT, { jolt: 1 }); p.explosion(hero.x, hero.y, 80, ICE); p.stop(0.16); ui.flash('hot'); sound.gameOver(); },
    alarm(queen) { ui.alarm(queen); sound.siren(); },
    boss(e) { ui.boss(e); p.ring(e.x, e.y, 220, RED, 0.8); p.jolt(0.6); sound.roar(e.type === 'queen'); },
    phase(e) { ui.phase(e); p.ring(e.x, e.y, 260, RED, 0.7); p.light(e.x, e.y, 320, RED, 0.6); p.jolt(0.6); p.stop(0.09); sound.roar(e.type === 'queen'); },
    bossDown(e, gain) {
      p.explosion(e.x, e.y, 210, HOT, { jolt: 1 });
      p.explosion(e.x, e.y, 120, e.t.color);
      for (let i = 0; i < 7; i++) { const a = rnd() * TAU, d = 40 + rnd() * 110; p.explosion(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d * FLAT, 60, i % 2 ? HOT : AMBER); }
      p.stop(0.22);
      ui.flash('hot');
      ui.bossDown(e, gain);
      sound.boom(1);
      sound.fanfare();
    },
    arm(on) { ui.arm(on); if (on) sound.overdrive(); else sound.choose(); },
    wave(n, overload) { ui.wave(n, overload); sound.wave(); },
    cleared(n) { ui.cleared(n); sound.cleared(); },
  };
}
