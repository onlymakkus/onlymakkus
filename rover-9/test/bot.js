// Spielt ROVER-9 ohne Grafik durch: sucht Wege, kämpft, redet, kauft ein und fliegt weiter.
import { Game, worldOf } from '../src/game.js';
import { fresh } from '../src/storage.js';
import { dist, gapTo, seeded } from '../src/world.js';
import { UPGRADES, offer, plateAt } from '../src/combat.js';
import { sector } from '../src/sectors/index.js';

const G = 16, R = 13;
const nets = new Map();
/** Begehbares Raster eines Sektors. Figuren und Kisten zählen als Hindernis, auch wenn Kisten zerbrechen. */
function net(id) {
  if (nets.has(id)) return nets.get(id);
  const world = worldOf(id), def = sector(id), nx = Math.ceil(def.w / G), ny = Math.ceil(def.h / G);
  const block = [...world.solids, ...def.crates.map((c) => ({ ...c, r: 15 })), ...def.people.map((n) => ({ ...n, r: 16 }))], open = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * G, y = (j + 0.5) * G;
    open[j * nx + i] = world.depth(x, y) < -R - 1 && block.every((s) => Math.hypot(s.x - x, s.y - y) > s.r + R + 1) ? 1 : 0;
  }
  const n = { id, nx, ny, open, at: (m) => ({ x: ((m % nx) + 0.5) * G, y: (Math.floor(m / nx) + 0.5) * G }), cell: (p) => Math.floor(p.y / G) * nx + Math.floor(p.x / G) };
  nets.set(id, n);
  return n;
}
const inGate = (g, p) => { const [m, n] = g.vertical ? [p.y - g.y, p.x - g.x] : [p.x - g.x, p.y - g.y]; return Math.abs(m) < g.half && Math.abs(n) < 30; };
/** Entfernungsfeld vom Ziel aus */
export function field(id, to, gates = [], reach = 0) {
  const { nx, ny, open, at } = net(id), size = nx * ny, d = new Int32Array(size).fill(-1), free = open.slice(), queue = new Int32Array(size), far = Math.max(reach, G), steps = [-1, 1, -nx, nx];
  const box = (x, y, hw, hh, each) => { for (let j = Math.max(0, Math.floor((y - hh) / G)); j <= Math.min(ny - 1, Math.floor((y + hh) / G)); j++) for (let i = Math.max(0, Math.floor((x - hw) / G)); i <= Math.min(nx - 1, Math.floor((x + hw) / G)); i++) each(j * nx + i); };
  let end = 0;
  box(to.x, to.y, far, far, (n) => { if (open[n] && dist(at(n), to) < far) { d[n] = 0; queue[end++] = n; } });
  for (const g of gates) box(g.x, g.y, g.half + 40, g.half + 40, (n) => { if (inGate(g, at(n))) free[n] = 0; });
  for (let q = 0; q < end; q++) {
    const n = queue[q];
    for (const s of steps) if (free[n + s] && d[n + s] < 0) { d[n + s] = d[n] + 1; queue[end++] = n + s; }
  }
  return d;
}
export const reachable = (id, from, to, gates, reach) => field(id, to, gates, reach)[net(id).cell(from)] >= 0;

/** thorough: erledigt auch Nebenaufgaben, Truhen und Logs. Sonst nur den Hauptweg. */
export function play({ seed = 1, ...options } = {}) {
  // Fester Zufall: Derselbe Startwert ergibt immer denselben Durchlauf.
  const random = Math.random;
  Math.random = seeded(seed);
  try { return run(options); } finally { Math.random = random; }
}
function run({ save = fresh(), thorough = true, skill = 1, limit = 5400, stopAt = 4 } = {}) {
  const log = [], marks = {}, fights = {}, hits = {};
  let game;
  game = new Game(save, (type, data) => { if (type === 'note') log.push([Math.round(save.time), data]); if (type === 'sound' && data === 'hurt') hits[game?.def.id] = (hits[game.def.id] || 0) + 1; if (type === 'sector') marks[data] ??= Math.round(save.time); });
  let key = '', map = null, time = 0, still = 0, spot = { x: 0, y: 0 }, skip = new Map(), plan = null, planned = -1, shopping = false;
  const ways = new Map();
  const go = (to, reach) => {
    const id = game.def.id, { nx, at, cell } = net(id), k = `${id},${Math.round(to.x / 8)},${Math.round(to.y / 8)},${reach},${game.gates.map((g) => g.id)}`;
    if (k !== key) { key = k; map = field(id, to, game.gates, reach); }
    const p = game.player, n = cell(p);
    let best = null, low = map[n] < 0 ? 1e9 : map[n];
    for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
      const m = n + dx + dy * nx;
      if (dx && dy && map[n] >= 0 && (map[n + dx] < 0 || map[n + dy * nx] < 0)) continue;
      if (map[m] >= 0 && map[m] < low) { low = map[m]; best = at(m); }
    }
    const aim = best || to, l = dist(aim, p) || 1, dir = { mx: (aim.x - p.x) / l, my: (aim.y - p.y) / l };
    // Vor heißen Platten warten, auf warmen nicht stehen bleiben
    for (const h of game.def.hazards || []) {
      const inside = (x, y) => Math.abs(x - h.x) < h.hw + 22 && Math.abs(y - h.y) < h.hh + 22, s = plateAt(h, game.t);
      if (!inside(p.x, p.y) && inside(p.x + dir.mx * 26, p.y + dir.my * 26) && (s.state !== 'off' || (game.t + h.shift) % 3.2 > 0.75)) return { mx: 0, my: 0 };
    }
    return dir;
  };
  const nearest = (list) => list.sort((a, b) => dist(a, game.player) - dist(b, game.player))[0];
  const wish = () => {
    const { def } = game, p = game.player, act = (o, reach = 48) => ({ to: o, reach, act: true }), get = (o) => ({ to: o, reach: 14 });
    const open = (o) => {
      if ((skip.get(o.id) || 0) >= time) return false;
      const k = `${o.id}/${game.gates.map((g) => g.id)}`;
      if (!ways.has(k)) ways.set(k, reachable(def.id, def.spawn, o, game.gates, 40));
      return ways.get(k);
    };
    if (game.room) return { to: game.room, reach: 60 };
    // Einmal losgefahren, bleibt es beim Einkauf. Sonst pendelt der Bot am Rand des Umkreises.
    shopping = UPGRADES.some((u) => offer(save, u).ok) && game.boss.calm && (shopping || dist(p, def.bench) < 700 || save.scrap > 160);
    if (shopping) return act(def.bench, 60);
    if (thorough) {
      const talk = game.marks().filter((m) => game.def.mark(game, m.id) === '?' || !game.flag(`bot:${m.id}`) || (m.id === 'piep' && !game.left('piep')));
      if (talk.length) { const n = nearest(talk); return { ...act(n), seen: `bot:${n.id}` }; }
      const foe = game.enemies.find((e) => !e.dead && (e.tag === 'bed' || e.tag === 'piep'));
      if (foe) return { to: foe, reach: 30 };
      const thing = nearest([...game.items.map((o) => ({ ...get(o), ...o, item: o })), ...game.caches.filter((c) => !c.open).map((o) => ({ ...act(o, 42), ...o })), ...def.logs.filter((o) => !save.logs.includes(o.id)).map((o) => ({ ...act(o, 42), ...o })), ...def.scans.filter((o) => !game.has(`scan:${o.id}`)).map((o) => ({ ...act(o, 40), ...o }))].filter(open));
      if (thing) return thing;
    }
    const { to } = game.goals();
    if (!to) return { to: game.boss.calm ? def.tower : game.boss, reach: 60 };
    const item = game.items.find((o) => o.id === to.id);
    if (item) return { ...get(item), item };
    if (to === def.boss || def.gates.includes(to) || def.rooms?.includes(to)) return { to: to === def.boss ? to : { x: to.x + (to.vertical ? 60 : 0), y: to.y - (to.vertical || def.rooms?.includes(to) ? 0 : 60) }, reach: 40 };
    return act(to, to === def.tower ? 88 : to === def.ship ? 74 : 56);
  };
  while (!save.flags[`lit${stopAt}`] && time < limit) {
    time += 1 / 60;
    let input = { mx: 0, my: 0 };
    if (game.mode === 'talk') game.advance();
    else if (game.mode === 'ship') { if (!game.travel(save.unlockedSectors)) game.closeShip(); } else if (game.mode === 'bench') {
      for (const u of ['pulse', 'cell', 'emp', 'dash', 'gun', 'hammer', 'frost', 'magnet', 'pulse', 'cell', 'emp', 'dash']) game.buy(u);
      for (const u of UPGRADES) game.buy(u.id);
      game.closeBench();
      shopping = false;
    } else if (game.mode === 'play') {
      const p = game.player, w = time - planned > 0.2 || plan.act || plan.item ? ((planned = time), (plan = wish())) : plan;
      const foe = game.enemies.filter((e) => !e.dead && !e.calm && dist(e, p) < (e.boss || e.tag === 'wave' ? 700 : 230)).sort((a, b) => (a.boss ? 60 : 0) + dist(a, p) - dist(b, p) - (b.boss ? 60 : 0))[0];
      if (w.act && dist(w.to, p) <= w.reach + 8 && game.spot()) { input.act = true; if (w.id) skip.set(w.id, time + 5); } else input = go(w.to, w.act ? w.reach - 6 : w.reach);
      if (w.item?.shell > 0 && dist(w.item, p) < 60) { input.pulse = true; input.aim = { x: w.item.x, y: w.item.y }; }
      if (foe) {
        const d = dist(foe, p) || 1, nx = (foe.x - p.x) / d, ny = (foe.y - p.y) / d, aim = { x: foe.x, y: foe.y };
        if (d > foe.r + 30 && (!foe.shield || foe.kind !== 'kryo' || d > 60)) Object.assign(input, go(foe, foe.r + 24), { act: false });
        else Object.assign(input, { mx: -nx * 0.7, my: -ny * 0.7, act: false });
        const rush = ['rush', 'charge', 'lock'].includes(foe.mode) || (foe.mode === 'aim' && foe.wait < 0.2);
        if (rush) Object.assign(input, { mx: -ny, my: nx, dash: Math.random() < 0.3 * skill });
        Object.assign(input, { aim, pulse: d < foe.r + 64, emp: save.tools.emp && Math.random() < 0.1, frost: save.tools.frost && d < 200 && Math.random() < 0.05, hammer: save.tools.hammer && d < foe.r + 70 && Math.random() < 0.1 });
      }
      // Angekündigten Flächen ausweichen, durch Wellen hindurchdashen
      for (const f of game.fields) {
        const d = dist(f, p) || 1;
        if (f.kind === 'wave' && f.t > 0 && d > f.r && d - f.r < 40) Object.assign(input, { mx: (f.x - p.x) / d, my: (f.y - p.y) / d, dash: Math.random() < 0.6 * skill });
        if ((f.kind === 'drop' || f.kind === 'puddle') && d < f.r + 18) Object.assign(input, { mx: (p.x - f.x) / d + 0.01, my: (p.y - f.y) / d, dash: f.kind === 'drop' && f.warn - f.t < 0.15 && Math.random() < skill });
        if (f.kind === 'laser' && f.spin) {
          const near = gapTo(p.x, p.y, f.x, f.y, f.x + Math.cos(f.a) * f.len, f.y + Math.sin(f.a) * f.len), s = Math.sign(f.spin);
          if (near < 46) Object.assign(input, { mx: Math.sin(f.a) * s, my: -Math.cos(f.a) * s, dash: near < 32 && Math.random() < 0.5 * skill });
        }
      }
      for (const s of game.shots) if (!s.ours && dist(s, p) < 46 && Math.random() < 0.12 * skill) Object.assign(input, { mx: -s.vy, my: s.vx, dash: true });
      // Festgefahren? Ein Stück in eine zufällige Richtung.
      if (dist(p, spot) > 30) { spot = { x: p.x, y: p.y }; still = 0; } else if ((still += 1 / 60) > 6) { const a = Math.random() * 7; Object.assign(input, { mx: Math.cos(a), my: Math.sin(a), dash: true, pulse: true }); if (still > 6.5) still = 0; }
    }
    if (game.mode === 'play' && !game.boss.calm) fights[game.def.id] = (fights[game.def.id] || 0) + 1 / 60;
    const seen = input.act && game.mode === 'play' ? plan?.seen : null;
    game.update(1 / 60, input);
    if (seen && game.mode === 'talk') game.set(seen);
  }
  return { save, game, log, marks, fights, hits, time };
}
