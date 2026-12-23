import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, BALLS, HOLD } from '../src/game.js';
import { STEP, VMAX } from '../src/physics.js';
import { BALL, BUMPERS, CORE, LANE, RAIL, RUBBERS, SATELLITES } from '../src/table.js';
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

test('beschossen aus allen Richtungen: Kugel endet nie in Bumper, Satellit oder Gummi-Post', () => {
  for (const c of [...BUMPERS, ...SATELLITES, ...RUBBERS]) for (let k = 0; k < 72; k++) {
    const { game } = log(k), a = k * Math.PI / 36;
    game.balls.length = 0;
    const b = game.physics.add({ x: c.x + Math.cos(a) * (c.r + 24), y: c.y + Math.sin(a) * (c.r + 24), vx: -VMAX * Math.cos(a), vy: -VMAX * Math.sin(a), age: 0, still: 0, free: 9 });
    let side = 1;
    for (let i = 0; i < 40; i++) {
      game.physics.step();
      assert.ok(Math.hypot(b.x - c.x, b.y - c.y) > c.r + BALL - 6, 'Kugel im Hindernis');
      if (i < 12) side = Math.min(side, (b.x - c.x) * Math.cos(a) + (b.y - c.y) * Math.sin(a));
    }
    assert.ok(side > 0, 'durch das Hindernis geflogen');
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

test('mit gutem Timing sind Orbit, Rampe, Core, alle Ziele und alle Bumper erreichbar', () => {
  const got = new Set();
  for (const side of [-1, 1]) for (let d = 0.8; d < 1.06; d += 0.003) {
    const game = new Game((type, data) => {
      if (type === 'loop') got.add(data.kind);
      if (type === 'target') got.add(`ziel${data.n}`);
      if (type === 'bumper' || type === 'satellite') got.add(`${type}${data.i}`);
      if (type === 'core') got.add('core');
    }, rng(3));
    game.balls.length = 0;
    game.physics.add({ x: side < 0 ? 77 : 421, y: 700, age: 0, still: 0 });
    for (let t = 0; t < d + 1.6; t += STEP) { game.flip(side, t >= d && t < d + 0.2); game.step(); }
  }
  for (const what of ['orbit', 'ramp', 'ziel0', 'ziel1', 'ziel2', 'ziel3', 'ziel4', 'ziel5', 'bumper0', 'bumper1', 'bumper2', 'satellite0', 'satellite1', 'core']) assert.ok(got.has(what), `${what} nie getroffen`);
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
  assert.ok(game.multi, 'eine geräumte Bank startet Multiball');
  run(game, 1.6);
  assert.ok(game.physics.targets.every((t) => !t.down) && !game.lit.includes(true), 'Bank fährt wieder hoch');
  game.loop(ball, 'orbit'); game.loop(ball, 'ramp');
  assert.equal(RANKS[game.rank], 'Captain');
  game.multi = false;
  for (const t of game.physics.targets.slice(3)) game.on_target(ball, t);
  assert.equal(RANKS[game.rank], 'Admiral');
  assert.ok(game.extra);
  assert.deepEqual(seen.mission.map((m) => m.rank), RANKS.slice(1));
  for (let n = 4; n < 40; n++) assert.ok(mission(n).goal > 0 && mission(n).text.length <= 40);
});

test('Multiball bringt drei Kugeln ins Spiel und endet bei der letzten', () => {
  const { game } = log();
  game.launch(game.balls[0], 1);
  run(game, 0.8);
  game.startMulti(3);
  let most = 0;
  for (let i = 0; i < 6 / STEP; i++) { game.step(); most = Math.max(most, game.balls.filter((b) => b.x < LANE.left).length); }
  assert.ok(most >= 2);
  assert.equal(game.balls.length + game.queue, 3);
  game.saver = 0;
  game.balls.splice(0, 2);
  Object.assign(game.balls[0], { x: 249, y: 990, rail: null, held: false });
  game.queue = 1;
  run(game, STEP);
  assert.ok(!game.multi);
});

test('Core hält die Kugel 0,7 s, wirft sie nach oben oder seitlich aus, der dritte Treffer startet Multiball', () => {
  const { game, seen } = log();
  for (let n = 1; n <= 3; n++) {
    game.balls.length = 0;
    const b = game.physics.add({ x: CORE.x + 30, y: CORE.y + 4, vx: -200, vy: 0, age: 0, still: 0 });
    for (let i = 0; i < 300 && !b.held; i++) game.step();
    assert.ok(b.held, 'Magnet fängt die Kugel');
    run(game, HOLD - 0.05);
    assert.ok(b.held);
    const before = game.score;
    run(game, 0.06);
    assert.ok(!b.held && Math.hypot(b.vx, b.vy) > 700 && b.vy < 0);
    assert.ok(game.score - before >= 500);
    assert.equal(seen.eject.length, n);
    assert.equal(game.multi, n === 3);
  }
});

test('O, M und X erhöhen den Faktor bis ×5, ab ×3 gibt es Overdrive, eine neue Kugel beginnt bei ×1', () => {
  const { game, seen } = log();
  const spell = () => { for (const i of [0, 1, 2]) game.rollover(i); };
  spell();
  assert.equal(game.multiplier, 2);
  assert.ok(!game.overdrive);
  spell();
  assert.equal(game.multiplier, 3);
  assert.equal(game.factor, 6, 'Overdrive verdoppelt');
  game.score = 0;
  game.add(100);
  assert.equal(game.score, 600);
  run(game, 12.1);
  assert.equal(game.factor, 3);
  for (let i = 0; i < 4; i++) spell();
  assert.equal(game.multiplier, 5);
  assert.equal(seen.multiplier.length, 6);
  game.balls[0].y = 990; game.balls[0].x = 249;
  run(game, STEP);
  assert.equal(game.multiplier, 1);
  assert.equal(game.ball, 2);
});

test('viele Treffer in schneller Folge starten Overdrive, langsame nicht', () => {
  const quick = log().game, slow = log().game;
  for (let i = 0; i < 14; i++) { quick.on_bumper(quick.balls[0], 0); run(quick, 0.2); }
  assert.ok(quick.overdrive > 0);
  for (let i = 0; i < 20; i++) { slow.on_bumper(slow.balls[0], 0); run(slow, 1.5); }
  assert.ok(!slow.overdrive);
});

test('Ball-Save rettet je Abschuss genau einmal', () => {
  const { game, seen } = log(), lose = () => { game.balls[0].x = 249; game.balls[0].y = 990; };
  game.launch(game.balls[0], 1);
  run(game, 0.8);
  assert.ok(game.saver > 6);
  lose();
  run(game, 3);
  assert.equal(game.ball, 1);
  assert.equal(seen.drain[0].saved, true);
  lose();
  run(game, STEP);
  assert.equal(game.ball, 2);
});

test('schnelle Kugel lässt den Spinner länger drehen', () => {
  const turns = [300, 1200].map((v) => { const { game, seen } = log(); game.balls.length = 0; game.physics.add({ x: 41, y: 345, vy: -v, age: 0, still: 0 }); run(game, 0.05); game.balls.length = 0; game.balls.push({ x: 100, y: 500, px: 0, py: 0, vx: 0, vy: 0, held: true, hold: 99, age: 0 }); run(game, 5); return seen.spin?.length || 0; });
  assert.ok(turns[1] > turns[0] * 2, turns.join(' / '));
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
