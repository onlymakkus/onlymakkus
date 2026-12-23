// Spielt ROVER-9 ohne Grafik durch: sucht Wege, kämpft, redet und kauft ein.
import { Game } from '../src/game.js';
import { fresh } from '../src/storage.js';
import { W, H, POI, RELAYS, ORBS, MOSS, SCANS, SOLIDS, CRATES, BARRIER, depth, dist } from '../src/world.js';

const G = 16, NX = W / G, NY = Math.ceil(H / G), R = 13;
// Figuren und Kisten zählen hier als Hindernis, auch wenn Kisten zerbrechen.
const block = [...SOLIDS, ...CRATES.map((c) => ({ ...c, r: 15 })), ...[POI.nimbus, POI.gardener, POI.piep].map((n) => ({ ...n, r: 16 }))];
const open = new Uint8Array(NX * NY);
for (let j = 0; j < NY; j++) {
  for (let i = 0; i < NX; i++) {
    const x = (i + 0.5) * G, y = (j + 0.5) * G;
    open[j * NX + i] = depth(x, y) < -R - 1 && block.every((s) => Math.hypot(s.x - x, s.y - y) > s.r + R + 1) ? 1 : 0;
  }
}
const cell = (p) => Math.floor(p.y / G) * NX + Math.floor(p.x / G);
/** Entfernungsfeld vom Ziel aus */
export function field(to, barrier = false, reach = 0) {
  const d = new Int32Array(NX * NY).fill(-1), queue = [];
  for (let n = 0; n < d.length; n++) {
    const x = ((n % NX) + 0.5) * G, y = (Math.floor(n / NX) + 0.5) * G;
    if (open[n] && Math.hypot(x - to.x, y - to.y) < Math.max(reach, G)) { d[n] = 0; queue.push(n); }
  }
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q];
    for (const m of [n - 1, n + 1, n - NX, n + NX]) {
      if (!open[m] || d[m] >= 0) continue;
      const x = ((m % NX) + 0.5) * G, y = (Math.floor(m / NX) + 0.5) * G;
      if (barrier && Math.abs(x - BARRIER.x) < BARRIER.half && Math.abs(y - BARRIER.y) < 30) continue;
      d[m] = d[n] + 1;
      queue.push(m);
    }
  }
  return d;
}
export const reachable = (from, to, barrier, reach) => field(to, barrier, reach)[cell(from)] >= 0;

export function play({ skill = 1, limit = 900 } = {}) {
  const log = [], save = fresh();
  const game = new Game(save, (type, data) => { if (type === 'note') log.push([Math.round(save.time), data]); });
  let key = '', map = null, time = 0;
  const go = (to, reach) => {
    const k = `${Math.round(to.x)},${Math.round(to.y)},${reach},${game.barrier}`;
    if (k !== key) { key = k; map = field(to, game.barrier, reach); }
    const p = game.player, n = cell(p);
    let best = null, low = map[n] < 0 ? 1e9 : map[n];
    for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
      const m = n + dx + dy * NX;
      if (dx && dy && map[n] >= 0 && (map[n + dx] < 0 || map[n + dy * NX] < 0)) continue;
      if (map[m] >= 0 && map[m] < low) { low = map[m]; best = { x: ((m % NX) + 0.5) * G, y: (Math.floor(m / NX) + 0.5) * G }; }
    }
    const aim = best || to, l = dist(aim, p) || 1;
    return { mx: (aim.x - p.x) / l, my: (aim.y - p.y) / l };
  };
  const wish = () => {
    const s = save;
    if (!s.intro) return [POI.nimbus, 50, true];
    if (s.mug === 2) return [POI.nimbus, 50, true];
    const price = { pulse: [12, 24], cell: [16, 30], emp: [10, 26], magnet: [10] };
    const next = ['pulse', 'emp', 'cell', 'magnet', 'pulse', 'cell'].find((u) => s.scrap >= (price[u][s.up[u]] ?? 1e9));
    if (next && s.scrap >= 26) return [POI.bench, 60, true];
    for (const i of [0, 1]) {
      if (s.relays[i]) continue;
      if (i === 0 && s.garden === 0) return [POI.gardener, 50, true];
      if (i === 1 && s.piep === 0) return [POI.piep, 45, true];
      const foe = game.enemies.find((e) => !e.dead && ((i === 0 && e.tag === 'bed') || (i === 1 && e.tag === 'piep')));
      if (foe) return [foe, 30, false];
      if (i === 1 && s.piep === 1) return [POI.piep, 45, true];
      const orb = ORBS.find((o, k) => o.relay === i && !s.orbs.includes(k));
      if (orb) return [orb, 16, false];
      if (i === 0 && s.moss.length < 7) return [MOSS.find((_, k) => !s.moss.includes(k)), 16, false];
      if (i === 0 && s.garden === 1) return [POI.gardener, 50, true];
      return [RELAYS[i], 60, true];
    }
    if (s.mug < 2) return [POI.mug, 16, false];
    if (s.scans.length < SCANS.length) return [SCANS.find((o) => !s.scans.includes(o.id)), 40, true];
    if (!s.boss) return [game.boss, 60, false];
    if (!s.relays[2]) return [RELAYS[2], 60, true];
    return [POI.tower, 90, true];
  };
  while (!save.done && time < limit) {
    time += 1 / 60;
    const input = { mx: 0, my: 0 };
    if (game.mode === 'talk') game.advance();
    else if (game.mode === 'bench') { for (const u of ['pulse', 'emp', 'cell', 'magnet', 'pulse', 'cell', 'emp']) game.buy(u); game.closeBench(); } else if (game.mode === 'play') {
      const p = game.player, [to, reach, act] = wish();
      const foe = game.enemies.filter((e) => !e.dead && !e.calm && dist(e, p) < 230).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (dist(to, p) <= reach && act && game.spot()) input.act = true;
      else Object.assign(input, go(to, act ? reach - 6 : reach));
      if (foe) {
        const d = dist(foe, p), nx = (foe.x - p.x) / d, ny = (foe.y - p.y) / d;
        const danger = foe.mode === 'rush' || foe.mode === 'charge' || (foe.mode === 'aim' && foe.wait < 0.2) || (foe.ring && Math.abs(foe.ring - d) < 45);
        if (danger && skill > 0) { Object.assign(input, foe.ring ? { mx: nx, my: ny } : { mx: -ny, my: nx }); input.dash = Math.random() < 0.3 * skill; }
        else if (d > foe.r + 30) Object.assign(input, go(foe, foe.r + 24));
        else Object.assign(input, { mx: -nx * 0.7, my: -ny * 0.7, aim: { x: foe.x, y: foe.y } });
        input.aim ||= { x: foe.x, y: foe.y };
        input.pulse = d < foe.r + 64;
        input.emp = save.up.emp > 0 && Math.random() < 0.1;
      }
    }
    game.update(1 / 60, input);
  }
  return { save, game, log, time };
}
