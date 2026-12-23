// Leuchteinsätze im Spielfeld: wo sie sitzen und wann sie wie hell sind. Zeichnet nichts.
import { LANES, MID, ROLLOVERS, TARGETS } from './table.js';
import { RANKS } from './missions.js';
import { AMBER, CYAN, MAGENTA } from './palette.js';

export const PLANET = { x: MID, y: 552, r: 76 };
const { PI, sin, cos, floor, max } = Math;

/** Pfeilkette entlang einer Schussbahn, `i` zählt in Schussrichtung */
const chain = (group, color, pts) => pts.map(([x, y, a], i) => ({ kind: 'arrow', group, i, x, y, a, r: 9, color }));

export const INSERTS = [
  ...TARGETS.map((t, i) => ({ kind: 'target', i, x: t.side === 'drop' ? 108 : 2 * MID - 108, y: t.y, r: 7, color: AMBER })),
  ...RANKS.map((_, i) => { const a = PI * (0.83 - i * 0.165); return { kind: 'rank', i, x: PLANET.x + cos(a) * 118, y: PLANET.y + sin(a) * 118, r: 8.5, color: CYAN }; }),
  ...ROLLOVERS.map((p, i) => ({ kind: 'roll', i, x: p.x, y: p.y, r: 7, color: CYAN })),
  ...LANES.map((p, i) => ({ kind: 'lane', i, x: p.x, y: p.y, r: 6, color: p.kind === 'in' ? CYAN : MAGENTA })),
  { kind: 'saver', i: 0, x: MID, y: 916, r: 9.5, color: AMBER },
  ...chain('orbit', CYAN, [[136, 500, -2.1], [113, 462, -2.1], [41, 382, -1.7], [41, 296, -1.55]]),
  ...chain('ramp', CYAN, [[362, 524, -1.21], [375, 490, -1.21], [388, 456, -1.21]]),
  ...chain('drop', AMBER, [[136, 560, PI]]),
  ...chain('stand', AMBER, [[2 * MID - 136, 560, 0]]),
  ...chain('bumper', MAGENTA, [[262, 434, -PI / 2], [262, 408, -PI / 2], [262, 382, -PI / 2]]),
];

/** Lauflichter vor dem Abschuss: drei Muster im Wechsel, weich ineinander */
function attract(l, t) {
  const show = floor(t / 3.6) % 3, dx = l.x - PLANET.x, dy = l.y - PLANET.y;
  const phase = show === 0 ? l.y / 150 + t * 0.75 : show === 1 ? Math.hypot(dx, dy) / 170 - t * 0.7 : Math.atan2(dy, dx) / PI + t * 0.5;
  return 0.12 + 0.88 * max(0, cos(phase * 2 * PI)) ** 3;
}

/** Helligkeit 0 bis 1 */
export function level(l, game, t, idle) {
  if (idle) return l.kind === 'rank' && l.i <= game.rank ? 1 : attract(l, t);
  const wants = game.mission.lamp, blink = 0.5 + 0.5 * sin(t * 9);
  const chase = (steps) => max(0.1, 1 - ((t * 4.5 - l.i + 40) % steps) * 0.55);
  switch (l.kind) {
    case 'rank': return l.i <= game.rank ? 1 : l.i === game.rank + 1 ? 0.18 + 0.2 * sin(t * 3) : 0;
    case 'roll': return game.roll[l.i] ? 1 : 0.1;
    case 'saver': return game.saver > 3 ? 1 : game.saver > 0 ? blink : 0;
    case 'lane': return l.color === CYAN ? 0.7 : 0.15;
    case 'target': {
      if (game.multi) return floor(t * 9 + l.i) % 3 ? 0.1 : 1;
      if (game.lit[l.i]) return 1;
      const drop = l.i < 3, asked = wants === 'targets' || (drop && wants === 'drop');
      return asked ? blink : game.lit.filter(Boolean).length > 2 ? 0.45 * blink : 0;
    }
    default: {
      const g = l.group, side = game.lit.slice(...(g === 'drop' ? [0, 3] : [3, 6]));
      if (g === 'orbit' || g === 'ramp') return wants === 'loop' || game.multi ? chase(g === 'orbit' ? 5 : 4) : 0;
      if (g === 'bumper') return wants === 'bumper' && !game.multi ? chase(4) : 0;
      return (wants === 'targets' && side.includes(false)) || (g === 'drop' && wants === 'drop') ? blink : 0;
    }
  }
}
