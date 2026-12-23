import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOSSES } from '../src/bosses.js';
import { Fight, inZone, TUNING as T } from '../src/combat.js';
import { play, seeded } from './bot.js';

const DT = 1 / 90;
/** Laufender Kampf, dessen Boss stillsteht */
function calm(def = BOSSES[0]) {
  const f = new Fight(def, { rand: seeded(1), intro: 0 });
  f.update(DT); f.boss.resume(1e9);
  f.player.x = 0; f.player.z = f.boss.z + 12;
  return f;
}
const run = (f, s, each) => { const seen = []; for (let t = 0; t < s; t += DT) { each?.(f, t); f.update(DT); seen.push(...f.events.splice(0).map((e) => e.type)); } return seen; };
const blow = (f, o = {}) => f.boss.zone({ x: f.player.x, z: f.player.z, r: 3, warn: 0.5, dmg: 20, ...o });

test('jeder Boss ist zu schaffen und durchläuft alle Phasen', () => {
  for (const def of BOSSES) for (let seed = 1; seed <= 8; seed++) {
    const phases = new Set();
    const f = play(def, { seed, onStep: (f) => { phases.add(f.boss.phase); assert.ok(Number.isFinite(f.player.x + f.player.z + f.boss.x + f.boss.dir + f.boss.limbs.reduce((s, l) => s + l.x + l.y, 0)), def.id); assert.ok(f.bullets.length < 440 && f.zones.length <= 26 && f.waves.length <= 9 && f.beams.length <= 6, `${def.id}: mehr Effekte als Platz`); } });
    assert.equal(f.state, 'won', `${def.id} Start ${seed}`);
    assert.equal(phases.size, def.phases.length);
  }
});
test('Nichtstun überlebt keinen Boss', () => {
  for (const def of BOSSES) for (let seed = 1; seed <= 5; seed++) assert.equal(play(def, { seed, skill: 0, attack: false, max: 150 }).state, 'lost', def.id);
});
test('jeder Angriff jedes Bosses läuft durch und bedroht den Wächter', () => {
  for (const def of BOSSES) def.phases.forEach((phase, i) => phase.moves.forEach(([, move], k) => {
    const f = calm(def), b = f.boss; b.phase = i; b.wait = 0; b.script = move(b); f.player.z = b.z + 4;
    let threats = 0, done = false; const next = def.next;
    for (let t = 0; t < 16 && !done; t += DT) { f.player.hp = 100; f.update(DT); threats += f.zones.length + f.waves.length + f.beams.length + f.bullets.length; done = b.script === null || b.wait > 100; if (done) break; if (b.state !== 'act') break; }
    assert.ok(threats > 0, `${def.id} Phase ${i + 1} Angriff ${k + 1}`); assert.equal(next, def.next);
  }));
});
test('Dash macht unverwundbar, im letzten Moment gibt es Zeitlupe und volle Energie', () => {
  const f = calm(); f.player.energy = 0; blow(f);
  const seen = run(f, 0.7, (g, t) => { if (Math.abs(t - 0.42) < DT / 2) g.press('dash'); });
  assert.ok(seen.includes('perfect')); assert.equal(f.player.hp, 100); assert.equal(f.player.energy, T.energy); assert.equal(f.player.dashes, T.dashes); assert.equal(f.count.perfect, 1);
});
test('zu früher Dash ist kein perfektes Ausweichen', () => {
  const f = calm(); blow(f); const seen = run(f, 0.7, (g, t) => { if (t < DT / 2) g.press('dash'); });
  assert.ok(!seen.includes('perfect'));
});
test('Parade wehrt bernsteinfarbene Angriffe ab und stärkt den nächsten Schlag', () => {
  const f = calm(); blow(f, { parry: true });
  const seen = run(f, 0.62, (g, t) => { if (Math.abs(t - 0.4) < DT / 2) g.press('parry'); });
  assert.ok(seen.includes('parry')); assert.equal(f.player.hp, 100); assert.ok(f.player.counter > 0);
  run(f, 0.4); f.player.z = f.boss.z + 3.5; const hp = f.boss.hp; f.press('slash'); run(f, 0.4);
  assert.ok(Math.abs(hp - f.boss.hp - T.slash[0].dmg * T.counter) < 0.01);
});
test('rote Angriffe lassen sich nicht parieren', () => {
  const f = calm(); blow(f); const seen = run(f, 0.7, (g, t) => { if (Math.abs(t - 0.4) < DT / 2) g.press('parry'); });
  assert.ok(seen.includes('hurt')); assert.equal(f.player.hp, 80);
});
test('parierte Projektile fliegen zurück und treffen den Boss', () => {
  const f = calm(), p = f.player, hp = f.boss.hp;
  f.boss.shoot(p.x, p.z - 5, 0, { speed: 10, parry: true });
  const seen = run(f, 1.6, (g, t) => { if (Math.abs(t - 0.33) < DT / 2) g.press('parry'); });
  assert.ok(seen.includes('parry')); assert.ok(f.boss.hp < hp); assert.equal(p.hp, 100);
});
test('Schockwelle: stehen bleiben tut weh, durchdashen nicht', () => {
  const a = calm(); a.boss.wave({ v: 10 }); run(a, 2); assert.ok(a.player.hp < 100);
  const b = calm(); b.boss.wave({ v: 10 }); run(b, 2, (f) => { const w = f.waves[0], p = f.player; f.input.z = -1; if (w && !w.done && Math.hypot(p.x - w.x, p.z - w.z) - w.r < 2 && p.state === 'move') f.press('dash'); }); assert.equal(b.player.hp, 100);
});
test('drei Schläge bilden eine Kombo, der dritte hält das Bild kurz an', () => {
  const f = calm(); f.player.z = f.boss.z + 3.4; const hits = []; let still = 0;
  for (let t = 0; t < 1.5; t += DT) { f.press('slash'); if (f.freeze > 0) still += DT; f.update(DT); hits.push(...f.events.splice(0).filter((e) => e.type === 'hit')); if (hits.length === 3 && f.freeze <= 0) break; }
  assert.deepEqual(hits.map((h) => h.dmg), T.slash.map((s) => s.dmg)); assert.ok(still >= 0.04 && still <= 0.075, `${still}`);
});
test('Impuls braucht Energie und trifft aus der Ferne', () => {
  const f = calm(); f.player.energy = T.lanceCost; const hp = f.boss.hp; f.press('lance'); run(f, 1); assert.equal(hp - f.boss.hp, T.lanceDmg); assert.equal(f.player.energy, 0);
  f.press('lance'); assert.ok(run(f, 0.3).includes('empty'));
});
test('TITAN-IX: zerschlagenes Schienbein legt den Kern frei', () => {
  const f = calm(BOSSES[2]), b = f.boss; b.parts.left.hp = 1; const l = b.targets()[0]; f.player.x = l.x; f.player.z = l.z + 3; f.press('slash');
  const seen = run(f, 0.4); assert.ok(seen.includes('part')); assert.equal(b.state, 'stagger'); assert.ok(b.targets()[0].core);
  run(f, 8, () => {}); assert.equal(b.targets()[0].mult, 0.5);
});
test('Zonen treffen genau die gezeichnete Fläche', () => {
  const s = { shape: 'sector', x: 0, z: 0, dir: 0, half: 1, r: 5, r0: 0 }, l = { shape: 'line', x: 0, z: 0, dir: Math.PI / 2, len: 10, w: 2 };
  assert.ok(inZone(s, { x: 0, z: 4.9 }, 0)); assert.ok(!inZone(s, { x: 0, z: -2 }, 0)); assert.ok(!inZone(s, { x: 0, z: 5.1 }, 0));
  assert.ok(inZone(l, { x: 9, z: 0.9 }, 0)); assert.ok(!inZone(l, { x: 9, z: 1.1 }, 0)); assert.ok(!inZone(l, { x: -1, z: 0 }, 0));
});
test('niemand verlässt die Arena', () => {
  const f = calm(); f.input.x = 1; f.input.z = 1; run(f, 6, (g) => g.press('dash')); assert.ok(Math.hypot(f.player.x, f.player.z) <= T.arena + 1e-6);
});
