// Die automatischen Waffen. Sie wirken nur auf die Welt, gezeichnet wird in renderer.js.
import { WEAPONS } from './balance.js';

const TAU = Math.PI * 2;
const RANGE = 640;
const targets = [];
/** Punkte des letzten Kettenblitzes: x, y, x, y … */
const arc = new Float32Array(40);

export const newArms = () => ({
  plasma: { t: 0, kick: 0, side: 0 }, saw: { angle: 0 }, chain: { t: 0 }, rail: { t: 0 }, kryo: { t: 0, tick: 0 }, turret: { t: 0, next: 0, angle: 0 },
});
/** Werte einer Waffe auf ihrer aktuellen Stufe, null wenn sie fehlt */
export function specs(p, key) {
  const lv = p.weapons[key];
  return !lv ? null : p.evolved[key] ? WEAPONS[key].evo : WEAPONS[key].levels[lv - 1];
}

export function updateWeapons(w, dt) {
  const { p } = w, fast = dt * p.mods.rate * (p.skills.over.on > 0 ? 2 : 1);
  aim(w, dt);
  plasma(w, fast, dt);
  saw(w, fast);
  chain(w, fast);
  rail(w, fast);
  kryo(w, dt);
  turret(w, fast, dt);
}
const damage = (p, c) => c.dmg * p.mods.dmg;

/** Die n nächsten Ziele im Bild. Wer zielt, blinkt oder Elite ist, rückt vor. */
function nearest(w, n) {
  const { p } = w, { items } = w.enemies;
  targets.length = 0;
  for (let i = 0; i < w.enemies.n; i++) {
    const e = items[i];
    if (!e.alive) continue;
    let d = Math.hypot(e.x - p.x, e.y - p.y) - e.r;
    if (d > RANGE || Math.abs(e.x - p.x) > w.viewW / 2 + 30 || Math.abs(e.y - p.y) > w.viewH / 2 + 30) continue;
    if (e.t.boss) d *= 0.6; else if (e.mode === 2) d *= 0.6; else if (e.elite) d *= 0.75;
    e.rank = d;
    if (targets.length === n && d >= targets[n - 1].rank) continue;
    let k = Math.min(targets.length, n - 1);
    if (targets.length < n) targets.push(e);
    while (k > 0 && targets[k - 1].rank > d) { targets[k] = targets[k - 1]; k--; }
    targets[k] = e;
  }
  return targets;
}
function aimAt(p, e) {
  const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
  p.aimX = (e.x - p.x) / d;
  p.aimY = (e.y - p.y) / d;
}
function aim(w, dt) {
  const { p } = w;
  if (w.aimMode !== 'manual' && !p.weapons.plasma) { const [e] = nearest(w, 1); if (e) aimAt(p, e); }
  let turn = Math.atan2(p.aimY, p.aimX) - p.face;
  turn -= Math.round(turn / TAU) * TAU;
  p.face += turn * Math.min(1, dt * 16);
}
function shoot(w, x, y, a, look, dmg, { speed, pierce = 0, blast = 0, r = 5, life = 1.25 }) {
  const s = w.shots.spawn();
  if (!s) return;
  s.x = x; s.y = y; s.vx = Math.cos(a) * speed; s.vy = Math.sin(a) * speed; s.angle = a; s.look = look; s.r = r;
  s.dmg = dmg; s.pierce = w.p.skills.over.on > 0 ? s.hits.length - 1 : pierce; s.blast = blast; s.life = life; s.hitCount = 0;
}

function plasma(w, fast, dt) {
  const { p } = w, c = specs(p, 'plasma'), g = p.arms.plasma, manual = w.aimMode === 'manual';
  g.kick = Math.max(0, g.kick - dt * 9);
  if (!c || (g.t -= fast) > 0) return;
  const list = manual ? null : nearest(w, c.shots);
  if (!manual && !list.length) return;
  g.t = c.cd;
  g.kick = 1;
  g.side = 1 - g.side;
  if (!manual) aimAt(p, list[0]);
  const base = Math.atan2(p.aimY, p.aimX);
  for (let i = 0; i < c.shots; i++) {
    // Weniger Ziele als Läufe: Die übrigen Schüsse fächern sich um das erste.
    const e = manual ? null : list[i], a = e ? Math.atan2(e.y - p.y, e.x - p.x) : base + (i - (manual ? (c.shots - 1) / 2 : 0)) * 0.17;
    const side = ((g.side + i) % 2 ? 1 : -1) * 6;
    shoot(w, p.x + Math.cos(a) * 18 - Math.sin(a) * side, p.y + Math.sin(a) * 18 + Math.cos(a) * side, a, c.blast ? 1 : 0, damage(p, c), { speed: 570, pierce: c.pierce, blast: (c.blast || 0) * p.mods.area, r: c.blast ? 11 : 5 });
  }
  w.fx.shoot(p, base, !!c.blast);
}

/** Lage des i-ten Sägeblatts: x, y. Evolviert laufen zwei gegenläufige Ringe. */
const blade = { x: 0, y: 0, a: 0 };
export function bladeAt(p, c, i) {
  const s = p.arms.saw, outer = p.evolved.saw && i % 2, n = p.evolved.saw ? (outer ? Math.floor(c.count / 2) : Math.ceil(c.count / 2)) : c.count, k = p.evolved.saw ? i >> 1 : i;
  const a = (outer ? -s.angle * 0.8 : s.angle) + (k / n) * TAU, r = c.radius * p.mods.area * (outer ? 1.65 : 1);
  blade.x = p.x + Math.cos(a) * r; blade.y = p.y + Math.sin(a) * r; blade.a = a;
  return blade;
}
function saw(w, fast) {
  const { p } = w, c = specs(p, 'saw'), s = p.arms.saw;
  if (!c) return;
  s.angle = (s.angle + WEAPONS.saw.spin * fast) % (TAU * 5);
  for (let i = 0; i < c.count; i++) {
    const { x, y, a } = bladeAt(p, c, i), kx = Math.cos(a) * 100, ky = Math.sin(a) * 100;
    for (const e of w.near(x, y, p.evolved.saw ? 24 : 17)) {
      if (w.time < e.sawAt) continue;
      e.sawAt = w.time + 0.32;
      w.fx.grind(x, y);
      w.hit(e, damage(p, c), 'saw', kx, ky);
    }
  }
}

function chain(w, fast) {
  const { p } = w, c = specs(p, 'chain'), s = p.arms.chain;
  if (!c || (s.t -= fast) > 0) return;
  let x = p.x, y = p.y, n = 0, reach = 300 * p.mods.area;
  arc[n++] = x; arc[n++] = y - 18;
  for (let j = 0; j < c.jumps && n < arc.length; j++) {
    let best = null, bestD = Infinity;
    for (const e of w.near(x, y, reach)) {
      if (e.chainAt === w.time) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bestD) { bestD = d; best = e; }
    }
    if (!best) break;
    best.chainAt = w.time;
    x = best.x; y = best.y; reach = 155 * p.mods.area;
    arc[n++] = x; arc[n++] = y - 8;
    w.hit(best, damage(p, c), 'chain');
    if (c.blast && j % 3 === 0) w.blast(x, y, c.blast * p.mods.area, damage(p, c) * 0.4, 'storm');
  }
  s.t = n > 2 ? c.cd : 0.2;
  if (n > 2) w.fx.chain(arc, n / 2, !!c.blast);
}

/** Railgun: eine Linie durch alles. Sie sucht sich Bosse, Elite und Artillerie. */
function rail(w, fast) {
  const { p } = w, c = specs(p, 'rail'), s = p.arms.rail;
  if (!c || (s.t -= fast) > 0) return;
  let best = null, score = 0;
  for (let i = 0; i < w.enemies.n; i++) {
    const e = w.enemies.items[i], d = Math.hypot(e.x - p.x, e.y - p.y);
    if (!e.alive || d > RANGE) continue;
    const v = (e.t.boss ? 9 : e.elite ? 6 : e.type === 'spitter' ? 4 : e.t.big ? 3 : 1) - d / 600;
    if (v > score) { score = v; best = e; }
  }
  if (w.aimMode !== 'manual' && !best) { s.t = 0.2; return; }
  s.t = c.cd;
  const a = w.aimMode === 'manual' ? Math.atan2(p.aimY, p.aimX) : Math.atan2(best.y - p.y, best.x - p.x);
  const dx = Math.cos(a), dy = Math.sin(a), len = WEAPONS.rail.length, half = (c.width * p.mods.area) / 2;
  for (let i = 0; i < w.enemies.n; i++) {
    const e = w.enemies.items[i], ex = e.x - p.x, ey = e.y - p.y, along = ex * dx + ey * dy;
    if (e.alive && along > 0 && along < len && Math.abs(ex * dy - ey * dx) < e.r + half) w.hit(e, damage(p, c), 'rail', dx * 120, dy * 120);
  }
  w.fx.rail(p.x + dx * 24, p.y + dy * 24, dx, dy, len, half * 2, !!p.evolved.rail);
}

function kryo(w, dt) {
  const { p } = w, c = specs(p, 'kryo'), s = p.arms.kryo;
  if (!c || (s.tick -= dt) > 0) return;
  s.tick = 0.25;
  const r = c.radius * p.mods.area, freeze = c.freeze && (s.t -= 0.25) <= 0;
  if (freeze) { s.t = WEAPONS.kryo.freezeEvery; w.fx.freeze(p, r); }
  for (const e of w.near(p.x, p.y, r)) {
    e.chill = c.slow; e.chillFor = 0.4;
    if (freeze && !e.t.boss) e.stun = Math.max(e.stun, c.freeze);
    w.hit(e, damage(p, c) * 0.25, 'cold');
  }
}

/** Lage der i-ten Splitter-Drohne */
const post = { x: 0, y: 0 };
export function droneAt(p, c, i) {
  const a = p.arms.turret.angle + (i / c.count) * TAU;
  post.x = p.x + Math.cos(a) * 62; post.y = p.y + Math.sin(a) * 50;
  return post;
}
function turret(w, fast, dt) {
  const { p } = w, c = specs(p, 'turret'), s = p.arms.turret;
  s.angle = (s.angle + dt * 0.9) % TAU;
  if (!c || (s.t -= fast) > 0) return;
  const list = nearest(w, c.count);
  if (!list.length) { s.t = 0.1; return; }
  s.t = c.cd / c.count; // reihum statt im Takt
  s.next = (s.next + 1) % c.count;
  const { x, y } = droneAt(p, c, s.next), e = list[s.next % list.length], a = Math.atan2(e.y - y, e.x - x);
  shoot(w, x, y, a, 2, damage(p, c), { speed: 680, pierce: p.evolved.turret ? 2 : 0, life: 1 });
  w.fx.shard(x, y);
}
