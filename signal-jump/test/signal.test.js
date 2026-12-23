import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { decode, encode, ghostAt, Recorder } from '../src/ghost.js';
import { COURSES, medalFor } from '../src/levels.js';
import { Sim, STEP, TUNING as T } from '../src/physics.js';
import { runner } from '../tools/laeufer.js';
import { replay } from '../tools/solve.js';

const runs = JSON.parse(readFileSync(new URL('./fahrten.json', import.meta.url)));
const idle = { mx: 0, mz: 0, jump: false, hop: false, dash: false }, ahead = { ...idle, mz: -1 };
const steps = (s) => Math.round(s / STEP);
/** Läuft vom Start geradeaus, bis der Runner die erste Kante verlässt */
function edge() { const sim = new Sim(COURSES[0]); while (sim.grounded) sim.step(ahead); return sim; }
const types = (sim) => sim.events.splice(0).map((e) => e.type);

for (const course of COURSES) {
  test(`${course.name}: ist schaffbar, alle Tore zählen`, () => {
    const { sim, events } = replay(course, runs[course.id].acts);
    assert.ok(sim.done, 'Ziel nicht erreicht, nach Änderungen "npm run loesen" ausführen');
    assert.equal(sim.deaths, 0);
    assert.ok(Math.abs(sim.time - runs[course.id].time) < 0.001);
    assert.equal(events.filter((e) => e.type === 'gate').length, course.gates.length);
    assert.equal(medalFor(course, sim.time), 4);
    assert.ok(course.medals[3] > sim.time * 1.35, 'Obsidian braucht Luft zur Bestfahrt');
  });
  test(`${course.name}: Medaillen und Tore sind stimmig`, () => {
    assert.deepEqual([...course.medals].sort((a, b) => b - a), course.medals);
    for (const g of course.gates) { const sim = new Sim(course); assert.ok(g.spawn.abyss < g.spawn.y - 5); assert.notEqual(sim.below(g.x, g.y, g.z), null); }
  });
}
for (const course of COURSES.slice(0, 4)) {
  test(`${course.name}: geht auch ohne perfekte Eingaben`, () => { const sim = runner(course, { sloppy: 0.3, limit: 90 }); assert.ok(sim.done); assert.ok(sim.deaths <= 2); });
}

test('An jedem Tor kann man gefahrlos stehen bleiben', () => {
  for (const course of COURSES) for (const g of course.gates) {
    const sim = new Sim(course); sim.gate = g.index - 1; Object.assign(sim, { x: g.x, y: g.y, z: g.z });
    for (let i = 0; i < steps(12); i++) sim.step(idle);
    assert.equal(sim.deaths, 0, `${course.name}, Tor ${g.index + 1}`);
  }
});

test('Coyote Time: kurz nach der Kante zählt noch als Absprung, später als Doppelsprung', () => {
  let sim = edge(); for (let i = 0; i < steps(0.1); i++) sim.step(ahead);
  sim.events.length = 0; sim.step({ ...ahead, hop: true, jump: true }); assert.deepEqual(types(sim), ['jump']); assert.equal(sim.jumps, 1);
  sim = edge(); for (let i = 0; i < steps(0.16); i++) sim.step(ahead);
  sim.events.length = 0; sim.step({ ...ahead, hop: true, jump: true }); assert.deepEqual(types(sim), ['double']); assert.equal(sim.jumps, 0);
});

test('Jump Buffering: Sprungtaste kurz vor der Landung springt sofort weiter', () => {
  const sim = new Sim(COURSES[0]);
  sim.step({ ...idle, hop: true, jump: true }); sim.step({ ...idle, hop: true, jump: true }); // beide Sprünge verbraucht
  while (sim.y > 0.9 || sim.vy > 0) sim.step({ ...idle, jump: true });
  sim.events.length = 0; sim.step({ ...idle, hop: true, jump: true });
  assert.equal(sim.grounded, false);
  for (let i = 0; i < steps(T.buffer); i++) sim.step({ ...idle, jump: true });
  assert.deepEqual(types(sim).filter((t) => t !== 'land'), ['jump']); assert.ok(sim.vy > 0);
});

test('Dash: in der Luft einmal, nach der Landung und am Ring wieder', () => {
  const sim = new Sim(COURSES[5]), ring = COURSES[5].rings[0];
  sim.step({ ...idle, hop: true, jump: true }); sim.step({ ...idle, dash: true }); assert.equal(sim.dashes, 0);
  sim.events.length = 0; for (let i = 0; i < steps(0.3); i++) sim.step({ ...idle, dash: i === 40 }); assert.ok(!types(sim).includes('dash'));
  Object.assign(sim, { x: ring.x, y: ring.y - 0.9, z: ring.z, vy: 0, jumps: 0, wantDash: 99 }); sim.step(idle); assert.equal(sim.dashes, 1); assert.equal(sim.jumps, 1);
  sim.reset(); sim.step({ ...idle, dash: true }); assert.equal(sim.dashing > 0, true); while (sim.dashing > 0) sim.step(idle); sim.step(idle); assert.equal(sim.dashes, 1);
});

test('Absturz: nach höchstens einer halben Sekunde wieder am Tor, auch mehrfach', () => {
  const sim = edge();
  for (let n = 1; n <= 3; n++) {
    while (!sim.dead) sim.step(ahead);
    const t = sim.t; while (sim.dead) sim.step(idle);
    assert.ok(sim.t - t <= 0.5); assert.equal(sim.deaths, n); assert.equal(sim.z, COURSES[0].start.z);
  }
});

test('Kacheln brechen nach der Berührung und kommen wieder', () => {
  const course = COURSES[3], sim = new Sim(course), tile = sim.blocks.find((b) => b.crumble);
  Object.assign(sim, { x: tile.x, y: tile.y, z: tile.z });
  for (let i = 0; i < steps(T.crumble + 0.05); i++) sim.step(idle);
  assert.ok(tile.gone); assert.equal(sim.grounded, false);
  sim.reset(); assert.equal(tile.gone, false);
});

test('Neustart ergibt exakt dieselbe Fahrt', () => {
  const sim = new Sim(COURSES[2]), go = () => { for (let i = 0; i < 400; i++) sim.step({ ...ahead, hop: i % 90 === 40, jump: true }); return [sim.x, sim.y, sim.z, sim.t].join(); };
  const a = go(); sim.reset(); assert.equal(go(), a);
});

test('Ghost: Aufnahme übersteht Speichern und trifft die Fahrt', () => {
  const rec = new Recorder(), seen = [];
  rec.add(new Sim(COURSES[1]));
  replay(COURSES[1], runs.auftrieb.acts, (sim) => { rec.add(sim); seen.push([sim.t, sim.x, sim.y, sim.z]); });
  const text = JSON.stringify(encode(rec.data)), data = decode(JSON.parse(text));
  assert.ok(text.length < 12000);
  for (const [t, x, y, z] of seen.filter((_, i) => i % 37 === 0)) { const g = ghostAt(data, t); assert.ok(Math.hypot(g.x - x, g.y - y, g.z - z) < 0.9, `bei ${t.toFixed(2)} s`); }
});
