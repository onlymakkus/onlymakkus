// Steine, Drehungen und Wall-Kicks nach dem Super Rotation System (SRS).
// Koordinaten: x nach rechts, y nach unten.
export const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
export const GARBAGE = 8;

// Feldwert = Farbe (1–7 Stein, 8 Garbage) | Verbindungsmaske << 4.
// Die Maske sagt, an welchen Seiten derselbe Stein weitergeht, damit die
// Leuchtkante nur außen herum läuft.
export const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;
export const colorOf = (v) => v & 15;
export const maskOf = (v) => v >> 4;

const BASE = {
  I: [4, [[0, 1], [1, 1], [2, 1], [3, 1]]],
  O: [0, [[1, 0], [2, 0], [1, 1], [2, 1]]],
  T: [3, [[1, 0], [0, 1], [1, 1], [2, 1]]],
  S: [3, [[1, 0], [2, 0], [0, 1], [1, 1]]],
  Z: [3, [[0, 0], [1, 0], [1, 1], [2, 1]]],
  J: [3, [[0, 0], [0, 1], [1, 1], [2, 1]]],
  L: [3, [[2, 0], [0, 1], [1, 1], [2, 1]]],
};

/** SHAPES[typ][drehung] = Liste aus [x, y, feldwert] */
export const SHAPES = Object.fromEntries(TYPES.map((type, i) => {
  const [size, base] = BASE[type];
  let cells = base;
  const states = [];
  for (let r = 0; r < 4; r++) {
    const has = (x, y) => cells.some((c) => c[0] === x && c[1] === y);
    states.push(cells.map(([x, y]) => {
      const mask = (has(x, y - 1) && UP) | (has(x + 1, y) && RIGHT) | (has(x, y + 1) && DOWN) | (has(x - 1, y) && LEFT);
      return [x, y, (i + 1) | (mask << 4)];
    }));
    if (size) cells = cells.map(([x, y]) => [size - 1 - y, x]);
  }
  return [type, states];
}));

// Kick-Tabellen in der üblichen SRS-Schreibweise (y nach oben).
const JLSTZ = {
  '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
};
JLSTZ['12'] = JLSTZ['10'];
JLSTZ['21'] = JLSTZ['01'];
JLSTZ['30'] = JLSTZ['32'];
JLSTZ['03'] = JLSTZ['23'];
const I = {
  '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
};
I['23'] = I['10'];
I['32'] = I['01'];
I['30'] = I['21'];
I['03'] = I['12'];

export const kicks = (type, from, to) =>
  type === 'O' ? [[0, 0]] : (type === 'I' ? I : JLSTZ)[`${from}${to}`];

export const COLS = 10;
export const ROWS = 40;
export const TOP = 20; // erste sichtbare Reihe
export const PREVIEW = 5;

export const TUNING = {
  das: 140,           // ms bis zur Wiederholung beim Halten
  arr: 25,            // ms zwischen den Wiederholungen
  softDrop: 30,       // ms je Reihe beim Soft Drop (oder 20-fache Schwerkraft)
  lockDelay: 500,     // ms Bedenkzeit am Boden
  lockResets: 15,     // so oft setzt Schieben/Drehen die Bedenkzeit zurück
  duelLevelMs: 30000, // im Duell steigt das Tempo alle 30 s
  garbageCap: 8,      // höchstens so viele Müll-Reihen auf einmal
};

// Punkte und Angriff je nach Drehung (none/mini/full) und Zahl geräumter Reihen
export const POINTS = { none: [0, 100, 300, 500, 800], mini: [100, 200, 400], full: [400, 800, 1200, 1600] };
export const POINTS_PERFECT = [0, 800, 1200, 1800, 2000];
export const ATTACK = { none: [0, 0, 1, 2, 4], mini: [0, 0, 1], full: [0, 2, 4, 6] };
export const ATTACK_COMBO = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5];
export const ATTACK_PERFECT = 10;

// Leuchtfarben, Index = Feldwert (0 leer, 1–7 I O T S Z J L, 8 Müll)
export const COLORS = [null, '#5feaff', '#ffd45e', '#c583ff', '#66f7a0', '#ff5f78', '#6c98ff', '#ff9f55', '#8c98ab'];
