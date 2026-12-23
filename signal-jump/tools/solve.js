// Sucht für jeden Kurs eine schnelle Fahrt (Strahlsuche über Eingaben) und schreibt sie nach test/fahrten.json.
// Die Tests spielen diese Fahrten nach. Aufruf: npm run loesen [-- kurs-id]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { COURSES } from '../src/levels.js';
import { Sim } from '../src/physics.js';

const FILE = new URL(process.env.ZIEL ?? '../test/fahrten.json', import.meta.url);
const SLICE = 10, WIDTH = +(process.env.BREITE ?? 260);
const all = existsSync(FILE) ? JSON.parse(readFileSync(FILE)) : {};

/** Fortschritt entlang der Route. Gezählt wird nur ab dem letzten erreichten Punkt. */
function progress(course, sim, at) {
  const { route } = course, a = route[at], b = route[at + 1];
  if (!b) return a.sum;
  const len = b.sum - a.sum, d = Math.hypot(b.x - sim.x, (b.y - sim.y) * 0.6, b.z - sim.z);
  return a.sum + len - Math.min(d, len * 1.6);
}

export function solve(course, width = WIDTH, limit = 30) {
  const sim = new Sim(course), { route } = course, input = { mx: 0, mz: 0, jump: false, hop: false, dash: false };
  const byBlock = new Map(route.map((p, i) => [p.block, i]).filter(([b]) => b !== undefined)), byRing = new Map(route.map((p, i) => [p.ring, i]).filter(([r]) => r !== undefined));
  let beam = [{ s: sim.save(), at: 0, score: 0, path: null, act: null }], best = null, furthest = 0;
  for (let slice = 0; slice < (limit * 120) / SLICE && beam.length; slice++) {
    const next = new Map();
    for (const node of beam) {
      const goal = route[Math.min(node.at + 1, route.length - 1)], after = route[Math.min(node.at + 2, route.length - 1)];
      sim.load(node.s);
      const live = goal.block !== undefined ? sim.blocks[goal.block] : goal;
      const aim = Math.atan2(live.x - sim.x, live.z - sim.z), far = Math.atan2(after.x - sim.x, after.z - sim.z);
      for (const dir of [aim, aim + 0.3, aim - 0.3, aim + 0.8, aim - 0.8, far, null]) for (const key of ['', 'h', 'j', 'd']) {
        if (key === 'j' && !node.s.grounded && node.s.jumps < 1 && node.s.air > 0.1) continue;
        if (key === 'd' && (node.s.dashes < 1 || node.s.dashing > 0)) continue;
        if (key === 'h' && !node.s.rising) continue;
        sim.load(node.s);
        input.mx = dir === null ? 0 : Math.round(Math.sin(dir) * 1000) / 1000; input.mz = dir === null ? 0 : Math.round(Math.cos(dir) * 1000) / 1000;
        input.jump = key === 'h' || key === 'j';
        let at = node.at;
        for (let i = 0; i < SLICE && !sim.done && !sim.dead; i++) {
          input.hop = key === 'j' && i === 0; input.dash = key === 'd' && i === 0;
          sim.step(input);
          if (sim.block) at = Math.max(at, byBlock.get(sim.block.id) ?? 0);
          for (const e of sim.events.splice(0)) {
            if (e.type === 'ring') at = Math.max(at, byRing.get(e.index));
            if (e.type === 'pad') at = Math.max(at, byBlock.get(e.pad.block));
          }
        }
        if (sim.dead) continue;
        const act = [input.mx, input.mz, key], leaf = { at, path: node, act };
        if (sim.done) { if (!best || sim.time < best.time) best = { time: sim.time, leaf }; continue; }
        const score = progress(course, sim, at) + Math.hypot(sim.vx, sim.vz) * 0.12 + sim.dashes * 1.5 + sim.jumps;
        const id = [at, Math.round(sim.x / 1.3), Math.round(sim.y), Math.round(sim.z / 1.3), Math.round(sim.vy / 5), sim.dashes, sim.jumps].join();
        const old = next.get(id);
        if (!old || old.score < score) next.set(id, { ...leaf, score, s: sim.save() });
      }
    }
    if (best) break;
    // Je Routenpunkt, am Boden, im Sprung und hoch über einem Pad getrennt, nur eine begrenzte Zahl: sonst verdrängt eine
    // Sackgasse alles, und niemand wartet mehr auf einen Aufzug
    const count = new Map();
    beam = [...next.values()].sort((a, b) => b.score - a.score).filter((n) => { const key = n.at * 3 + (n.s.grounded ? 0 : n.s.y > route[n.at].y + 3 || n.s.vy > 14 ? 1 : 2), c = count.get(key) ?? 0; count.set(key, c + 1); return c < width / 3; }).slice(0, width);
    furthest = Math.max(furthest, ...beam.map((n) => n.at));
  }
  if (!best) return { stuck: true, at: furthest };
  const acts = [];
  for (let n = best.leaf; n.act; n = n.path) acts.push(n.act);
  return { time: best.time, acts: acts.reverse() };
}

/** Spielt eine gefundene Fahrt nach */
export function replay(course, acts, each) {
  const sim = new Sim(course), events = [];
  acts.forEach(([mx, mz, key]) => {
    for (let i = 0; i < SLICE && !sim.done; i++) {
      sim.step({ mx, mz, jump: key === 'h' || key === 'j', hop: key === 'j' && i === 0, dash: key === 'd' && i === 0 });
      events.push(...sim.events.splice(0));
      each?.(sim);
    }
  });
  return { sim, events };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  for (const course of COURSES) {
    if (process.argv[2] && process.argv[2] !== course.id) continue;
    const t0 = Date.now(), r = solve(course);
    console.log(course.id, r.time?.toFixed(3) ?? 'KEIN WEG', r.stuck ? `hängt nach Punkt ${r.at}` : '', `${course.length.toFixed(0)} m`, `(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    if (!r.time) continue;
    const { sim, events } = replay(course, r.acts), visited = new Set(events.filter((e) => e.type === 'land' || e.type === 'pad').map((e) => e.block?.id ?? e.pad.block));
    console.log('   nachgespielt', sim.done, sim.time.toFixed(3), 'Tore', sim.splits.map((s) => s.toFixed(1)).join(' '), 'übersprungen:', course.route.filter((p) => p.block !== undefined && p.block && !visited.has(p.block)).map((p) => p.block).join(' ') || '–');
    all[course.id] = { time: +sim.time.toFixed(4), acts: r.acts };
    writeFileSync(FILE, JSON.stringify(all));
  }
}
