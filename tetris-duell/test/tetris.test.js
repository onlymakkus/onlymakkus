import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, bag } from '../src/tetris.js';
import { SHAPES, colorOf, TYPES, COLS, ROWS, TOP, TUNING } from '../src/constants.js';

const make = (opts = {}) => {
  const events = [];
  const g = new Game({ seed: 7, ...opts, emit: (type, d) => events.push({ type, ...d }) });
  g.start();
  g.events = events;
  g.last = (type) => events.findLast((e) => e.type === type);
  return g;
};
// Feld von unten aus Text aufbauen, letzte Zeile = Boden.
const fill = (g, rows) => rows.forEach((row, i) => [...row].forEach((c, x) => {
  g.cells[(ROWS - rows.length + i) * COLS + x] = c === '.' ? 0 : 8;
}));
const put = (g, type, r, x, y) => { g.piece = { type, r, x, y, low: y, lock: 0, resets: 0, fall: 0, spun: false, kick: 0 }; };

test('7-Bag: je sieben Steine kommt jeder genau einmal, gleicher Seed gleiche Folge', () => {
  const a = bag(123), b = bag(123);
  for (let i = 0; i < 50; i++) {
    const seven = Array.from({ length: 7 }, () => a.next().value);
    assert.deepEqual([...seven].sort(), [...TYPES].sort());
    assert.deepEqual(seven, Array.from({ length: 7 }, () => b.next().value));
  }
});

test('Drehung: vier Vierteldrehungen führen zurück, I dreht nach SRS', () => {
  const g = make();
  for (const type of TYPES) {
    put(g, type, 0, 3, 25);
    for (let i = 0; i < 4; i++) g.press('cw');
    assert.deepEqual([g.piece.r, g.piece.x, g.piece.y], [0, 3, 25], type);
  }
  assert.deepEqual(SHAPES.I[1].map((c) => c[0]), [2, 2, 2, 2]);
  assert.deepEqual(SHAPES.I[3].map((c) => c[0]), [1, 1, 1, 1]);
});

test('Wall-Kick: I an der linken Wand lässt sich drehen', () => {
  const g = make();
  put(g, 'I', 1, -2, 25); // steht senkrecht in Spalte 0
  g.press('cw');
  assert.equal(g.piece.r, 2);
  assert.equal(g.piece.x, 0);
});

test('Hold: einmal pro Stein, danach wieder frei', () => {
  const g = make();
  const first = g.piece.type, second = g.queue[0];
  g.press('hold');
  assert.equal(g.held, first);
  assert.equal(g.piece.type, second);
  g.press('hold');
  assert.equal(g.held, first);
  g.press('hard');
  g.press('hold');
  assert.equal(g.piece.type, first);
});

test('Tetris räumt vier Reihen, gibt 800 Punkte und 4 Angriff, danach Back-to-Back', () => {
  const g = make({ duel: true });
  const well = Array(9).fill('XXXXXXXXX.');
  fill(g, well);
  put(g, 'I', 1, 7, 25);
  g.score = 0;
  g.press('hard');
  let e = g.last('lock');
  assert.equal(e.rows.length, 4);
  assert.equal(e.attack, 4);
  assert.equal(g.score, 800 + e.dropped * 2);
  assert.equal(g.height, 5);
  put(g, 'I', 1, 7, 25);
  g.press('hard');
  e = g.last('lock');
  assert.ok(e.b2b);
  assert.equal(e.attack, 5);
});

test('T-Spin Double wird erkannt', () => {
  const g = make({ duel: true });
  fill(g, ['....X.....', 'XX...XXXXX', 'XXX.XXXXXX']);
  // T senkrecht (Spitze links) in den Schacht, dann nach unten zeigend drehen
  put(g, 'T', 1, 2, ROWS - 3);
  assert.ok(g.fits('T', 1, 2, ROWS - 3));
  g.press('cw');
  assert.equal(g.piece.r, 2);
  g.press('hard');
  const e = g.last('lock');
  assert.equal(e.spin, 'full');
  assert.equal(e.rows.length, 2);
  assert.equal(e.attack, 4);
});

test('Lock Delay: 500 ms am Boden, Schieben verlängert, aber nicht endlos', () => {
  const g = make();
  put(g, 'O', 0, 3, ROWS - 2);
  g.update(480);
  assert.equal(g.pieces, 0);
  g.press('left'); g.release('left');
  g.update(480);
  assert.equal(g.pieces, 0);
  g.update(40);
  assert.equal(g.pieces, 1);

  put(g, 'O', 0, 3, ROWS - 4);
  for (let i = 0; i < 40 && g.pieces === 1; i++) {
    const d = i % 2 ? 'left' : 'right';
    g.press(d); g.release(d);
    g.update(100);
  }
  assert.equal(g.pieces, 2);
});

test('DAS/ARR: erst Verzögerung, dann schnelle Wiederholung bis zur Wand', () => {
  const g = make();
  put(g, 'O', 0, 3, 25);
  g.press('left');
  assert.equal(g.piece.x, 2);
  g.update(TUNING.das);
  assert.equal(g.piece.x, 2);
  g.update(TUNING.arr + 4);
  assert.equal(g.piece.x, 1);
  g.update(300);
  assert.equal(g.piece.x, -1);
});

test('Garbage: wird abgewehrt, schlägt sonst mit genau einem Loch ein', () => {
  const g = make({ duel: true });
  g.receive(3);
  fill(g, Array(5).fill('XXXXXXXXX.'));
  put(g, 'I', 1, 7, 25);
  g.press('hard');
  let e = g.last('lock');
  assert.equal(e.blocked, 3);
  assert.equal(e.attack, 1);
  assert.equal(g.pending, 0);

  const h = make({ duel: true });
  h.receive(4);
  assert.equal(h.pending, 4);
  assert.equal(h.height, 0, 'erst beim nächsten Stein');
  h.press('hard');
  assert.equal(h.pending, 0);
  for (let y = ROWS - 4; y < ROWS; y++) {
    const row = [...h.cells.subarray(y * COLS, (y + 1) * COLS)];
    assert.equal(row.filter((v) => v === 0).length, 1);
    assert.ok(row.every((v) => v === 0 || colorOf(v) === 8));
  }
});

test('Duell ist fair: gleicher Seed gibt beiden dieselben Steine und dieselben Löcher', () => {
  const a = make({ seed: 99, duel: true }), b = make({ seed: 99, duel: true });
  for (const g of [a, b]) { g.receive(1); g.receive(2); }
  assert.deepEqual(a.incoming, b.incoming);
  const seq = (g) => Array.from({ length: 60 }, () => { const t = g.piece.type; g.cells.fill(0); g.press('hard'); return t; });
  assert.deepEqual(seq(a), seq(b));
});

test('Zufallsspiel endet sauber und verliert keine Felder', () => {
  for (let seed = 0; seed < 40; seed++) {
    const g = make({ seed });
    const acts = ['left', 'right', 'cw', 'ccw', 'hard', 'hold', 'soft'];
    let n = seed + 1;
    while (!g.over) {
      n = (n * 48271) % 2147483647;
      const a = acts[n % acts.length];
      g.press(a);
      g.update(n % 90);
      g.release(a);
      const filled = g.cells.reduce((c, v) => c + (v ? 1 : 0), 0);
      assert.equal(filled, g.pieces * 4 - g.lines * COLS);
    }
    assert.ok(g.height >= ROWS - TOP - 1);
  }
});
