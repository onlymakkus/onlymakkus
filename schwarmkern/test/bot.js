// Einfache Testspieler, um die Schwierigkeit zu messen:
//   node test/bot.js [Läufe] [bot] [Laborstufe] [Startwaffe]
import { World } from '../src/world.js';
import { draw, take } from '../src/upgrades.js';
import { emptyLab, TRACKS } from '../src/meta.js';
import { arm } from '../src/waves.js';
import { cast } from '../src/skills.js';
import { SKILLS } from '../src/balance.js';
import { pathToFileURL } from 'node:url';

const TAU = Math.PI * 2;
export const seeded = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
export const silent = new Proxy({}, { get: () => () => {} });

/** Bewertet 16 Richtungen: weg von Gefahr, hin zu Beute. care 0..1 ist die Sorgfalt. */
function steer(w, input, care) {
  const { p } = w;
  let best = -Infinity, bx = 0, by = 0;
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * TAU, go = i < 16 ? 1 : 0, x = Math.cos(a) * go, y = Math.sin(a) * go;
    let v = 0;
    for (const t of [0.25, 0.6]) {
      const px = p.x + x * p.speed * t, py = p.y + y * p.speed * t;
      for (const e of w.near(px, py, 95)) { const d = Math.hypot(e.x - px, e.y - py) - e.r - p.r; v -= (e.dmg + (e.type === 'sprinter' ? 25 : 0)) * Math.max(0.05, 1 - d / 95) ** 2 * (d < 0 ? 3 : 1); }
      if (care) {
        for (let k = 0; k < w.zones.n; k++) {
          const z = w.zones.items[k];
          if (z.t < -0.2) continue;
          let d;
          if (z.line) { const s = Math.max(0, Math.min(z.len, (px - z.x) * z.dx + (py - z.y) * z.dy)); d = Math.hypot(px - z.x - z.dx * s, py - z.y - z.dy * s); } else d = Math.hypot(px - z.x, py - z.y);
          if (d < z.r + p.r && d > z.inner - p.r) v -= 60 * care;
        }
        for (let k = 0; k < w.foeShots.n; k++) { const s = w.foeShots.items[k]; if (Math.hypot(s.x + s.vx * t - px, s.y + s.vy * t - py) < 34) v -= 40 * care; }
      }
    }
    const px = p.x + x * 90, py = p.y + y * 90;
    let loot = 0;
    for (let k = 0; k < w.orbs.n; k++) { const o = w.orbs.items[k], d = Math.hypot(o.x - px, o.y - py); if (d < 420) loot += (o.coin ? 6 : 1.2) / (40 + d); }
    v += Math.min(20, loot * 28);
    if (w.boss) { const d = Math.hypot(px - w.cage.x, py - w.cage.y); if (d > 430) v -= (d - 430) * 0.3; }
    v += (x * input.x + y * input.y) * 1.5;
    if (v > best) { best = v; bx = x; by = y; }
  }
  input.x = bx; input.y = by;
}
export const BOTS = {
  steht: { move: false, skills: false, care: 0, every: 1 },
  laeufer: { move: true, skills: false, care: 0, every: 16 },
  geuebt: { move: true, skills: true, care: 0.6, every: 12 },
  profi: { move: true, skills: true, care: 1, every: 6, arm: true },
};

export function play({ bot = 'geuebt', seed = 1, lab = emptyLab(), limit = 1500, onWave } = {}) {
  const rnd = seeded(seed * 7919 + 13), w = new World(silent, rnd), b = BOTS[bot], input = { x: 0, y: 0 };
  w.reset(lab);
  let tick = 0, seen = 0;
  while (!w.over && w.time < limit) {
    while (w.levelUps > 0) {
      w.levelUps--;
      const hand = draw(w.p, 3, rnd), rate = (c) => (c.kind === 'evo' ? 9 : c.kind === 'weapon' ? 3 : c.key === 'repair' ? (w.p.hp < w.p.maxHp * 0.5 ? 4 : 1) : c.kind === 'risk' ? 0.5 : c.hint && Object.keys(w.p.weapons).length ? 2.4 : 2) + rnd() * 1.6 + (c.rare ? 1 : 0);
      take(w, hand.map((c) => [rate(c), c]).sort((x, y) => y[0] - x[0])[0][1]);
    }
    if (b.move && tick % b.every === 0) steer(w, input, b.care);
    if (b.skills && tick % 10 === 0) {
      const { p } = w, close = w.near(p.x, p.y, 130).length;
      if (close > 9 || (p.hp < p.maxHp * 0.5 && close > 4)) cast(w, 'emp');
      if (w.boss || close > 7) cast(w, 'over');
      if (p.hp < p.maxHp * 0.55) cast(w, 'stasis');
    }
    if (b.arm && w.flow.phase === 'rest' && !w.flow.armed && w.p.hp > w.p.maxHp * 0.8) arm(w);
    w.update(1 / 60, input);
    if (w.wave !== seen) { seen = w.wave; onWave?.(w); }
    tick++;
  }
  return w;
}
export function labAt(level, start = 'plasma') {
  const lab = emptyLab();
  for (const { key } of TRACKS) if (level) lab.tracks[key] = level;
  lab.start = start;
  return lab;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [runs = 12, bot = 'geuebt', level = 0, start = 'plasma'] = process.argv.slice(2);
  const all = [];
  for (let s = 1; s <= +runs; s++) { const w = play({ bot, seed: s, lab: labAt(+level, start) }); all.push(w); }
  const mid = (f) => { const v = all.map(f).sort((a, b) => a - b); return v[v.length >> 1]; };
  console.log(`${bot.padEnd(8)} Labor ${level} ${start.padEnd(7)} Welle ${all.map((w) => w.wave).sort((a, b) => a - b).join(' ')} | Median: ${Math.round(mid((w) => w.time))} s, Stufe ${mid((w) => w.p.level)}, ${mid((w) => w.kills)} Kills, ${mid((w) => w.splinters)} Splitter, ${mid((w) => w.tally.evolutions)} Evolutionen`);
}
