import test from 'node:test';
import assert from 'node:assert/strict';
import { World, CAGE, MAX_ENEMIES, WAVE, crowd, fragments, isBossWave, isQueenWave } from '../src/entities.js';
import { Pool } from '../src/pool.js';
import { fireEmp } from '../src/weapons.js';
import { CARDS, META, TALENTS, applyMeta, basePlayer, buyTalent, buyTier, draw, emptyMeta } from '../src/upgrades.js';

const seeded = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
const silent = new Proxy({}, { get: () => () => {} });
const still = { x: 0, y: 0 };
const world = (seed = 7) => new World(silent, seeded(seed));
const run = (w, seconds, input = still) => { for (let i = 0; i < seconds * 60; i++) w.update(1 / 60, input); };

test('Pool vergibt keine neuen Objekte und meldet, wenn er leer ist', () => {
  const p = new Pool(() => ({}), 2), a = p.spawn(), b = p.spawn();
  assert.equal(p.spawn(), null);
  p.free(0);
  assert.equal(p.items[0], b);
  assert.equal(p.spawn(), a);
});

test('Nachbarsuche findet genau die Gegner, die eine einfache Schleife findet', () => {
  const w = world();
  w.wave = 12;
  for (let i = 0; i < 500; i++) { w.edge(-200 * w.rnd()); w.add(w.pick(), w.ex, w.ey); }
  w.grid.build(w.enemies, 0, 0);
  for (const [x, y, r] of [[0, 0, 200], [-300, 120, 17], [410, -200, 90]]) {
    const want = w.enemies.items.slice(0, w.enemies.n).filter((e) => Math.hypot(e.x - x, e.y - y) < r + e.r).map((e) => e.id).sort();
    assert.deepEqual([...w.near(x, y, r)].map((e) => e.id).sort(), want);
  }
});

test('Schwache Gegner werden eingesogen, starke tun weh', () => {
  const w = world();
  w.owed = -1e9; w.rushIn = 1e9; w.p.gun.timer = 1e9;
  w.p.level = 3;
  w.add('crawler', 60, 0);
  run(w, 2);
  assert.equal(w.p.absorbed, 1);
  assert.equal(w.p.hp, w.p.maxHp);
  w.add('brueter', 20, 0);
  run(w, 0.5);
  assert.ok(w.p.hp < w.p.maxHp);
});

test('Volle XP-Kerne verlieren keinen Wert', () => {
  const w = world();
  for (let i = 0; i < 700; i++) w.orb(5000, 5000, 2);
  let sum = 0;
  for (let i = 0; i < w.orbs.n; i++) sum += w.orbs.items[i].val;
  assert.equal(sum, 1400);
});

test('Minibosse alle 5, Königinnen alle 10 Wellen', () => {
  assert.deepEqual([4, 5, 10, 15, 20].map(isBossWave), [false, true, true, true, true]);
  assert.deepEqual([5, 10, 15, 20].map(isQueenWave), [false, true, false, true]);
});

test('Bosswelle: Alarm, Kraftfeld, Ende erst mit dem Boss, eigene Währung', () => {
  for (const [wave, type, coin] of [[5, 'mech', 'shards'], [10, 'queen', 'crystals']]) {
    const w = world();
    w.wave = wave;
    w.p.hp = w.p.maxHp = 1e9;
    w.p.gun.timer = 1e9;
    run(w, 3);
    assert.equal(w.boss.type, type);
    run(w, WAVE + 5, { x: 1, y: 0 });
    assert.equal(w.wave, wave);
    assert.ok(Math.hypot(w.p.x - w.cage.x, w.p.y - w.cage.y) <= CAGE);
    w.hit(w.boss, 1e9);
    run(w, 0.1);
    assert.equal(w.wave, wave + 1);
    assert.ok(w[coin] > 0);
  }
});

test('Geschosse treffen jeden Gegner nur einmal', () => {
  const w = world();
  w.owed = -1e9; w.rushIn = 1e9;
  const e = w.add('koloss', 150, 0);
  w.p.gun.pierce = 7; w.p.gun.cooldown = 1e9;
  run(w, 1.2);
  assert.ok(Math.abs(e.maxHp - e.hp - w.p.gun.dmg) < 1e-9);
});

test('EMP zündet nur mit voller Ladung und lähmt', () => {
  const w = world(), { emp } = w.p;
  emp.owned = true;
  const e = w.add('koloss', 200, 0);
  w.grid.build(w.enemies, 0, 0);
  assert.equal(fireEmp(w), false);
  emp.charge = emp.need;
  assert.equal(fireEmp(w), true);
  assert.ok(e.stun > 0 && e.hp < e.maxHp && emp.charge === 0);
});

test('Notfallkern rettet genau einmal', () => {
  const w = world();
  w.p.revive = true;
  w.hurt(1e6);
  assert.equal(w.over, false);
  w.p.safe = 0;
  w.hurt(1e6);
  assert.equal(w.over, true);
});

test('Gegnerzahl bleibt unter der Obergrenze, auch in späten Wellen', () => {
  const w = world();
  w.wave = 41; w.p.hp = w.p.maxHp = 1e9; w.p.gun.timer = 1e9;
  run(w, 30);
  assert.ok(w.enemies.n > 900 && w.enemies.n <= MAX_ENEMIES);
  assert.ok(crowd(99) <= 1000);
});

test('Karten: verschieden, nur passende, Obergrenzen gelten', () => {
  const p = basePlayer(), taken = {}, rnd = seeded(3);
  for (let i = 0; i < 400; i++) {
    const hand = draw(p, taken, 4, rnd);
    assert.equal(new Set(hand.map((c) => c.key)).size, hand.length);
    if (!hand.length) break;
    hand[0].apply(p);
    taken[hand[0].key] = (taken[hand[0].key] || 0) + 1;
    p.hp = p.maxHp;
  }
  for (const c of CARDS) assert.ok((taken[c.key] || 0) <= c.max, c.key);
  assert.ok(p.saw.count <= p.saw.max);
});

test('Alte Spielstände gelten weiter: gleiche Schlüssel, gleiche Preise', () => {
  assert.deepEqual(META.map((m) => m.key), ['vitality', 'power', 'momentum', 'magnetism', 'regen', 'gravFound', 'crushFound', 'orbitStart', 'novaStart', 'revive']);
  assert.deepEqual(Object.values(TALENTS).flat().map((t) => t.key), ['t_panzerung', 't_wucht', 't_fluss', 't_saett', 't_schild', 't_kopfstart', 't_expansion']);
  const meta = { ...emptyMeta(), fragments: 27, bruchstuecke: 7, tiers: { vitality: 1, orbitStart: 1 } };
  assert.equal(buyTier(meta, 'vitality'), true);
  assert.equal(meta.fragments, 9);
  assert.equal(buyTalent(meta, 'bruchstuecke', 1), false); // Voraussetzung fehlt
  assert.equal(buyTalent(meta, 'bruchstuecke', 0), true);
  assert.equal(meta.bruchstuecke, 4);
  const p = applyMeta(basePlayer(), meta);
  assert.equal(p.maxHp, 100 + 16 + 15);
  assert.equal(p.saw.count, 1);
});

test('Beute wächst mit dem Lauf, aber nicht ins Uferlose', () => {
  assert.ok(fragments(300, 2000, 10) < fragments(600, 8000, 16));
  assert.ok(fragments(900, 45000, 24) < 320);
});
