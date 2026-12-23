import test from 'node:test';
import assert from 'node:assert/strict';
import { act, canPlay, createDeck, createGame, eventsFor, playable, punish, view } from '../src/gameEngine.js';
import { chooseMove } from '../src/ai.js';
import { cleanName, HOST, Table } from '../src/host.js';

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
let nextId = 1000;
const card = (text) => {
  const [c, v] = text.split(' ');
  return { id: nextId++, c: c === '-' ? null : c, v };
};
/** Tisch mit festgelegten Händen, oben liegt „b 5“ */
function table(hands, options = {}) {
  const s = createGame({ count: hands.length, stack: false, until: false, ...options });
  s.hands = hands.map((h) => h.map(card));
  s.pile = [card('b 5')];
  s.color = 'b';
  return s;
}
const play = (s, seat, i = 0, color) => act(s, seat, { a: 'play', id: s.hands[seat][i].id, color });
const total = (s) => s.deck.length + s.pile.length + s.hands.flat().length;

test('Deck: 108 Karten in der richtigen Verteilung', () => {
  const deck = createDeck();
  assert.equal(deck.length, 108);
  const count = (f) => deck.filter(f).length;
  assert.equal(count((c) => c.c === 'g'), 25);
  assert.equal(count((c) => c.v === '0'), 4);
  assert.equal(count((c) => c.v === '7'), 8);
  assert.equal(count((c) => c.v === 'skip'), 8);
  assert.equal(count((c) => c.v === '+4'), 4);
});

test('Austeilen: 7 Karten, offene Zahl, 2 bis 6 Spieler', () => {
  for (let n = 2; n <= 6; n++) {
    const s = createGame({ count: n, stack: true, until: true, rng: seeded(n) });
    assert.ok(s.hands.every((h) => h.length === 7));
    assert.match(s.pile[0].v, /^\d$/);
    assert.equal(total(s), 108);
  }
});

test('Gültigkeit: Farbe, Zeichen oder Joker', () => {
  const s = table([['b 1', 'r 5', 'r 6', '- wild', '- +4'], ['b 1']]);
  assert.deepEqual(s.hands[0].map((c) => canPlay(s, c)), [true, true, false, true, true]);
  assert.equal(play(s, 0, 2), null);
  assert.equal(play(s, 1, 0), null, 'nicht an der Reihe');
  assert.equal(play(s, 0, 3), null, 'Joker ohne Farbe');
  assert.equal(play(s, 0, 3, 'lila'), null);
  assert.ok(play(s, 0, 3, 'r'));
  assert.equal(s.color, 'r');
  assert.equal(s.turn, 1);
});

test('Aussetzen und Richtungswechsel', () => {
  let s = table([['b skip', 'b 1', 'b 2'], ['b 1'], ['b 1', 'b 2']]);
  play(s, 0);
  assert.equal(s.turn, 2);
  s = table([['b rev', 'b 1', 'b 2'], ['b 1'], ['b 1', 'b 2']]);
  play(s, 0);
  assert.equal(s.dir, -1);
  assert.equal(s.turn, 2);
  s = table([['b rev', 'b 1', 'b 2'], ['b 1', 'b 2']]);
  play(s, 0);
  assert.equal(s.turn, 0, 'zu zweit wie Aussetzen');
});

test('+2 und +4 ohne Stapeln: ziehen und aussetzen', () => {
  const s = table([['b +2', 'b 1', 'b 2'], ['r +2', 'g 1'], ['b 1', 'b 2']]);
  play(s, 0);
  assert.equal(s.hands[1].length, 4);
  assert.equal(s.turn, 2);
  s.hands[2].unshift(card('- +4'));
  play(s, 2, 0, 'g');
  assert.equal(s.hands[0].length, 6);
  assert.equal(s.color, 'g');
  assert.equal(s.turn, 1);
});

test('Stapeln: +2 auf +2, aber nicht +4 auf +2', () => {
  const s = table([['b +2', 'b 1', 'b 2'], ['r +2', '- +4', 'g 1'], ['b 1', 'b 2']], { stack: true });
  play(s, 0);
  assert.equal(s.turn, 1);
  assert.equal(s.pending, 2);
  assert.deepEqual(playable(s, 1), [s.hands[1][0].id]);
  play(s, 1);
  assert.equal(s.hands[2].length, 6, 'vier Karten, weil er nicht kontern kann');
  assert.equal(s.pending, 0);
  assert.equal(s.turn, 0);
});

test('Stapeln: Strafe lässt sich auch freiwillig nehmen', () => {
  const s = table([['b +2', 'b 1', 'b 2'], ['r +2', 'g 1']], { stack: true });
  play(s, 0);
  act(s, 1, { a: 'draw' });
  assert.equal(s.hands[1].length, 4);
  assert.equal(s.turn, 0);
});

test('Ziehen: eine Karte, danach nur diese spielbar oder behalten', () => {
  const s = table([['b 1', 'r 1'], ['b 1', 'b 2']]);
  s.deck.push(card('b 9'));
  act(s, 0, { a: 'draw' });
  assert.equal(s.turn, 0);
  assert.deepEqual(playable(s, 0), [s.drawn]);
  assert.equal(act(s, 0, { a: 'draw' }), null);
  act(s, 0, { a: 'pass' });
  assert.equal(s.turn, 1);
  s.deck.push(card('g 9'));
  act(s, 1, { a: 'draw' });
  assert.equal(s.turn, 0, 'nicht spielbar: Zug ist vorbei');
});

test('Ziehen bis spielbar, Ablage wird neu gemischt', () => {
  const s = table([['r 1', 'r 2'], ['b 1', 'b 2']], { until: true });
  s.deck = [card('b 9'), card('g 8'), card('g 7')];
  const events = act(s, 0, { a: 'draw' });
  assert.equal(events.at(-1).n, 3);
  assert.equal(s.hands[0].at(-1).id, s.drawn);
  const t = table([['r 1', 'r 2'], ['b 1', 'b 2']], { until: true });
  t.deck = [];
  t.pile = [card('g 1'), card('g 2'), card('b 5')];
  act(t, 0, { a: 'draw' });
  assert.equal(t.hands[0].length, 4);
  assert.equal(t.turn, 1, 'nichts mehr zu ziehen: weiter');
});

test('UNO: rufen, erwischen, vergessen', () => {
  let s = table([['b 1', 'b 2'], ['b 3', 'b 4', 'b 6']]);
  play(s, 0);
  assert.equal(act(s, 1, { a: 'catch' }), null, 'Schonfrist');
  s.uno.open = true;
  act(s, 1, { a: 'catch' });
  assert.equal(s.hands[0].length, 3);
  s = table([['b 1', 'b 2'], ['b 3', 'b 4', 'b 6']]);
  play(s, 0);
  assert.ok(act(s, 0, { a: 'uno' }));
  s.uno = null;
  assert.equal(act(s, 1, { a: 'catch' }), null);
  play(s, 1);
  play(s, 0);
  assert.equal(s.winner, 0);
  s = table([['b skip', 'b 2'], ['b 3', 'b 4']]);
  play(s, 0);
  play(s, 0);
  assert.equal(s.winner, null, 'letzte Karte ohne UNO: Strafe statt Sieg');
  assert.equal(s.hands[0].length, 2);
  s = table([['b 1', 'b 2'], ['b 3', 'b 4']]);
  play(s, 0);
  punish(s, null);
  assert.equal(s.hands[0].length, 3);
});

test('Sicht und Ereignisse verraten keine fremden Karten', () => {
  const s = createGame({ count: 4, stack: true, until: false, rng: seeded(5) });
  const text = JSON.stringify(view(s, 2));
  const own = new Set([...s.hands[2], ...s.pile].map((c) => c.id));
  for (const [, id] of text.matchAll(/"id":(\d+)/g)) assert.ok(own.has(Number(id)));
  assert.equal(Object.values(view(s, 2)).includes(s.deck), false);
  const events = act(s, s.turn, { a: 'draw' });
  assert.equal(eventsFor(events, 3).find((e) => e.t === 'draw').cards, undefined);
  assert.equal(eventsFor(events, 0).find((e) => e.t === 'draw').cards.length, 1);
});

test('3000 Bot-Partien enden, keine Karte geht verloren', () => {
  const rng = seeded(42);
  for (let i = 0; i < 3000; i++) {
    const s = createGame({ count: 2 + (i % 5), stack: i % 2 === 0, until: i % 3 === 0, starter: i, rng });
    let moves = 0;
    while (s.winner === null) {
      const seat = s.turn;
      assert.ok(act(s, seat, chooseMove(view(s, seat), rng), rng), 'Bot macht einen gültigen Zug');
      if (s.uno && rng() < 0.9) act(s, s.uno.seat, { a: 'uno' }, rng);
      assert.equal(total(s), 108);
      assert.ok(++moves < 5000);
    }
    assert.equal(new Set([...s.deck, ...s.pile, ...s.hands.flat()].map((c) => c.id)).size, 108);
  }
});

function makeTable(speed = 0.001) {
  const box = {};
  const t = new Table({ name: 'Markus', speed, send: (id, m) => (box[id] = m) });
  return { t, box };
}
const until = async (f) => {
  for (let i = 0; i < 4000 && !f(); i++) await new Promise((r) => setTimeout(r, 2));
  assert.ok(f());
};

test('Lobby: Bots, volle Tische, Menschen verdrängen Bots, gleiche Namen', () => {
  const { t, box } = makeTable();
  for (let i = 0; i < 9; i++) t.addBot();
  assert.equal(t.seats.length, 6);
  assert.equal(new Set(t.seats.map((s) => s.name)).size, 6);
  assert.equal(t.accept('a'), null);
  t.join('a', { name: 'markus' });
  assert.equal(t.seats.length, 6);
  assert.equal(box.a.seats[box.a.you].name, 'markus 2');
  for (const id of 'bcde') t.join(id, { name: id });
  assert.equal(t.accept('f'), 'full');
  assert.equal(cleanName('  <b>\u202e  x '), '<b> x');
  assert.equal(JSON.stringify(box.b).includes('"id"'), false, 'keine Gast-Schlüssel nach außen');
  t.close();
});

test('Runde läuft ohne Gast weiter, Nachzügler kommen in die nächste', async () => {
  const { t, box } = makeTable();
  t.join('a', { name: 'Anna' });
  t.join('b', { name: 'Ben' });
  t.addBot();
  t.start();
  assert.equal(box.a.view.hand.length, 7);
  t.join('c', { name: 'Cleo' });
  assert.equal(box.c.t, 'wait');
  assert.equal(box.c.view, undefined);
  t.setOnline('a', false);
  t.leave('b');
  // Der Host tut nichts: Nach der Frist zieht die KI für ihn.
  await until(() => t.data.phase === 'over');
  assert.equal(t.seats.reduce((n, s) => n + s.wins, 0), 1);
  t.start();
  assert.ok(t.seats.some((s) => s.id === 'c'));
  assert.ok(!t.seats.some((s) => s.id === 'a'), 'wer weg ist, spielt nicht mit');
  assert.equal(box.c.t, 'game');
  t.close();
});

test('Fremde Aktionen werden abgewiesen, Stand lässt sich fortsetzen', () => {
  let saved;
  const box = {};
  const t = new Table({ name: 'M', send: (id, m) => (box[id] = m), save: (x) => (saved = x) });
  t.join('a', { name: 'Anna' });
  t.start();
  const { game } = t.data;
  const other = game.turn === 0 ? 'a' : HOST;
  const before = JSON.stringify(game);
  for (const x of [null, {}, { a: 'draw' }, { a: 'play', id: 'x' }, { a: 'pass' }]) t.action(other, x);
  t.action('fremd', { a: 'draw' });
  assert.equal(JSON.stringify(game), before);
  t.close();
  const u = new Table({ send: (id, m) => (box[id] = m), restore: JSON.parse(saved) });
  assert.equal(u.seats[1].online, false);
  u.join('a', { name: 'egal' });
  assert.equal(u.seats[1].online, true);
  assert.deepEqual(box.a.view.hand, game.hands[1]);
  u.close();
});
