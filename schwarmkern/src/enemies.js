// Verhalten der Gegner. Jeder Typ stellt den Spieler vor eine andere Frage:
// ausweichen, zuerst abschießen, umlaufen oder unterbrechen.
import { AI, BOSS } from './balance.js';

const TAU = Math.PI * 2;
/** mode: 0 läuft, 1 stürmt, 2 holt aus oder zielt */
export const RUN = 0, DASH = 1, WINDUP = 2;

export function turn(e, dx, dy, dt, rate) {
  let a = Math.atan2(dy, dx) - e.face;
  a -= Math.round(a / TAU) * TAU;
  e.face += rate < 2 ? Math.max(-rate * dt, Math.min(rate * dt, a)) : a * Math.min(1, dt * rate);
}
/** Trifft ein Angriff aus Richtung des Spielers das Schild? */
export function shielded(w, e) {
  if (e.type !== 'koloss' || e.stun > 0) return false;
  let a = Math.atan2(w.p.y - e.y, w.p.x - e.x) - e.face;
  a -= Math.round(a / TAU) * TAU;
  return Math.abs(a) < AI.shield.arc;
}

const MOVES = {
  crawler: null,
  panzer: null,
  drohne(w, e, dt, m) { const k = Math.sin(w.time * 3.2 + e.seed * 20) * 0.75, { x, y } = m; m.x = x - y * k; m.y = y + x * k; },
  // Kamikaze: fliegt an, blinkt, rast los
  sprinter(w, e, dt, m, d) {
    const c = AI.sprinter;
    if (e.mode === DASH) {
      m.x = e.dx; m.y = e.dy; m.v = c.dash;
      if (e.clock <= 0 || d < e.r + w.p.r + 6) w.detonate(e);
    } else if (e.mode === WINDUP) {
      m.v = 0;
      if (e.clock > 0.22) { e.dx = m.x; e.dy = m.y; } // dann steht die Richtung fest
      if (e.clock <= 0) { e.mode = DASH; e.clock = c.time; w.fx.dash(e); }
    } else if (d < c.sight && e.clock <= 0) { e.mode = WINDUP; e.clock = c.fuse; w.fx.fuse(e); }
  },
  // Artillerie: hält Abstand, zielt mit roter Linie, schießt
  spitter(w, e, dt, m, d) {
    const c = AI.spitter, range = Math.min(c.range, Math.min(w.viewW, w.viewH) * 0.43);
    if (e.mode === WINDUP) {
      m.v = 0;
      if (e.clock > c.lock) { e.dx = m.x; e.dy = m.y; }
      if (e.clock <= 0) {
        e.mode = RUN; e.clock = c.pause * (0.8 + e.seed * 0.5);
        w.foeShot(e.x + e.dx * 26, e.y + e.dy * 26, Math.atan2(e.dy, e.dx), c.shot, c.dmg * e.power, 9);
        w.fx.foeFire(e);
      }
    } else if (d < range + 40) {
      if (e.clock <= 0) { e.mode = WINDUP; e.clock = c.aim; e.dx = m.x; e.dy = m.y; w.fx.aim(e); }
      if (d < range * 0.6) { m.x = -m.x; m.y = -m.y; m.v *= 0.8; } else if (d < range) { const { x, y } = m, s = e.id % 2 ? 1 : -1; m.x = -y * s; m.y = x * s; m.v *= 0.35; }
    }
  },
  // Einkreiser: jeder hat seinen festen Platz im Ring um den Spieler, dann springt er
  stalker(w, e, dt, m, d) {
    const { p } = w;
    if (e.mode === DASH) { m.x = e.dx; m.y = e.dy; m.v *= 2.7; if (e.clock <= 0) { e.mode = RUN; e.clock = 1.6 + e.seed * 1.8; } }
    else if (e.mode === WINDUP) { m.v = 0; if (e.clock <= 0) { e.mode = DASH; e.clock = 0.5; e.dx = m.x; e.dy = m.y; } }
    else if (d < 420) {
      const a = e.id * 2.39996 + w.time * 0.25, tx = p.x + Math.cos(a) * 160 - e.x, ty = p.y + Math.sin(a) * 160 - e.y, td = Math.hypot(tx, ty) || 1;
      if (e.clock <= 0 && d < 230) { e.mode = WINDUP; e.clock = 0.34; }
      m.x = tx / td; m.y = ty / td; m.v *= Math.min(1.25, td / 40);
    }
  },
  koloss: null, // seine Stärke ist das Schild, siehe shielded()
  brueter(w, e, dt, m, d) {
    if (d < 620 && e.drops > 0 && e.clock <= 0) { e.clock = 5; e.drops--; w.pack(e.x, e.y, 3, 30); w.fx.brood(e); }
  },
};
const m = { x: 0, y: 0, v: 0 };

/** Bewegt einen Gegner. dt ist schon um Kryo und Stasis verlangsamt. */
export function think(w, e, dt, dx, dy, d) {
  e.clock -= dt;
  if (e.t.boss) { boss(w, e, dt, dx, dy, d); return; }
  m.x = dx; m.y = dy; m.v = e.speed;
  MOVES[e.type]?.(w, e, dt, m, d);
  if (!e.alive) return;
  e.x += m.x * m.v * dt; e.y += m.y * m.v * dt;
  const look = m.v > 0 && e.type !== 'spitter';
  turn(e, look ? m.x : dx, look ? m.y : dy, dt, e.type === 'koloss' ? AI.shield.turn : 9);
}

// ---------- Bosse ----------
// Angriffe je Phase, der Reihe nach. Ab Phase 2 beschwören sie den Schwarm, ab Phase 3 häufen sich Schockwellen.
const PATTERNS = {
  mech: [['salvo', 'charge', 'salvo', 'mortar'], ['charge', 'shock', 'salvo', 'summon', 'mortar'], ['shock', 'charge', 'charge', 'mortar', 'summon', 'salvo']],
  queen: [['wreath', 'rain', 'summon', 'rays'], ['rays', 'shock', 'wreath', 'rain', 'summon'], ['shock', 'wreath', 'rays', 'summon', 'rain', 'shock']],
};
const RAGE = [1, 0.8, 0.62]; // Pause zwischen Angriffen
export const phaseOf = (e) => (e.hp > e.maxHp * 0.66 ? 0 : e.hp > e.maxHp * 0.33 ? 1 : 2);

/** Ringe, die nacheinander von innen nach außen einschlagen: Wer mitläuft, bleibt heil. */
function shock(w, e, rings) { for (let i = 0; i < rings; i++) w.circle(e.x, e.y, (i + 1) * 150, 1.05, e.dmg, { inner: i * 150, delay: i * 0.6 }); }

const ATTACKS = {
  salvo(w, e, a) {
    const n = 5 + Math.min(4, e.tier) + e.phase;
    for (let i = 0; i < n; i++) w.foeShot(e.x + Math.cos(a) * 50, e.y + Math.sin(a) * 50, a + (i - (n - 1) / 2) * 0.2, 265, e.dmg * 0.5);
    w.fx.foeFire(e);
    return 0.5;
  },
  charge(w, e, a) { w.lane(e.x, e.y, a, 660, e.r, 0.85, 0, e); w.fx.telegraph(e); return 0.9; },
  mortar(w, e) {
    const { p } = w;
    for (let i = 0; i < 4 + e.tier + e.phase; i++) {
      const b = w.rnd() * TAU, q = i ? 90 + w.rnd() * 140 : 0;
      w.circle(p.x + p.vx * 0.4 + Math.cos(b) * q, p.y + p.vy * 0.4 + Math.sin(b) * q, 74, 1.05 + i * 0.13, e.dmg);
    }
    w.fx.telegraph(e);
    return 1.1;
  },
  shock(w, e) { shock(w, e, 3); w.fx.telegraph(e); return 1.7; },
  summon(w, e, a) {
    for (let i = 0; i < 3; i++) w.pack(e.x + Math.cos(a + (i - 1) * 1.3) * 90, e.y + Math.sin(a + (i - 1) * 1.3) * 90, 5 + e.tier + e.phase * 2, 40);
    w.fx.brood(e);
    return 0.8;
  },
  wreath(w, e) { // Kugelkranz mit wandernder Lücke
    const n = 22 + e.tier * 3, gap = Math.floor(w.rnd() * n);
    for (let i = 0; i < n; i++) if ((i - gap + n) % n > 2) w.foeShot(e.x, e.y, (i / n) * TAU, 180, e.dmg * 0.55, 9);
    w.fx.foeFire(e);
    return 0.9;
  },
  rain(w, e) {
    const { p } = w;
    w.circle(p.x, p.y, 105, 1.15, e.dmg * 1.1);
    for (let i = 0; i < 5 + e.tier + e.phase; i++) { const b = w.rnd() * TAU, q = 150 + w.rnd() * 190; w.circle(p.x + Math.cos(b) * q, p.y + Math.sin(b) * q, 78, 1.15 + i * 0.12, e.dmg); }
    w.fx.telegraph(e);
    return 1.3;
  },
  rays(w, e, a) {
    for (let i = -1 - (e.phase > 1); i <= 1 + (e.phase > 1); i++) w.lane(e.x, e.y, a + i * 0.42, 780, 30, 1.15, e.dmg * 1.2);
    w.fx.telegraph(e);
    return 1.35;
  },
};

function boss(w, e, dt, dx, dy, d) {
  const { p } = w, phase = phaseOf(e);
  if (e.guard > 0) e.guard -= dt;
  if (phase > e.phase) { // Phasenwechsel: kurz geschützt, ruft den Schwarm, Schockwelle
    e.phase = phase; e.attack = 0; e.guard = BOSS.guard; e.mode = WINDUP; e.clock = 1.5;
    w.dropZones();
    ATTACKS.summon(w, e, Math.atan2(dy, dx));
    shock(w, e, 2);
    w.fx.phase(e);
    return;
  }
  if (e.mode === DASH) {
    e.x += e.dx * 880 * dt; e.y += e.dy * 880 * dt;
    turn(e, e.dx, e.dy, dt, 9);
    if (d < e.r + p.r + 8) w.hurt(e.dmg);
    if (e.clock <= 0) { e.mode = RUN; e.clock = 1.4 * RAGE[phase]; w.fx.slam(e.x, e.y, 90); }
    return;
  }
  if (e.mode === WINDUP) {
    turn(e, dx, dy, dt, 2);
    if (e.clock <= 0) { e.mode = RUN; e.clock = 1.6 * RAGE[phase]; }
    return;
  }
  const v = e.speed * (d > Math.min(w.viewW, w.viewH) * 0.6 ? 2.4 : 1) * (d < e.r + 30 ? 0.2 : 1);
  e.x += dx * v * dt; e.y += dy * v * dt;
  turn(e, dx, dy, dt, 3);
  if (e.clock > 0 || d > 760) return;
  const list = PATTERNS[e.type][phase];
  e.mode = WINDUP;
  e.clock = ATTACKS[list[e.attack++ % list.length]](w, e, Math.atan2(dy, dx));
}
