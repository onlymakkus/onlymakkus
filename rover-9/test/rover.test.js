import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTORS, sector } from '../src/sectors/index.js';
import { LOGS, CAST } from '../src/story.js';
import { clean, fresh } from '../src/storage.js';
import { Game } from '../src/game.js';
import { hurtPlayer, hurtEnemy, updateFields, UPGRADES, offer, maxHp } from '../src/combat.js';
import { reachable } from './bot.js';

const still = { mx: 0, my: 0 };
const quiet = () => {};
const at = (id, x, y, more = {}) => new Game({ ...fresh(), unlockedSectors: 4, currentSector: id, x, y, ...more }, quiet);
const run = (game, frames, input = still) => { for (let i = 0; i < frames; i++) game.update(1 / 60, typeof input === 'function' ? input(i) : input); };

for (const def of SECTORS) {
  test(`${def.name}: alles ist erreichbar, sobald die Tore offen sind`, () => {
    const from = def.spawn, ok = (list, reach, what) => list.forEach((p) => assert.ok(reachable(def.id, from, p, [], reach), `${what} bei ${p.x},${p.y}`));
    ok(def.items, 20, 'Fundstück');
    ok([...def.people, ...def.machines, ...def.caches, ...def.logs, ...def.scans, def.bench, def.ship], 48, 'Ort');
    ok([...def.crates, ...def.spawns], 34, 'Kiste oder Gegner');
    ok([{ x: def.tower.x, y: def.tower.y + 28 }], 90, 'Leuchtturm');
    ok([def.boss], 40, 'Boss');
  });
  test(`${def.name}: die Tore sperren den Boss ab, bis die Aufgabe gelöst ist`, () => {
    const game = at(def.id, null, null);
    assert.equal(reachable(def.id, def.spawn, def.boss, game.gates, 40), false);
    // Was für das Öffnen gebraucht wird, liegt vor den Toren.
    if (def.id < 4) for (const o of [...def.items, ...def.people]) assert.ok(reachable(def.id, def.spawn, o, game.gates, 48), `${o.id} liegt hinter einem Tor`);
  });
}

test('Texte: jede Figur und jeder Log ist vollständig', () => {
  const ids = SECTORS.flatMap((d) => d.logs.map((l) => l.id));
  assert.deepEqual([...ids].sort(), Object.keys(LOGS).sort());
  for (const d of SECTORS) { for (const n of [...d.people.map((p) => p.id), d.boss.kind]) assert.ok(CAST[n] && d.talk[n], n); for (const l of d.logs) assert.equal(LOGS[l.id].sector, d.id); }
});

test('Spiegelknoten: nur Mond, Stern, Sonne öffnet das Tor', () => {
  const game = at(2, null, null, { got: ['lens0', 'lens1'] }), def = game.def, use = (id) => { def.use(game, def.machines.find((m) => m.id === id)); while (game.talk) game.advance(); game.gateway(); };
  use('mond'); use('sonne');
  assert.equal(game.flag('nodes'), 0);
  use('mond'); use('stern');
  assert.equal(game.gates.length, 1);
  use('sonne');
  assert.equal(game.gates.length, 0);
});

test('Hitzeplatten: stehen bleiben tut weh, hindurchdashen nicht', () => {
  const plate = sector(3).hazards[0], hot = 1.9 + 0.7 - plate.shift;
  const stay = at(3, plate.x, plate.y); stay.t = hot; run(stay, 3);
  assert.equal(stay.save.hp, 5);
  const dash = at(3, plate.x, plate.y - 62); dash.t = hot; run(dash, 14, (i) => ({ mx: 0, my: 1, dash: i === 0 }));
  assert.equal(dash.save.hp, 6);
  assert.ok(dash.player.y > plate.y + 30);
});

test('Eis: ROVER-9 rutscht nach', () => {
  const slide = (id, x, y) => { const g = at(id, x, y); run(g, 60, { mx: 1, my: 0 }); const from = g.player.x; run(g, 60); return g.player.x - from; };
  assert.ok(slide(2, 1400, 1490) > slide(1, 1500, 1640) * 3);
});

test('Frost bremst Gegner, Eiskugeln bremsen ROVER-9', () => {
  const game = at(1, 600, 1500, { tools: { emp: false, frost: true, hammer: false, gun: false } }), e = game.enemies.find((o) => o.kind === 'slime');
  Object.assign(e, { x: 690, y: 1500 });
  run(game, 40, (i) => ({ ...still, frost: i === 0, aim: { x: 690, y: 1500 } }));
  assert.ok(e.slow > 0);
  const p = game.player; p.safe = 0;
  game.shots.push({ kind: 'ice', x: p.x, y: p.y, vx: 0, vy: 0, r: 10, life: 1 });
  run(game, 2);
  assert.ok(p.slow > 0);
});

test('Hammer: drei Schildpunkte und dreifach gegen Türme', () => {
  const game = at(1, null, null), b = game.boss;
  b.wake();
  hurtEnemy(game, b, 4, 1, 0, 'hammer');
  assert.deepEqual([b.shield, b.mode, b.hp], [0, 'broken', b.max]);
  const forge = at(3, null, null), tower = forge.enemies.find((e) => e.kind === 'turret'), before = tower.hp;
  hurtEnemy(forge, tower, 1, 1, 0, 'hammer');
  assert.equal(before - tower.hp, 3);
});

test('Boss: Schild schützt, EMP bricht ihn schneller', () => {
  const game = at(1, null, null), b = game.boss;
  b.wake();
  hurtEnemy(game, b, 3, 1, 0, 'pulse');
  b.guard = 0;
  assert.deepEqual([b.hp, b.shield], [b.max, 2]);
  hurtEnemy(game, b, 3, 1, 0, 'emp');
  hurtEnemy(game, b, 3, 1, 0, 'pulse');
  assert.deepEqual([b.shield, b.max - b.hp], [0, 3]);
});

test('Werkbank: gesperrte Werkzeuge, Kosten und seltene Komponenten', () => {
  const s = fresh(), by = (id) => offer(s, UPGRADES.find((u) => u.id === id));
  assert.match(by('emp').locked, /Moosbert/);
  assert.match(by('frost').locked, /Archiv-Bot/);
  assert.match(by('hammer').locked, /Schmiede-Unit/);
  s.scrap = 9999;
  s.upgradeTiers.pulse = 2;
  assert.equal(by('pulse').ok, false);
  assert.equal(by('pulse').missing, 'Benötigt: 1× Schmiede-Legierung');
  s.parts.alloy = 1;
  const game = new Game(s, quiet);
  assert.equal(game.buy('emp'), false);
  assert.equal(game.buy('pulse'), true);
  assert.deepEqual([s.upgradeTiers.pulse, s.parts.alloy, s.scrap], [3, 0, 9999 - 180]);
  assert.equal(game.buy('pulse'), false);
  for (let i = 0; i < 2; i++) game.buy('cell');
  s.parts.alloy = 1;
  game.buy('cell');
  assert.equal(maxHp(s), 12);
});

test('Wirtschaft: Normale Gegner lassen höchstens drei Teile fallen', () => {
  for (const d of SECTORS) for (const e of at(d.id, null, null).enemies) if (!e.boss) assert.ok(e.loot <= 3, e.kind);
});

test('Akku leer: zurück zur Plattform, alles Gesammelte bleibt', () => {
  const game = at(1, 600, 1500, { scrap: 17, hp: 1, got: ['orb0', 'orb1'], flags: { garden: 1 } }), { save } = game;
  assert.equal(hurtPlayer(game, 590, 1500), true);
  run(game, 200);
  assert.equal(game.mode, 'play');
  assert.deepEqual([game.player.x, game.player.y, save.hp, save.scrap, save.got.length, save.flags.garden], [1600, 1650, 6, 17, 2, 1]);
});

test('Treffer kosten eine halbe Zelle und machen kurz unverwundbar', () => {
  const game = at(1, 600, 1500);
  assert.equal(hurtPlayer(game, 0, 0), true);
  assert.equal(hurtPlayer(game, 0, 0), false);
  assert.equal(game.save.hp, 5);
});

test('Sicherheitskammer: Tore zu, und wer herausgebeamt wird, darf neu beginnen', () => {
  const game = at(4, 1200, 2330);
  run(game, 70);
  assert.ok(game.room && game.gates.some((g) => g.id === 'a1') && game.left('wave'));
  game.player.safe = 0;
  game.save.hp = 1;
  hurtPlayer(game, 0, 0);
  run(game, 200);
  assert.equal(game.room, null);
  assert.equal(game.gates.some((g) => g.id === 'a1'), false);
});

test('Schiff: nur freigeschaltete Sektoren', () => {
  const s = fresh(), game = new Game(s, quiet);
  assert.equal(game.travel(2), false);
  s.unlockedSectors = 2;
  assert.equal(game.travel(2), true);
  run(game, 200);
  assert.deepEqual([game.def.id, s.currentSector, game.mode, game.player.x], [2, 2, 'play', sector(2).spawn.x]);
});

test('Gespeicherter Ort: nicht hinter Tore, nicht mitten in den Bosskampf', () => {
  assert.equal(at(1, 1689, 700).player.y, sector(1).spawn.y);
  assert.equal(at(1, 1600, 560, { flags: { relay0: 1, relay1: 1 } }).player.y, sector(1).spawn.y);
  assert.equal(at(1, 1689, 700, { flags: { relay0: 1, relay1: 1, boss1: 1 } }).player.y, 700);
  assert.equal(at(4, 1200, 2240).player.y, 2240);
});

test('Spielstand: Rundreise und beschädigte Werte', () => {
  const s = { ...fresh(), scrap: 9, currentSector: 2, unlockedSectors: 3, got: ['orb1'], logs: ['mond1'], flags: { relay0: 1 }, x: 10, y: 20 };
  assert.deepEqual(clean(JSON.parse(JSON.stringify(s))), s);
  assert.equal(clean(null), null);
  assert.equal(clean({ v: 99 }), null);
  const broken = clean({ v: 2, hp: 'x', got: [1, 'a', 'a'], upgradeTiers: { pulse: 50 }, currentSector: 9, flags: 'ja', scrap: -4, tools: { emp: 1 } });
  assert.deepEqual([broken.hp, broken.got, broken.upgradeTiers.pulse, broken.currentSector, broken.flags, broken.scrap, broken.tools.emp], [1, ['a'], 3, 1, {}, 0, false]);
});

test('Alter Spielstand: Fortschritt der ersten Fassung bleibt erhalten', () => {
  const old = { v: 1, x: 1600, y: 1650, hp: 8, scrap: 31, up: { pulse: 2, emp: 2, magnet: 1, cell: 1 }, relays: [true, true, true], orbs: [0, 1, 2, 3, 4, 5], moss: [0, 1], scans: ['tafel'], intro: true, mug: 3, garden: 2, bed: true, piep: 2, met: true, boss: true, done: true, time: 1200, kills: 40, beams: 1 };
  const s = clean(old), game = new Game(s, quiet);
  assert.deepEqual([s.v, s.unlockedSectors, s.currentSector, s.scrap, s.hp, s.time, s.kills], [2, 2, 1, 31, 8, 1200, 40]);
  assert.deepEqual([s.tools.emp, s.upgradeTiers.pulse, s.upgradeTiers.emp, s.upgradeTiers.magnet, s.upgradeTiers.cell], [true, 2, 1, 1, 1]);
  assert.ok(game.lit && game.pal && game.boss.calm && game.gates.length === 0);
  assert.match(game.goals().main, /Kryo-Spalte/);
  // Ganz früher Stand: Es darf nichts geschenkt werden und nichts fehlen.
  const early = clean({ v: 1, x: null, y: null, hp: 6, scrap: 3, up: {}, relays: [false, false, false], orbs: [2], moss: [], scans: [] });
  assert.deepEqual([early.tools.emp, early.unlockedSectors, early.got], [false, 1, ['orb2']]);
  assert.match(new Game(early, quiet).goals().main, /Nimbus/);
});

test('Pfützen, Wellen und Laser treffen nur, wo man sie sieht', () => {
  const game = at(1, 1600, 1800), p = game.player, hit = (f) => { p.safe = 0; game.save.hp = 6; game.fields = [{ t: 0, life: 9, ...f }]; for (let i = 0; i < 40; i++) updateFields(game, 1 / 60); return game.save.hp < 6; };
  assert.equal(hit({ kind: 'puddle', x: p.x, y: p.y, r: 20 }), true);
  assert.equal(hit({ kind: 'puddle', x: p.x + 60, y: p.y, r: 20 }), false);
  assert.equal(hit({ kind: 'wave', x: p.x - 100, y: p.y, r: 34, speed: 250 }), true);
  assert.equal(hit({ kind: 'laser', x: p.x - 100, y: p.y, a: 0, max: 300, warn: 0.2, color: 'red' }), true);
  assert.equal(hit({ kind: 'laser', x: p.x - 100, y: p.y, a: 1.2, max: 300, warn: 0.2, color: 'red' }), false);
});
