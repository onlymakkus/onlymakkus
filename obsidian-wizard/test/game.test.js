import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, createDeck, fullRounds, kind, isColor, leadColor, legalCards, roundPoints, shuffle, winningIndex } from '../src/gameEngine.js';
import { chooseBid, chooseCard, chooseTrump } from '../src/ai.js';

const trick = (...cards) => cards.map((card, seat) => ({ seat, card }));
const winner = (trump, ...cards) => cards[winningIndex(trick(...cards), trump)];

/** Spiel mit festgelegtem Kartenstapel (oberste Karte zuerst). */
function stacked(options, top) {
  const game = new Game({ dealer: 0, random: () => 0, ...options });
  const n = game.n;
  const rest = top.slice();
  for (let i = 0; i < game.round * n; i++) game.hands[(1 + i) % n] = [];
  for (let i = 0; i < game.round * n; i++) game.hands[(1 + i) % n].push(rest.shift());
  return game;
}

test('Deck: 60 verschiedene Karten, Mischen verliert keine', () => {
  const deck = createDeck();
  assert.equal(new Set(deck).size, 60);
  assert.equal(deck.filter(isColor).length, 52);
  assert.deepEqual([...shuffle(deck)].sort(), [...deck].sort());
});

test('Rundenzahl nach Spielerzahl und schnelles Spiel', () => {
  assert.deepEqual([3, 4, 5, 6].map(fullRounds), [20, 15, 12, 10]);
  assert.equal(new Game({ players: 4, rounds: 6 }).rounds, 6);
  assert.equal(new Game({ players: 6, rounds: 99 }).rounds, 10);
  assert.throws(() => new Game({ players: 2 }));
  assert.throws(() => new Game({ players: 7 }));
});

test('Stich: Zauberer, Trumpf, Farbe, Narren', () => {
  assert.equal(winner('r', 'b13', 'z2', 'r13', 'z1'), 'z2');
  assert.equal(winner('r', 'b13', 'r2', 'r5', 'b1'), 'r5');
  assert.equal(winner('r', 'b4', 'g13', 'b9', 'n1'), 'b9');
  assert.equal(winner(null, 'n3', 'n1', 'n2'), 'n3');
  assert.equal(winner(null, 'n3', 'g2', 'b13'), 'g2');
  assert.equal(winner('y', 'n3', 'n1', 'y1'), 'y1');
});

test('Farbzwang: bedienen, Zauberer und Narren immer erlaubt', () => {
  const hand = ['b3', 'r9', 'z1', 'n1'];
  assert.deepEqual(legalCards(hand, []), hand);
  assert.deepEqual(legalCards(hand, trick('b7')), ['b3', 'z1', 'n1']);
  assert.deepEqual(legalCards(hand, trick('n2', 'r2')), ['r9', 'z1', 'n1']);
  assert.deepEqual(legalCards(hand, trick('y7')), hand);
});

test('Farbzwang nach einem Zauberer ist umschaltbar', () => {
  assert.equal(leadColor(trick('z1', 'b7')), 'b');
  assert.equal(leadColor(trick('z1', 'b7'), true), null);
  assert.equal(leadColor(trick('b7', 'z1'), true), 'b');
});

test('Punkte', () => {
  assert.equal(roundPoints(0, 0), 20);
  assert.equal(roundPoints(3, 3), 50);
  assert.equal(roundPoints(2, 5), -30);
  assert.equal(roundPoints(4, 1), -30);
});

test('Ansagen: Reihenfolge ab links vom Geber, Summe darf nicht aufgehen', () => {
  const g = stacked({ players: 3 }, ['b1', 'b2', 'b3']);
  g.phase = 'bid'; g.turn = 1;
  assert.throws(() => g.bid(0, 0), /nicht dran/);
  assert.throws(() => g.bid(1, 2));
  g.bid(1, 0);
  g.bid(2, 0);
  assert.equal(g.forbiddenBid(), 1);
  assert.throws(() => g.bid(0, 1), /aufgehen/);
  g.bid(0, 0);
  assert.equal(g.phase, 'play');
  assert.equal(g.turn, 1);
  const free = stacked({ players: 3, noEven: false }, ['b1', 'b2', 'b3']);
  free.phase = 'bid'; free.turn = 1;
  free.bid(1, 0); free.bid(2, 0); free.bid(0, 1);
  assert.equal(free.phase, 'play');
});

test('Trumpf: Zauberer lässt den Geber wählen, Narr heißt kein Trumpf', () => {
  let wizard, jester, color;
  for (let i = 0; i < 2000 && !(wizard && jester && color); i++) {
    const g = new Game({ players: 4 });
    if (g.trumpCard[0] === 'z') wizard = g;
    else if (g.trumpCard[0] === 'n') jester = g;
    else color = g;
  }
  assert.equal(color.trump, kind(color.trumpCard));
  assert.equal(jester.trump, null);
  assert.equal(jester.phase, 'bid');
  assert.equal(wizard.phase, 'trump');
  assert.equal(wizard.turn, wizard.dealer);
  assert.throws(() => wizard.chooseTrump(wizard.left(wizard.dealer), 'r'));
  assert.throws(() => wizard.chooseTrump(wizard.dealer, 'x'));
  wizard.chooseTrump(wizard.dealer, 'r');
  assert.equal(wizard.trump, 'r');
  assert.equal(wizard.turn, wizard.left(wizard.dealer));
});

test('Eine Sicht verrät keine fremden Karten', () => {
  const g = new Game({ players: 4 });
  while (g.round < 5) step(g);
  const text = JSON.stringify(g.view(2));
  for (const s of [0, 1, 3]) for (const c of g.hands[s]) assert.ok(!text.includes(`"${c}"`));
});

function step(g) {
  const s = g.turn;
  if (g.phase === 'trump') g.chooseTrump(s, chooseTrump(g.view(s), g.played));
  else if (g.phase === 'bid') g.bid(s, chooseBid(g.view(s), g.played));
  else if (g.phase === 'play') g.play(s, chooseCard(g.view(s), g.played));
  else if (g.phase === 'trick') g.collect();
  else g.nextRound();
}

for (const players of [3, 4, 5, 6]) {
  test(`${players} Bots spielen volle Partien, jede Runde geht auf`, () => {
    let hits = 0, all = 0;
    for (let k = 0; k < 12; k++) {
      const g = new Game({ players, noEven: k % 2 === 0, freeAfterWizard: k % 3 === 0 });
      let last = 0;
      while (g.phase !== 'over') {
        if (g.round !== last) {
          last = g.round;
          assert.ok(g.hands.every((h) => h.length === last));
          if (g.round * players === 60) assert.deepEqual([g.trumpCard, g.trump], [null, null]);
        }
        step(g);
      }
      assert.equal(g.history.length, 60 / players);
      g.history.forEach((row, i) => {
        assert.equal(row.reduce((a, c) => a + c.won, 0), i + 1);
        if (g.noEven) assert.notEqual(row.reduce((a, c) => a + c.bid, 0), i + 1);
        for (const c of row) { all++; hits += c.bid === c.won; }
      });
      assert.deepEqual(g.totals, g.history.at(-1).map((c) => c.total));
    }
    assert.ok(hits / all > 0.33, `Trefferquote ${hits / all}`);
  });
}
