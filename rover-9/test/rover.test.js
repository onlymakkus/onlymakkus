import test from 'node:test';
import assert from 'node:assert/strict';
import { POI, RELAYS, ORBS, MOSS, SCANS, CRATES, SPAWNS, OUTLINE } from '../src/world.js';
import { clean, fresh } from '../src/storage.js';
import { Game } from '../src/game.js';
import { hurtPlayer, hurtEnemy } from '../src/combat.js';
import { play, reachable } from './bot.js';

const still = { mx: 0, my: 0 };
const quiet = () => {};

test('Karte: alles Wichtige ist erreichbar', () => {
  assert.equal(OUTLINE.length, 1);
  const from = POI.spawn;
  for (const p of [...ORBS, ...MOSS, POI.mug]) assert.ok(reachable(from, p, true, 20), `Fundstück bei ${p.x},${p.y}`);
  for (const p of [...SCANS.filter((s) => s.id !== 'kuppel'), RELAYS[0], RELAYS[1], POI.nimbus, POI.bench, POI.gardener, POI.piep]) assert.ok(reachable(from, p, true, 45), `Ort bei ${p.x},${p.y}`);
  for (const p of [...CRATES, ...SPAWNS.filter((s) => s.y > 850)]) assert.ok(reachable(from, p, true, 34), `Kiste oder Gegner bei ${p.x},${p.y}`);
});

test('Barriere: Kuppel erst nach zwei Relais', () => {
  assert.equal(reachable(POI.spawn, RELAYS[2], true, 50), false);
  assert.equal(reachable(POI.spawn, RELAYS[2], false, 50), true);
  const save = { ...fresh(), x: 1689, y: 900 }, game = new Game(save, quiet);
  for (let i = 0; i < 200; i++) game.update(1 / 60, { mx: 0, my: -1, dash: true });
  assert.ok(game.player.y > POI.barrier.y);
});

test('Akku leer: zurück zur Plattform, alles Gesammelte bleibt', () => {
  const save = { ...fresh(), x: 600, y: 1500, scrap: 17, orbs: [0, 1], hp: 1, garden: 1 };
  const game = new Game(save, quiet);
  assert.equal(hurtPlayer(game, 590, 1500), true);
  for (let i = 0; i < 200; i++) game.update(1 / 60, still);
  assert.equal(game.mode, 'play');
  assert.deepEqual([game.player.x, game.player.y, save.hp, save.scrap, save.orbs.length, save.garden], [POI.spawn.x, POI.spawn.y, 6, 17, 2, 1]);
});

test('Treffer kosten eine halbe Zelle und machen kurz unverwundbar', () => {
  const save = { ...fresh(), x: 600, y: 1500 }, game = new Game(save, quiet);
  assert.equal(hurtPlayer(game, 0, 0), true);
  assert.equal(hurtPlayer(game, 0, 0), false);
  assert.equal(save.hp, 5);
});

test('Boss: Schild schützt, EMP bricht ihn schneller', () => {
  const game = new Game(fresh(), quiet), b = game.boss;
  b.wake();
  hurtEnemy(game, b, 3, 1, 0, 'pulse');
  assert.deepEqual([b.hp, b.shield], [16, 2]);
  hurtEnemy(game, b, 3, 1, 0, 'emp');
  assert.deepEqual([b.hp, b.shield, b.mode], [16, 0, 'broken']);
  hurtEnemy(game, b, 3, 1, 0, 'pulse');
  assert.equal(b.hp, 13);
});

test('Spielstand: Rundreise und beschädigte Werte', () => {
  const s = { ...fresh(), scrap: 9, relays: [true, false, false], orbs: [0, 2, 5], x: 10, y: 20 };
  assert.deepEqual(clean(JSON.parse(JSON.stringify(s))), s);
  assert.equal(clean(null), null);
  assert.equal(clean({ v: 99 }), null);
  const broken = clean({ v: 1, hp: 'x', orbs: [1, 1, 77, 'a'], up: { pulse: 50 }, relays: 'ja', scrap: -4 });
  assert.deepEqual([broken.hp, broken.orbs, broken.up.pulse, broken.relays, broken.scrap], [1, [1], 2, [false, false, false], 0]);
});

test('Das ganze Spiel lässt sich durchspielen', () => {
  const { save, log } = play();
  assert.ok(save.done, `Hängt nach: ${log.slice(-3).map((l) => l[1]).join(' | ')}`);
  assert.deepEqual([save.relays, save.boss, save.piep, save.garden, save.mug], [[true, true, true], true, 2, 2, 3]);
});
