// Spielt ohne Grafik: zieht den Plunger, schlägt, wenn eine Kugel auf dem Finger liegt.
import { STEP } from '../src/physics.js';
import { FLIPPER, LANE } from '../src/table.js';

export function rng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}

export function play(game, random, seconds, check = () => {}) {
  const hold = [0, 0];
  let pull = 0;
  for (let i = 0; i < seconds / STEP && !game.over; i++) {
    if (i % 5 === 0) {
      if (game.waiting && !game.pulling && !pull) { game.pull(true); pull = 0.4 + 0.75 * random(); }
      if (pull) { pull = Math.max(0, pull - 5 * STEP); if (!pull) game.pull(false); }
      game.physics.flippers.forEach((f, n) => {
        const reach = 30 + 40 * random();
        const near = game.balls.some((b) => !b.rail && b.x < LANE.left && b.vy > -100 && b.y > FLIPPER.y - 26 && b.y < 890 && (b.x - f.x) * -f.side > reach && (b.x - f.x) * -f.side < 92);
        if (near && !hold[n] && random() < 0.6) hold[n] = 0.16;
        hold[n] = Math.max(0, hold[n] - 5 * STEP);
        game.flip(f.side, hold[n] > 0);
      });
    }
    game.step();
    check(game, i);
  }
}
