import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL, SIZE, cellsOf, fits, idx, randomFleet, rotated, validFleet } from '../src/game/board.js';
import { AiOpponent, chooseShot } from '../src/game/ai.js';
import { Match } from '../src/game/match.js';

test('Zufallsflotten sind immer gültig', () => {
  for (let i = 0; i < 500; i++) assert.ok(validFleet(randomFleet()));
});

test('Überlappung, Rand und Unsinn werden abgelehnt', () => {
  const f = randomFleet();
  assert.equal(validFleet([...f.slice(0, 4), { ...f[4], x: f[0].x, y: f[0].y }]), false);
  assert.equal(validFleet([{ ...f[0], x: 9, y: 0, dir: 0 }, ...f.slice(1)]), false);
  assert.equal(validFleet([{ ...f[0], x: 0.5 }, ...f.slice(1)]), false);
  assert.equal(validFleet([f[0], f[0], ...f.slice(2)]), false);
  assert.equal(validFleet(null), false);
  assert.equal(validFleet([null, null, null, null, null]), false);
});

test('Drehen landet immer auf einem freien Platz', () => {
  for (let i = 0; i < 300; i++) {
    const f = randomFleet();
    for (const s of f) {
      const rest = f.filter((o) => o !== s);
      const r = rotated(s, 1, rest);
      if (r) assert.ok(r.dir !== s.dir && fits(r, rest));
    }
  }
});

function shotsNeeded(level) {
  const fleet = randomFleet();
  const grid = new Uint8Array(SIZE * SIZE);
  const sunk = [];
  let n = 0;
  while (sunk.length < 5) {
    const { x, y } = chooseShot(grid, sunk, level);
    assert.equal(grid[idx(x, y)], CELL.UNKNOWN);
    n++;
    const ship = fleet.find((s) => cellsOf(s).some((c) => c.x === x && c.y === y));
    grid[idx(x, y)] = ship ? CELL.HIT : CELL.MISS;
    if (ship && cellsOf(ship).every((c) => grid[idx(c.x, c.y)] === CELL.HIT)) {
      cellsOf(ship).forEach((c) => (grid[idx(c.x, c.y)] = CELL.SUNK));
      sunk.push(ship.id);
    }
  }
  return n;
}

test('KI-Stufen werden wirklich stärker', () => {
  const avg = (l) => Array.from({ length: 200 }, () => shotsNeeded(l)).reduce((a, b) => a + b) / 200;
  const [easy, normal, hard] = ['easy', 'normal', 'hard'].map(avg);
  console.log({ easy, normal, hard });
  assert.ok(easy > normal && normal > hard && hard < 50);
});

/** Spielt eine Partie Match gegen KI zu Ende, der „Mensch“ schießt mit der KI-Logik. */
function play({ again, tamper }) {
  return new Promise((resolve) => {
    const log = [];
    let ai;
    const me = new Match({
      host: true,
      send: (m) => ai.receive(m),
      emit: (type, d) => {
        log.push(type);
        if (type === 'round' && me.round === 1) me.ready(randomFleet());
        if (d?.turn === 'me') queueMicrotask(() => {
          const s = chooseShot(me.enemy, me.enemySunk, 'hard');
          assert.ok(me.fire(s.x, s.y));
          assert.equal(me.fire(s.x, s.y), false, 'kein Doppelschuss');
        });
        if (type === 'revealed') resolve({ me, ai, log, ...d });
      },
    });
    ai = new AiOpponent({ level: 'hard', delay: 0, toPlayer: (m) => me.handle(tamper ? tamper(m) : m) });
    me.openRound({ hostStarts: false, again });
  });
}

test('komplette Partien laufen durch, beide Seiten sind sich einig', async () => {
  for (const again of [true, false])
    for (let i = 0; i < 5; i++) {
      const r = await play({ again });
      assert.equal(r.honest, true);
      assert.equal(r.me.won, !r.ai.match.won);
      assert.deepEqual([...r.me.enemy], [...r.ai.match.own]);
      assert.deepEqual([...r.me.own], [...r.ai.match.enemy]);
    }
});

test('Revanche: Verlierer beginnt', async () => {
  const r = await play({ again: true });
  const { won } = r.me;
  r.me.rematch();
  await new Promise((ok) => setTimeout(ok, 50));
  assert.equal(r.me.round, 2);
  assert.equal(r.me.phase, 'placing');
  assert.equal(r.me.iStart, !won);
});

test('nachträglich verschobene Flotte fliegt auf', async () => {
  const r = await play({ again: true, tamper: (m) => (m.t === 'reveal' ? { ...m, salt: 'x' } : m) });
  assert.equal(r.honest, false);
});

test('Schüsse außer der Reihe oder ins Aus werden ignoriert', async () => {
  const out = [];
  const m = new Match({ host: false, send: (x) => out.push(x), emit() {} });
  m.handle({ t: 'round', n: 1, hostStarts: false, again: true });
  await m.ready(randomFleet());
  m.handle({ t: 'ready', commit: 'x' });
  assert.equal(m.turn, 'me');
  m.handle({ t: 'shot', x: 1, y: 1 });
  m.handle({ t: 'result', x: 1, y: 1, hit: true });
  m.turn = 'opp';
  m.handle({ t: 'shot', x: 99, y: 1 });
  m.handle({ t: 'shot', x: '1', y: 1 });
  assert.deepEqual(out.map((o) => o.t), ['ready']);
});
