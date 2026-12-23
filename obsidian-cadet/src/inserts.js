// Leuchteinsätze im Spielfeld: wo sie sitzen und wann sie wie hell sind. Zeichnet nichts.
import { CORE, LANES, MID, ROLLOVERS, TARGETS } from './table.js';
import { RANKS } from './missions.js';
import { AMBER, CYAN, MAGENTA, RED } from './palette.js';

export const PLANET = { x: MID, y: 552, r: 76 };
const { PI, sin, cos, floor, max } = Math;

/** Pfeilkette entlang einer Schussbahn, `i` zählt in Schussrichtung */
const chain = (group, color, pts) => pts.map(([x, y, a], i) => ({ kind: 'arrow', group, i, x, y, a, r: 9, color }));

export const INSERTS = [
  ...TARGETS.map((t, i) => ({ kind: 'target', i, x: t.side ? 2 * MID - 108 : 108, y: t.y, r: 7, color: AMBER })),
  ...RANKS.map((_, i) => { const a = PI * (0.83 - i * 0.165); return { kind: 'rank', i, x: PLANET.x + cos(a) * 118, y: PLANET.y + sin(a) * 118, r: 8.5, color: CYAN }; }),
  ...ROLLOVERS.map((p, i) => ({ kind: 'roll', i, letter: 'OMX'[i], x: p.x, y: p.y, r: 11, color: CYAN })),
  ...LANES.map((p, i) => ({ kind: 'lane', i, x: p.x, y: p.y, r: 6, color: p.kind === 'in' ? CYAN : MAGENTA })),
  ...[-1, 0, 1].map((k, i) => ({ kind: 'core', i, x: CORE.x + k * 21, y: CORE.y + 45 - Math.abs(k) * 6, r: 5, color: RED })),
  { kind: 'saver', i: 0, x: MID, y: 916, r: 9.5, color: AMBER },
  ...chain('orbit', CYAN, [[136, 500, -2.1], [113, 462, -2.1], [41, 382, -1.7], [41, 296, -1.55]]),
  ...chain('ramp', CYAN, [[362, 524, -1.21], [375, 490, -1.21], [388, 456, -1.21]]),
  ...chain('left', AMBER, [[136, 560, PI]]),
  ...chain('right', AMBER, [[2 * MID - 136, 560, 0]]),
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
    case 'roll': return game.roll[l.i] ? 1 : wants === 'roll' ? 0.7 * blink : 0.08;
    case 'core': return l.i < game.cores || game.multi ? 1 : (wants === 'multi' || wants === 'core') ? 0.8 * blink : 0;
    case 'saver': return game.saver > 0 ? 0.15 + 0.85 * blink : 0;
    case 'lane': return l.color === CYAN ? 0.7 : 0.15;
    case 'target': {
      if (game.lit[l.i]) return 1;
      if (game.multi) return floor(t * 9 + l.i) % 3 ? 0.1 : 1;
      if (wants === 'multi' || wants === 'drop') return blink;
      // Fehlt in der Bank nur noch ein Ziel, lockt es
      const bank = game.lit.slice(l.i < 3 ? 0 : 3, l.i < 3 ? 3 : 6);
      return bank.filter(Boolean).length === 2 ? 0.8 * blink : 0;
    }
    default: {
      if (l.group === 'orbit' || l.group === 'ramp') return wants === 'loop' || game.multi ? chase(l.group === 'orbit' ? 5 : 4) : 0;
      return wants === 'multi' || wants === 'drop' ? blink : 0;
    }
  }
}
