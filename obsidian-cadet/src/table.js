// Der Tisch als reine Geometrie, ohne DOM. Einheit: 540 × 960, y zeigt nach unten.
// Das Spielfeld ist um x = 249 gespiegelt, rechts daneben liegt die Abschussbahn.
export const W = 540, H = 960, BALL = 10.5;
export const MID = 249;
const flip = (x) => 2 * MID - x;
const { PI } = Math;

/** Mittelpunkt und Radien der beiden Bögen oben. Dazwischen läuft der Hyperspace-Orbit. */
export const ARCH = { x: 270, y: 270, outer: 250, inner: 208 };
const onArch = (R, a) => [ARCH.x + R * Math.cos(a), ARCH.y + R * Math.sin(a)];

export const LANE = { x: 499, rest: 872, left: 478, right: 520 };
export const DRAIN = 985;

/** Wände als Linienzüge. `r` ist die halbe Dicke. */
export const WALLS = [
  { pts: [[20, 270], [20, 470], [52, 510], [52, 610], [20, 650], [20, 1000]], r: 2 },
  { pts: [[520, 270], [520, 1000]], r: 2 },
  { pts: [[478, 270], [478, 1000]], r: 3 },
  { pts: [[478, 470], [446, 510], [446, 610], [478, 650]], r: 2 },
  { pts: [[62, 270], [62, 350], [70, 382]], r: 3 },
  { pts: [[54, 690], [54, 776], [149, 824]], r: 3 },
  { pts: [[flip(54), 690], [flip(54), 776], [flip(149), 824]], r: 3 },
];

export const ARCS = [
  { ...ARCH, R: ARCH.outer, a0: -PI, a1: 0, r: 2 },
  { ...ARCH, R: ARCH.inner, a0: -PI, a1: -PI * 0.75, r: 3 },
  { ...ARCH, R: ARCH.inner, a0: -PI / 4, a1: 0, r: 3 },
];

/** Trennstege über den drei Rollover-Bahnen */
export const POSTS = [198, 246, 294, 342].map((x) => ({ x, y0: 94, y1: 124, r: 3.5 }));
export const ROLLOVERS = [222, 270, 318].map((x) => ({ x, y: 110 }));

export const BUMPERS = [
  { x: 196, y: 226, r: 28 },
  { x: 330, y: 216, r: 28 },
  { x: 262, y: 312, r: 28 },
];

/** Kleine Bumper neben dem Core, sie stoßen schwächer ab */
export const SATELLITES = [{ x: 158, y: 432, r: 13 }, { x: 333, y: 446, r: 13 }];

/** Gummi-Posts: lenken Kugeln aus der Mitte auf die Finger und beleben die Seiten. Die Schussbahnen bleiben frei. */
export const RUBBERS = [[205, 604], [293, 604], [108, 322], [434, 268]].map(([x, y]) => ({ x, y, r: 6.5 }));

/** Obsidian-Core: zieht im Umkreis `pull` leicht an und fängt, was näher als `hold` kommt. */
export const CORE = { x: 262, y: 404, r: 23, pull: 46, hold: 11 };

/** Dreiecke über den Flipperfingern, die Seite von `a` nach `c` schleudert. */
export const SLINGS = [
  { a: [96, 662], b: [96, 748], c: [148, 776], r: 4 },
  { a: [flip(96), 662], b: [flip(96), 748], c: [flip(148), 776], r: 4 },
];

/** Zwei Target-Bänke, `side` ist 0 links und 1 rechts */
export const TARGETS = [0, 1].flatMap((side) => [528, 560, 592].map((y, i) => ({ side, i, x: side ? flip(56) : 56, y, half: 13, r: 3 })));

/**
 * Einwegtore. Wer aus der Laufrichtung kommt, fährt durch, von der anderen Seite ist zu.
 * `n` zeigt auf die gesperrte Seite, also dorthin, wo man nach dem Durchfahren ist.
 */
const gate = (a, turn, name) => {
  const [ax, ay] = onArch(ARCH.inner, a), [bx, by] = onArch(ARCH.outer, a);
  return { name, ax, ay, bx, by, nx: -Math.sin(a) * turn, ny: Math.cos(a) * turn, r: 2 };
};
export const GATES = [gate(-PI * 0.75, 1, 'orbit'), gate(-PI / 4, -1, 'launch')];

export const SPINNER = { x: 41, y: 330, half: 18 };
export const LANES = [
  { x: 77, y: 730, kind: 'in' }, { x: flip(77), y: 730, kind: 'in' },
  { x: 39, y: 730, kind: 'out' }, { x: flip(39), y: 730, kind: 'out' },
];

/** Winkel vom Drehpunkt aus, für den rechten Finger wird gespiegelt. */
export const FLIPPER = { x: 157, y: 838, length: 74, base: 12, tip: 7, rest: 0.47, up: -0.54 };

// ---------- Rampe ----------
const DIR = [0.352, -0.936], ACROSS = [0.936, 0.352], MOUTH = [407, 408];
const at = (along, side) => [MOUTH[0] + DIR[0] * along + ACROSS[0] * side, MOUTH[1] + DIR[1] * along + ACROSS[1] * side];
export const RAMP = {
  dir: DIR, mouth: MOUTH, entry: 12, half: 25,
  // Das Dach läuft spitz zu, damit von oben nichts liegen bleibt.
  wall: { pts: [at(-4, -30), at(14, -25), at(42, -24), at(62, 0), at(42, 24), at(14, 25), at(-4, 30)], r: 3 },
};

/** Schiene über dem Spielfeld: gleichmäßig abgetastete Kurve, `at(s)` liefert Ort und Richtung. */
export const RAIL = (() => {
  const keys = [at(RAMP.entry, 0), at(48, 0), [432, 300], [420, 222], [372, 172], [270, 150], [170, 172], [108, 236], [86, 330], [80, 450], [77, 570], [77, 662]];
  const raw = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const p0 = keys[i - 1] || keys[i], p1 = keys[i], p2 = keys[i + 1], p3 = keys[i + 2] || p2;
    for (let k = 0; k < 24; k++) {
      const t = k / 24, f = (n) => 0.5 * (2 * p1[n] + (p2[n] - p0[n]) * t + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t ** 3);
      raw.push([f(0), f(1)]);
    }
  }
  raw.push(keys.at(-1));
  const pts = [], STEP = 4;
  let carry = 0;
  for (let i = 1; i < raw.length; i++) {
    const [ax, ay] = raw[i - 1], [bx, by] = raw[i], d = Math.hypot(bx - ax, by - ay);
    let s = carry;
    for (; s < d; s += STEP) pts.push([ax + (bx - ax) * s / d, ay + (by - ay) * s / d]);
    carry = s - d;
  }
  const length = (pts.length - 1) * STEP;
  return {
    pts, length,
    at(s) {
      const f = Math.max(0, Math.min(length - 0.01, s)) / STEP, i = Math.floor(f), k = f - i, [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, tx: (bx - ax) / STEP, ty: (by - ay) / STEP };
    },
  };
})();
