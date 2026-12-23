import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)),
  key: (i) => [...store.keys()][i], get length() { return store.size; },
};
const { SOLUTIONS, ALLOWED_GUESSES } = await import('../src/words.js');
const { OLD_WORDS } = await import('../src/legacy.js');
const g = await import('../src/game.js');
const s = await import('../src/storage.js');

const play = (key, { won = true, live = true } = {}) => {
  const word = g.solutionFor(key);
  s.saveGame(key, { word, guesses: won ? [word] : Array(6).fill('XXXXX'), draft: '', live });
};
const fresh = () => { store.clear(); store.set('om_wordle_meta', '{}'); };

test('Wortlisten: fünf Buchstaben, keine Doppelungen', () => {
  assert.ok(SOLUTIONS.length >= 500);
  assert.equal(new Set(SOLUTIONS).size, SOLUTIONS.length);
  for (const w of ALLOWED_GUESSES) assert.match(w, /^[A-ZÄÖÜ]{5}$/);
  assert.ok(ALLOWED_GUESSES.size >= SOLUTIONS.length * 3);
});

test('Kalender: ein Wort pro Tag, auch über Zeitumstellung und Jahreswechsel', () => {
  assert.equal(g.solutionFor('2026-01-01'), SOLUTIONS[0]);
  for (let i = 0; i < 1500; i++) assert.equal(g.dayIndex(g.keyOf(i)), i);
  assert.equal(g.solutionFor(g.keyOf(SOLUTIONS.length)), SOLUTIONS[0]);
  assert.ok(g.isPlayable('2026-12-23', '2026-12-23'));
  for (const bad of ['2026-12-24', '2025-12-31', '2026-02-30', 'x', null]) assert.ok(!g.isPlayable(bad, '2026-12-23'));
});

test('Umstieg: am 23. und 24.12.2026 gilt noch das Wort des alten Spiels', () => {
  assert.equal(g.solutionFor('2026-12-23'), OLD_WORDS[355 % OLD_WORDS.length]);
  assert.equal(g.solutionFor('2026-12-24'), OLD_WORDS[356 % OLD_WORDS.length]);
});

test('Auswertung mit doppelten Buchstaben', () => {
  const short = (a, b) => g.evaluate(a, b).map((x) => x[0]).join('');
  assert.equal(short('TASSE', 'TASSE'), 'ccccc');
  assert.equal(short('SUSSE', 'MASSE'), 'aaccc');
  assert.equal(short('ESSEN', 'SEIFE'), 'ppapa');
  assert.equal(short('ANNNA', 'NACHT'), 'ppaaa');
  assert.equal(g.normalize('ß'), 'SS');
});

test('Serie: nur Tage, die am Tag selbst gelöst wurden', () => {
  fresh();
  play('2026-03-27'); play('2026-03-28'); play('2026-03-29'); play('2026-03-30');
  assert.equal(s.stats(s.allGames(), '2026-03-31').streak, 4); // heute noch offen
  assert.equal(s.stats(s.allGames(), '2026-04-01').streak, 0);
  play('2026-04-01'); play('2026-03-31', { live: false });
  const now = s.stats(s.allGames(), '2026-04-01');
  assert.deepEqual([now.streak, now.best, now.played, now.won], [1, 4, 6, 6]);
  play('2026-04-02', { won: false });
  assert.deepEqual([s.stats(s.allGames(), '2026-04-02').streak, s.stats(s.allGames(), '2026-04-02').rate], [0, 86]);
});

const oldGame = (key, guesses, over) => {
  const [y, m, d] = key.split('-').map(Number);
  const n = Math.floor((new Date(y, m - 1, d) - new Date('2026-01-01')) / 86400000);
  const word = OLD_WORDS[n % OLD_WORDS.length];
  const rows = guesses.map((x) => x ?? word);
  const board = Array.from({ length: 6 }, (_, r) => [...(rows[r] ?? '     ')].map((c) => c.trim()));
  store.set(`wl_state_${n}`, JSON.stringify({ board, curR: rows.length, curC: 0, over, rev: [] }));
  return word;
};

test('Übernahme aus dem alten Spiel: Tage, Zahlen und Serie bleiben', () => {
  store.clear();
  const word = oldGame('2026-07-10', ['LAMPE', null], true);
  oldGame('2026-12-22', ['LAMPE', 'KATZE', null], true);
  oldGame('2026-12-23', ['LAMPE'], false);
  store.set('wl_stats', JSON.stringify({ played: 20, won: 18, streak: 5, best: 9 }));
  assert.ok(s.migrate('2026-12-23'));
  assert.deepEqual(s.loadGame('2026-07-10').guesses, ['LAMPE', word]);
  assert.equal(s.allGames().get('2026-12-23').status, 'playing');
  let now = s.stats(s.allGames(), '2026-12-23');
  assert.deepEqual([now.played, now.won, now.streak, now.best, now.spread], [20, 18, 5, 9, [0, 1, 1, 0, 0, 0]]);
  assert.equal(s.migrate('2026-12-23'), false);
  const today = s.loadGame('2026-12-23');
  s.saveGame('2026-12-23', { ...today, guesses: [...today.guesses, today.word] });
  now = s.stats(s.allGames(), '2026-12-23');
  assert.deepEqual([now.played, now.won, now.streak], [21, 19, 6]);
});

test('Übernahme, wenn heute schon verloren oder gelöst ist', () => {
  for (const [guesses, streak] of [[Array(6).fill('LAMPE'), 0], [[null], 3]]) {
    store.clear();
    oldGame('2026-12-23', guesses, true);
    store.set('wl_stats', JSON.stringify({ played: 3, won: 3, streak, best: 3 }));
    s.migrate('2026-12-23');
    assert.equal(s.stats(s.allGames(), '2026-12-23').streak, streak);
    play('2026-12-24');
    assert.equal(s.stats(s.allGames(), '2026-12-24').streak, streak + 1);
  }
});

test('Tagesstand für den Hub: daily_wordle', () => {
  const daily = (today) => { s.saveDaily(today); return JSON.parse(store.get('daily_wordle')); };
  fresh();
  play('2026-12-22');
  assert.deepEqual(daily('2026-12-23'), { date: '2026-12-23', status: 'open', attempts: '0/6', streak: 1 });
  play('2026-12-23');
  assert.deepEqual(daily('2026-12-23'), { date: '2026-12-23', status: 'solved', attempts: '1/6', streak: 2 });
  play('2026-12-23', { won: false });
  assert.deepEqual(daily('2026-12-23'), { date: '2026-12-23', status: 'failed', attempts: 'X/6', streak: 0 });
});
