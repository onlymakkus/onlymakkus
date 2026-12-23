// Alle Waffen des Spielers. Sie wirken nur auf die Welt, gezeichnet wird in render.js.
const TAU = Math.PI * 2;
const RANGE = 640;
const targets = [];
/** Punkte des letzten Kettenblitzes: x, y, x, y … */
const arc = new Float32Array(40);

export function updateWeapons(w, dt, input) {
  gun(w, dt);
  saws(w, dt);
  laser(w, dt);
  chain(w, dt);
  nova(w, dt);
  if (input.emp) fireEmp(w);
}

/** Die n nächsten Ziele. Was ohnehin eingesogen wird, kommt zuletzt dran. */
function nearest(w, n) {
  const { p, appetite } = w, { items } = w.enemies;
  targets.length = 0;
  for (let i = 0; i < w.enemies.n; i++) {
    const e = items[i];
    if (!e.alive) continue;
    let d = Math.hypot(e.x - p.x, e.y - p.y) - e.r;
    if (d > RANGE || Math.abs(e.x - p.x) > w.viewW / 2 + 30 || Math.abs(e.y - p.y) > w.viewH / 2 + 30) continue;
    if (e.t.boss) d *= 0.45; else if (e.maxHp <= appetite) d = d * 1.6 + 60;
    e.rank = d;
    if (targets.length === n && d >= targets[n - 1].rank) continue;
    let k = Math.min(targets.length, n - 1);
    if (targets.length < n) targets.push(e);
    while (k > 0 && targets[k - 1].rank > d) { targets[k] = targets[k - 1]; k--; }
    targets[k] = e;
  }
  return targets;
}

function gun(w, dt) {
  const { p } = w, g = p.gun, manual = w.aimMode === 'manual';
  g.kick = Math.max(0, g.kick - dt * 9);
  g.timer -= dt;
  if (g.timer <= 0) {
    const list = manual ? null : nearest(w, g.shots);
    if (manual || list.length) {
      g.timer = g.cooldown;
      g.kick = 1;
      g.side = 1 - g.side;
      if (!manual) aimAt(p, list[0]);
      const base = Math.atan2(p.aimY, p.aimX);
      for (let i = 0; i < g.shots; i++) {
        // Weniger Ziele als Läufe: Die übrigen Schüsse fächern sich um das erste.
        const e = manual ? null : list[i];
        const a = e ? Math.atan2(e.y - p.y, e.x - p.x) : base + (i - (manual ? (g.shots - 1) / 2 : 0)) * 0.17;
        shoot(w, a, i);
      }
      w.fx.shoot(p, base);
    }
  }
  const want = Math.atan2(p.aimY, p.aimX);
  let turn = want - p.face;
  turn -= Math.round(turn / TAU) * TAU;
  p.face += turn * Math.min(1, dt * 16);
}
function aimAt(p, e) {
  const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
  p.aimX = (e.x - p.x) / d;
  p.aimY = (e.y - p.y) / d;
}
function shoot(w, a, i) {
  const { p } = w, g = p.gun, s = w.shots.spawn();
  if (!s) return;
  const side = ((g.side + i) % 2 ? 1 : -1) * 6;
  s.x = p.x + Math.cos(a) * 18 - Math.sin(a) * side;
  s.y = p.y + Math.sin(a) * 18 + Math.cos(a) * side;
  s.vx = Math.cos(a) * g.speed; s.vy = Math.sin(a) * g.speed;
  s.angle = a; s.dmg = g.dmg; s.pierce = Math.min(7, g.pierce); s.life = 1.25; s.hitCount = 0;
}

function saws(w, dt) {
  const { p } = w, s = p.saw;
  if (!s.count) return;
  s.angle = (s.angle + s.spin * dt) % TAU;
  for (let i = 0; i < s.count; i++) {
    const a = s.angle + (i / s.count) * TAU, x = p.x + Math.cos(a) * s.radius, y = p.y + Math.sin(a) * s.radius;
    for (const e of w.near(x, y, 17)) {
      if (w.time < e.sawAt) continue;
      e.sawAt = w.time + 0.32;
      w.fx.grind(x, y);
      w.hit(e, s.dmg, Math.cos(a) * 90, Math.sin(a) * 90);
    }
  }
}

function laser(w, dt) {
  const { p } = w, l = p.laser;
  if (!l.count) return;
  l.angle = (l.angle + l.spin * dt) % TAU;
  const list = w.near(p.x, p.y, l.length);
  for (let i = 0; i < l.count; i++) {
    const a = l.angle + (i / l.count) * TAU, dx = Math.cos(a), dy = Math.sin(a);
    for (const e of list) {
      if (!e.alive || w.time < e.laserAt) continue;
      const ex = e.x - p.x, ey = e.y - p.y;
      if (ex * dx + ey * dy < 0 || Math.abs(ex * dy - ey * dx) > e.r + 7) continue;
      e.laserAt = w.time + 0.12;
      w.hit(e, l.dmg);
    }
  }
}

function chain(w, dt) {
  const { p } = w, c = p.chain;
  if (!c.jumps || (c.timer -= dt) > 0) return;
  let x = p.x, y = p.y, n = 0, reach = 300;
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
    x = best.x; y = best.y; reach = 150;
    arc[n++] = x; arc[n++] = y - 8;
    w.hit(best, c.dmg);
  }
  c.timer = n > 2 ? c.cooldown : 0.2;
  if (n > 2) w.fx.chain(arc, n / 2);
}

function nova(w, dt) {
  const { p } = w, v = p.nova;
  if (!v.owned || (v.timer -= dt) > 0) return;
  v.timer = v.cooldown;
  shove(w, v.radius, v.dmg, 520, 0);
  w.fx.nova(p, v.radius);
}

export function fireEmp(w) {
  const { p } = w, m = p.emp;
  if (!m.owned || m.charge < m.need) return false;
  m.charge = 0;
  shove(w, m.radius, m.dmg, 260, m.stun);
  w.foeShots.clear();
  w.fx.emp(p, m.radius);
  return true;
}

function shove(w, radius, dmg, force, stun) {
  const { p } = w;
  // Kopie nicht nötig: hit() fragt das Raster nicht ab
  for (const e of w.near(p.x, p.y, radius)) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1, f = force * (1 - 0.4 * Math.min(1, d / radius));
    if (stun) e.stun = stun;
    w.hit(e, dmg, (dx / d) * f, (dy / d) * f);
  }
}
