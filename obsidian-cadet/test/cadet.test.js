import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, BALLS } from '../src/game.js';
import { STEP, VMAX } from '../src/physics.js';
import { BALL, LANE, RAIL } from '../src/table.js';
import { RANKS, mission } from '../src/missions.js';
import { play, rng } from './bot.js';

const log = (seed = 1) => {
  const seen = {}, game = new Game((type, data) => { (seen[type] ||= []).push(data ?? true); }, rng(seed));
  return { game, seen };
};
const run = (game, seconds) => { for (let i = 0; i < seconds / STEP; i++) game.step(); };
/** Innerhalb der Außenwände und unter dem oberen Bogen */
const inside = (b) => b.x > 20 + BALL && b.x < 520 - BALL && (b.y > 270 || Math.hypot(b.x - 270, b.y - 270) < 250 - BALL + 0.5);

test('schnellste Kugel bleibt je Schritt unter ihrem Radius', () => assert.ok(VMAX * STEP < BALL / 2));

test('zufällige Kugeln mit Höchsttempo und wild schlagende Finger: nichts tunnelt', () => {
  const random = rng(7);
  for (let n = 0; n < 400; n++) {
    const { game } = log(n), a = random() * 2 * Math.PI;
    game.balls.length = 0;
    const b = game.physics.add({ x: 90 + 310 * random(), y: 440 + 370 * random(), vx: VMAX * Math.cos(a), vy: VMAX * Math.sin(a), age: 0, still: 0 });
    for (let i = 0; i < 1500 && game.balls.length; i++) {
      if (i % 23 === 0) { game.flip(-1, random() < 0.5); game.flip(1, random() < 0.5); }
      game.step();
      assert.ok(inside(b), `Kugel ${n} ausgebrochen bei ${b.x}, ${b.y}`);
      assert.ok(b.x < LANE.left, `Kugel ${n} durch die Wand der Abschussbahn`);
    }
  }
});

test('der schlagende Finger verliert keine Kugel, egal wann sie auftrifft', () => {
  for (const side of [-1, 1]) for (let k = 0; k < 150; k++) {
    const { game } = log();
    game.balls.length = 0;
    const f = game.physics.flippers[side < 0 ? 0 : 1];
    const b = game.physics.add({ x: f.x - side * 45, y: 740, vy: VMAX, age: 0, still: 0 });
    for (let i = 0; i < 260; i++) {
      if (i === (k >> 1)) game.flip(side, true);
      game.step();
      const u = (b.x - f.x) * -side;
      if (u > 0 && u < 60) assert.ok(b.y < f.y + Math.tan(f.angle) * u, `durch den Finger gefallen, Schlag nach ${k >> 1} Schritten`);
    }
  }
});

test('mit gutem Timing sind Orbit, Rampe, alle Ziele und alle Bumper erreichbar', () => {
  const got = new Set();
  for (const side of [-1, 1]) for (let d = 0.8; d < 1.06; d += 0.003) {
    const game = new Game((type, data) => {
      if (type === 'loop') got.add(data.kind);
      if (type === 'target') got.add(`ziel${data.n}`);
      if (type === 'bumper') got.add(`bumper${data.i}`);
    }, rng(3));
    game.balls.length = 0;
    game.physics.add({ x: side < 0 ? 77 : 421, y: 700, age: 0, still: 0 });
    for (let t = 0; t < d + 1.6; t += STEP) { game.flip(side, t >= d && t < d + 0.2); game.step(); }
  }
  for (const what of ['orbit', 'ramp', 'ziel0', 'ziel1', 'ziel2', 'ziel3', 'ziel4', 'ziel5', 'bumper0', 'bumper1', 'bumper2']) assert.ok(got.has(what), `${what} nie getroffen`);
});

test('Plunger: zu schwach rollt zurück, voll gezogen kommt die Kugel ins Spiel', () => {
  const weak = log();
  weak.game.launch(weak.game.balls[0], 0.1);
  run(weak.game, 4);
  assert.ok(!weak.seen.enter && weak.game.waiting);
  const full = log();
  full.game.pull(true);
  run(full.game, 1.3);
  assert.equal(full.game.charge, 1);
  full.game.pull(false);
  run(full.game, 1);
  assert.equal(full.seen.enter.length, 1);
  assert.ok(full.game.saver > 0);
});

test('langsame Kugel rollt aus der Rampe zurück, schnelle kommt an der linken Inlane heraus', () => {
  const { game, seen } = log();
  game.balls.length = 0;
  const b = game.physics.add({ x: 0, y: 0, rail: { s: 1, v: 300 }, age: 0, still: 0 });
  run(game, 1.4);
  assert.ok(!b.rail && !seen.loop);
  b.rail = { s: 1, v: 1100 };
  for (let i = 0; i < 3000 && b.rail; i++) game.step();
  assert.equal(seen.loop.length, 1);
  assert.ok(Math.hypot(b.x - RAIL.pts.at(-1)[0], b.y - RAIL.pts.at(-1)[1]) < 2);
});

test('Aufträge führen vom Cadet zum Admiral, danach geht es weiter', () => {
  const { game, seen } = log(), ball = game.balls[0];
  assert.equal(RANKS[game.rank], 'Cadet');
  for (let i = 0; i < 3; i++) game.on_bumper(ball, 0);
  assert.equal(RANKS[game.rank], 'Ensign');
  for (const t of game.physics.targets.slice(0, 3)) game.on_target(ball, t);
  assert.equal(RANKS[game.rank], 'Lieutenant');
  run(game, 1.6);
  assert.ok(game.physics.targets.every((t) => !t.down), 'Bank klappt wieder hoch');
  game.loop(ball, 'orbit'); game.loop(ball, 'ramp');
  assert.equal(RANKS[game.rank], 'Captain');
  for (const t of game.physics.targets.slice(3)) game.on_target(ball, t);
  assert.ok(game.multi);
  assert.equal(RANKS[game.rank], 'Admiral');
  assert.ok(game.extra);
  assert.deepEqual(seen.mission.map((m) => m.rank), RANKS.slice(1));
  for (let n = 4; n < 40; n++) assert.ok(mission(n).goal > 0 && mission(n).text.length <= 40);
});

test('Multiball bringt drei Kugeln ins Spiel und endet bei der letzten', () => {
  const { game } = log();
  game.launch(game.balls[0], 1);
  run(game, 0.8);
  game.startMulti();
  let most = 0;
  for (let i = 0; i < 6 / STEP; i++) { game.step(); most = Math.max(most, game.balls.filter((b) => b.x < LANE.left).length); }
  assert.ok(most >= 2);
  assert.equal(game.balls.length + game.queue, 3);
  game.saver = 0;
  game.balls.splice(0, 2);
  game.balls[0].y = 990;
  game.queue = 1;
  run(game, STEP);
  assert.ok(!game.multi && game.lit.every((l) => !l));
});

test('zu viel Rütteln: erst Warnung, dann Tilt, danach gehen die Finger wieder', () => {
  const { game, seen } = log();
  game.nudge(); game.nudge();
  assert.ok(!seen.warn);
  game.nudge();
  assert.equal(seen.warn.length, 1);
  game.flip(-1, true);
  game.nudge();
  assert.equal(seen.tilt.length, 1);
  game.flip(-1, true);
  assert.ok(!game.physics.flippers[0].on);
  run(game, 3);
  game.flip(-1, true);
  assert.ok(game.physics.flippers[0].on);
});

test('ganze Spiele: alles bleibt im Tisch, nichts hängt, jedes Spiel endet', () => {
  let ways = 0;
  for (let seed = 0; seed < 25; seed++) {
    const { game, seen } = log(seed);
    play(game, rng(seed + 500), 1500, (g) => { for (const b of g.balls) assert.ok(inside(b), `Spiel ${seed}: Kugel bei ${b.x}, ${b.y}`); });
    assert.ok(game.over, `Spiel ${seed} läuft nach 25 Minuten noch`);
    assert.ok(game.ball >= BALLS && game.score > 0 && Number.isSafeInteger(game.score));
    assert.ok((seen.unstick?.length || 0) < 10, `Spiel ${seed}: Kugel hängt zu oft`);
    ways += (seen.loop?.length || 0);
  }
  assert.ok(ways > 25);
});
