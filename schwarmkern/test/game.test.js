import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { Pool } from '../src/pool.js';
import { AI, CAGE, ELITE, LAB, MAX_ENEMIES, OVERLOAD, SKILLS, SLOTS, WAVES, WEAPONS, isBossWave, isQueenWave } from '../src/balance.js';
import { arm, canArm, pick, startWave } from '../src/waves.js';
import { cast, skillCd } from '../src/skills.js';
import { ARMS, PASSIVES, RISKS, canEvolve, draw, refresh, take } from '../src/upgrades.js';
import { MILESTONES, TRACKS, buy, cleanLab, emptyLab, settle, startWeapons } from '../src/meta.js';
import { phaseOf, shielded } from '../src/enemies.js';
import { play, seeded, silent } from './bot.js';

const still = { x: 0, y: 0 };
/** Welt ohne Nachschub, damit nur passiert, was der Test aufstellt */
const world = ({ seed = 7, lab, quiet = true, armed = false } = {}) => {
  const w = new World(silent, seeded(seed));
  w.reset(lab);
  w.wave = 1;
  if (quiet) w.flow.phase = 'demo';
  if (!armed) w.p.arms.plasma.t = 1e9;
  w.p.mods.crit = 0;
  return w;
};
const run = (w, seconds, input = still) => { for (let i = 0; i < seconds * 60; i++) w.update(1 / 60, input); };
const settleGrid = (w) => w.grid.build(w.enemies, w.p.x, w.p.y);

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
  for (let i = 0; i < 500; i++) { w.edge(-200 * w.rnd()); w.add(pick(w), w.ex, w.ey, i % 40 === 0); }
  settleGrid(w);
  for (const [x, y, r] of [[0, 0, 200], [-300, 120, 17], [410, -200, 90]]) {
    const want = w.enemies.items.slice(0, w.enemies.n).filter((e) => Math.hypot(e.x - x, e.y - y) < r + e.r).map((e) => e.id).sort();
    assert.deepEqual([...w.near(x, y, r)].map((e) => e.id).sort(), want);
  }
});

test('Wer stehen bleibt, fällt spätestens in Welle 3', () => {
  for (let seed = 1; seed <= 6; seed++) { const w = play({ bot: 'steht', seed }); assert.ok(w.over && w.wave <= 3, `Welle ${w.wave}`); }
});

test('Wellen: Schübe, 3 bis 4 Sekunden Pause, dann die nächste Welle', () => {
  assert.ok(WAVES.calm >= 3 && WAVES.calm <= 4 && WAVES.rest >= 3 && WAVES.rest <= 4);
  const w = world({ quiet: false }), seen = [];
  w.wave = 0;
  while (w.wave < 2) {
    w.p.hp = w.p.maxHp;
    w.update(1 / 60, still);
    if (seen.at(-1) !== w.flow.phase) seen.push(w.flow.phase);
    for (let i = 0; i < w.enemies.n; i++) w.kill(w.enemies.items[i]);
  }
  assert.deepEqual(seen, ['rest', 'rush', 'calm', 'rush', 'rest', 'rush']);
});

test('Elite ab Welle 5: Schild zuerst, danach garantiert Splitter', () => {
  assert.equal(ELITE.count(4), 0);
  const w = world();
  w.wave = 6;
  const e = w.add('panzer', 300, 0, true), hp = e.hp;
  w.hit(e, 10, 'area');
  assert.equal(e.hp, hp);
  assert.ok(e.shield < e.maxShield);
  w.hit(e, 1e9, 'area'); // Rest des Schilds
  w.hit(e, 1e9, 'area');
  const coins = w.orbs.items.slice(0, w.orbs.n).filter((o) => o.coin).reduce((s, o) => s + o.val, 0);
  assert.ok(coins >= ELITE.splinters);
  assert.equal(w.tally.elites, 1);
});

test('Überladungs-Welle: +30 % Stärke, +60 % Splitter, gilt nur für eine Welle', () => {
  const w = world();
  w.flow.phase = 'rush';
  assert.equal(canArm(w), false);
  w.flow.phase = 'rest';
  assert.equal(arm(w), true);
  startWave(w, 2);
  assert.ok(w.flow.overload && !w.flow.armed);
  const strong = w.add('brueter', 300, 0);
  let sum = 0;
  w.orbs.clear();
  w.drop(0, 0, 10);
  for (let i = 0; i < w.orbs.n; i++) sum += w.orbs.items[i].val;
  assert.equal(sum, 16);
  w.flow.overload = false;
  assert.ok(Math.abs(strong.maxHp / w.add('brueter', 300, 0).maxHp - OVERLOAD.strength) < 1e-9);
  w.flow.overload = true;
  startWave(w, 3);
  assert.equal(w.flow.overload, false);
  assert.equal(w.tally.overloads, 1);
});

test('Bosswelle: Alarm, Kraftfeld, drei Phasen, Ende erst mit dem Boss', () => {
  assert.deepEqual([4, 5, 10, 15, 20].map(isBossWave), [false, true, true, true, true]);
  assert.deepEqual([5, 10, 15, 20].map(isQueenWave), [false, true, false, true]);
  for (const [wave, type] of [[5, 'mech'], [10, 'queen']]) {
    const w = world();
    startWave(w, wave);
    w.p.hp = w.p.maxHp = 1e9;
    run(w, 3);
    const { boss } = w;
    assert.equal(boss.type, type);
    assert.equal(phaseOf(boss), 0);
    run(w, 30, { x: 1, y: 0 });
    assert.equal(w.wave, wave);
    assert.ok(Math.hypot(w.p.x - w.cage.x, w.p.y - w.cage.y) <= CAGE);
    boss.hp = boss.maxHp * 0.5;
    boss.mode = 0;
    const before = w.enemies.n;
    w.update(1 / 60, still);
    assert.equal(boss.phase, 1);
    assert.ok(w.enemies.n > before && w.zones.n >= 2 && boss.guard > 0);
    boss.guard = 0;
    w.hit(boss, 1e9, 'area');
    run(w, 5);
    assert.equal(w.wave, wave + 1);
    assert.equal(w.tally.bosses, 1);
  }
});

test('Artillerie zielt erst mit Linie und lässt sich per EMP unterbrechen', () => {
  const w = world(), e = w.add('spitter', 250, 0);
  e.clock = 0;
  run(w, 0.1);
  assert.equal(e.mode, 2);
  assert.equal(w.foeShots.n, 0);
  settleGrid(w);
  assert.equal(cast(w, 'emp'), true);
  assert.ok(e.mode === 0 && e.stun > 0);
  run(w, AI.spitter.aim);
  assert.equal(w.foeShots.n, 0);
  run(w, 3);
  assert.ok(w.p.hp < w.p.maxHp);
});

test('Schildträger: vorn fast immun gegen Schüsse, anfällig für Blitz und Säge', () => {
  const w = world(), e = w.add('koloss', 200, 0), lost = (kind) => { const h = e.hp; w.hit(e, 10, kind); return h - e.hp; };
  e.face = Math.PI;
  assert.equal(shielded(w, e), true);
  assert.ok(lost('shot') < 3);
  assert.ok(lost('chain') > 10 && lost('saw') > 10 && lost('area') > 10);
  e.face = 0;
  assert.equal(lost('shot'), 10);
});

test('Kamikaze: Vorwarnung, dann Explosion. Abgeschossen reißt sie Nachbarn mit', () => {
  const w = world(), e = w.add('sprinter', 150, 0);
  e.clock = 0;
  run(w, AI.sprinter.fuse - 0.1);
  assert.equal(w.p.hp, w.p.maxHp);
  run(w, 1);
  assert.ok(w.p.hp <= w.p.maxHp - 15);
  const bomb = w.add('sprinter', 300, 0), next = w.add('crawler', 330, 0);
  settleGrid(w);
  w.kill(bomb);
  w.resolveBlasts();
  assert.equal(next.alive, false);
});

test('Skills: Abklingzeit, doppelte Feuerrate mit Durchschlag, Stasis bremst und heilt', () => {
  const w = world({ armed: true });
  const e = w.add('brueter', 400, 0);
  e.hp = e.maxHp = 1e9;
  const shotsIn = (s) => { let n = 0, was = w.p.arms.plasma.side; for (let i = 0; i < s * 60; i++) { w.update(1 / 60, still); if (w.p.arms.plasma.side !== was) { n++; was = w.p.arms.plasma.side; } } return n; };
  const slow = shotsIn(4);
  assert.equal(cast(w, 'over'), true);
  assert.equal(cast(w, 'over'), false);
  const fast = shotsIn(4);
  assert.ok(fast >= slow * 1.7, `${slow} → ${fast}`);
  assert.ok(w.shots.items[0].pierce > 10);
  w.p.modules.coolant = 2; refresh(w.p);
  assert.ok(skillCd(w.p, 'emp') < SKILLS.emp.cd);
  w.p.hp = 40;
  cast(w, 'stasis');
  const x = e.x;
  run(w, 1);
  const crawl = x - e.x;
  w.p.skills.stasis.on = 0;
  assert.ok(w.p.hp > 43);
  const y = e.x;
  run(w, 1);
  assert.ok(crawl < (y - e.x) * 0.5);
});

test('Geschosse treffen jeden Gegner nur einmal', () => {
  const w = world();
  const e = w.add('brueter', 150, 0);
  w.p.weapons.plasma = 5; w.p.arms.plasma.t = 0; w.p.arms.plasma.side = 0;
  w.update(1 / 60, still);
  w.p.arms.plasma.t = 1e9;
  run(w, 1.2);
  assert.ok(e.maxHp - e.hp <= WEAPONS.plasma.levels[4].dmg * 3 + 1e-9);
});

test('Evolution braucht Stufe 5 und das passende Modul und kommt dann sicher', () => {
  for (const key in ARMS) {
    const w = world(), { p } = w;
    p.weapons = { [key]: 4 };
    p.modules[ARMS[key].needs] = 1;
    assert.equal(canEvolve(p, key), false);
    p.weapons[key] = 5;
    delete p.modules[ARMS[key].needs];
    assert.equal(canEvolve(p, key), false);
    p.modules[ARMS[key].needs] = 1;
    const [card] = draw(p, 3, seeded(5));
    assert.equal(card.kind, 'evo');
    take(w, card);
    assert.ok(p.evolved[key] && !canEvolve(p, key));
    // Jede Evolution läuft im Gefecht fehlerfrei und tötet
    w.wave = 8;
    for (let i = 0; i < 80; i++) { w.edge(-250); w.add('crawler', w.ex, w.ey); }
    p.hp = p.maxHp = 1e9;
    for (const a of Object.values(p.arms)) if ('t' in a) a.t = 0;
    run(w, 6);
    assert.ok(w.kills > 10, `${key}: ${w.kills}`);
  }
});

test('Karten: verschieden, Obergrenzen und Plätze gelten, am Ende bleibt Vorrat', () => {
  const w = world(), { p } = w, rnd = seeded(3);
  p.level = 9;
  for (let i = 0; i < 120; i++) {
    const hand = draw(p, 3, rnd);
    assert.equal(hand.length > 1, true);
    assert.equal(new Set(hand.map((c) => c.kind + c.key)).size, hand.length);
    for (const c of hand) assert.ok(!/undefined|NaN/.test(c.name + c.text + c.group + (c.hint ?? '')), JSON.stringify(c));
    take(w, hand[Math.floor(rnd() * hand.length)]);
  }
  assert.ok(Object.keys(p.weapons).length <= SLOTS.weapons);
  assert.ok(Object.keys(p.modules).filter((k) => PASSIVES[k]).length <= SLOTS.passives);
  for (const [k, lv] of Object.entries(p.modules)) assert.ok(lv <= (PASSIVES[k] || RISKS[k]).max);
});

test('Glas-Kanone und Vampir-Kern wirken wie beschrieben', () => {
  const w = world(), { p } = w;
  p.modules.glass = 1; refresh(p);
  assert.equal(p.maxHp, 85);
  assert.ok(p.hp <= 85 && Math.abs(p.mods.dmg - 1.4) < 1e-9);
  p.modules.vampire = 1; refresh(p);
  p.hp = 50;
  for (let i = 0; i < 25; i++) w.kill(w.add('crawler', 900, 0));
  assert.ok(Math.abs(p.hp - 50.85) < 1e-9);
});

test('Volle Beute-Vorräte verlieren nichts', () => {
  const w = world();
  for (let i = 0; i < 700; i++) w.orb(5000, 5000, 2);
  w.drop(5000, 5000, 5);
  let sum = 0;
  for (let i = 0; i < w.orbs.n; i++) sum += w.orbs.items[i].val;
  assert.equal(sum, 1400);
  assert.equal(w.splinters, 5);
});

test('Kern-Labor: Preise steigen, Käufe wirken im Lauf', () => {
  for (const { key } of TRACKS) assert.ok(LAB[key].costs.every((c, i, a) => !i || c > a[i - 1]));
  const lab = { ...emptyLab(), splinters: 40 };
  assert.equal(buy(lab, 'armor'), true);
  assert.equal(buy(lab, 'armor'), true);
  assert.equal(lab.splinters, 0);
  assert.equal(buy(lab, 'armor'), false);
  lab.tracks.shield = 2; lab.tracks.luck = 3;
  const w = world({ lab });
  assert.equal(w.p.maxHp, 128);
  assert.equal(w.levelUps, 1);
  startWave(w, 2);
  assert.equal(w.p.shield.hp, 28);
  w.hurt(20);
  assert.equal(w.p.hp, 128);
});

test('Meilensteine schalten genau einmal frei, auch die Startwaffe', () => {
  const lab = emptyLab(), w = world();
  w.tally.wave = 6; w.tally.bosses = 1; w.splinters = 9;
  const { record, fresh } = settle(lab, w);
  assert.equal(record, true);
  assert.deepEqual(fresh.map((m) => m.key), ['wave5', 'boss1']);
  assert.equal(lab.splinters, 9);
  assert.deepEqual(startWeapons(lab), ['plasma', 'saw']);
  assert.equal(settle(lab, w).fresh.length, 0);
  lab.start = 'saw';
  assert.deepEqual(world({ lab }).p.weapons, { saw: 1 });
  assert.equal(world({ lab }).p.maxHp, 105);
});

test('Kaputte oder fremde Spielstände werden bereinigt', () => {
  for (const raw of [null, 5, 'x', [], { tracks: 7, totals: null, best: 'a' }]) assert.deepEqual(cleanLab(raw), emptyLab());
  const lab = cleanLab({ splinters: '12.7', tracks: { armor: 99, hack: 3 }, start: 'rail', milestones: { nix: true, boss1: 1 } });
  assert.equal(lab.splinters, 12);
  assert.deepEqual(lab.tracks, { armor: LAB.armor.costs.length });
  assert.equal(lab.start, 'plasma');
  assert.deepEqual(lab.milestones, { boss1: true });
  assert.deepEqual(cleanLab(JSON.parse(JSON.stringify(lab))), lab);
  assert.ok(MILESTONES.every((m) => m.weapon ? ARMS[m.weapon] : m.bonus));
});

test('Gegnerzahl bleibt unter der Obergrenze, auch in späten Wellen', () => {
  const w = world({ quiet: false });
  startWave(w, 41);
  let most = 0;
  for (let i = 0; i < 60 * 60; i++) { w.p.hp = 1e9; w.update(1 / 60, still); most = Math.max(most, w.enemies.n); }
  assert.ok(most > 500 && most <= MAX_ENEMIES + 40, `${most}`);
});
