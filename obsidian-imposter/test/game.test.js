import test from 'node:test';
import assert from 'node:assert/strict';
import { HOST, MAX_PLAYERS, Table } from '../src/game.js';
import { CATEGORIES, sameWord, wordsOf } from '../src/words.js';

function table(n, options = {}) {
  const seen = {};
  const t = new Table({ name: 'Host', options, send: (id, v) => { seen[id] = structuredClone(v); } });
  for (let i = 1; i < n; i++) t.join(`g${i}`, { name: `Gast ${i}`, device: `geraet-000${i}` });
  t.seen = seen;
  return t;
}
const idOf = (t, i) => t.seats[i].id;
const votes = (t, target, from = t.seats.map((_, i) => i)) => {
  for (const i of from) if (!t.game.out[i] && t.phase === 'vote') t.action(idOf(t, i), { a: 'vote', target: i === target ? null : target });
};
const toVote = (t) => { if (t.phase === 'card') t.talk(); t.vote(); };
const innocent = (t) => t.seats.findIndex((_, i) => !t.game.imposters.includes(i) && !t.game.out[i]);

test('Wörter: genug, eindeutig, vollständige Paare', () => {
  assert.ok(CATEGORIES.length >= 12);
  const all = CATEGORIES.flatMap(wordsOf);
  assert.deepEqual(all.filter((w, i) => all.indexOf(w) !== i), []);
  for (const c of CATEGORIES) {
    assert.ok(c.pairs.length >= 20, c.name);
    assert.ok(c.singles.length >= 14, c.name);
    for (const p of c.pairs) assert.equal(p.length, 2, `${c.name}: ${p}`);
  }
});

test('Raten: Tippfehler ja, anderes Wort nein', () => {
  for (const g of ['kaffee', 'Der Kaffee', ' KAFEE ', 'Kaffee!']) assert.ok(sameWord(g, 'Kaffee'), g);
  assert.ok(sameWord('tuerklinke', 'Türklinke'));
  assert.ok(sameWord('fussball', 'Fußball'));
  assert.ok(!sameWord('Tee', 'See'));
  assert.ok(!sameWord('Topf', 'Kopf'));
  assert.ok(!sameWord('Mütze', 'Hütze'));
  assert.ok(!sameWord('', 'Kaffee'));
});

test('Klassisch: niemand bekommt fremde Geheimnisse', () => {
  for (let k = 0; k < 40; k++) {
    const t = table(7, { imposters: 2 });
    t.start();
    assert.equal(t.game.imposters.length, 2);
    for (const step of [() => {}, () => t.talk(), () => t.vote()]) {
      step();
      t.seats.forEach((s, i) => {
        const v = t.seen[s.id], bad = t.game.imposters.includes(i);
        assert.equal(v.card.imposter, bad);
        assert.equal('word' in v.card, !bad);
        assert.ok(!('imposters' in v) && !('end' in v) && !('result' in v));
        if (bad) assert.ok(!JSON.stringify(v).includes(JSON.stringify(t.game.word)));
      });
    }
    t.close();
  }
});

test('Undercover: der Imposter kann es am Datenstrom nicht erkennen', () => {
  const t = table(5, { mode: 'undercover' });
  t.start();
  const [bad] = t.game.imposters;
  const shape = (v) => JSON.stringify({ ...v, you: 0, card: Object.keys(v.card) });
  assert.equal(new Set(t.seats.map((s) => shape(t.seen[s.id]))).size, 1);
  assert.equal(t.seen[idOf(t, bad)].card.word, t.game.other);
  assert.notEqual(t.game.word, t.game.other);
  t.close();
});

test('Zwei Imposter erst ab 6 Spielern', () => {
  const t = table(5, { imposters: 2 });
  t.start();
  assert.equal(t.game.imposters.length, 1);
  t.close();
});

test('Letzte Chance: richtig geraten stiehlt den Sieg, falsch gibt ihn der Gruppe', () => {
  for (const right of [true, false]) {
    const t = table(4);
    t.start();
    toVote(t);
    const [bad] = t.game.imposters;
    votes(t, bad);
    assert.equal(t.phase, 'reveal');
    assert.ok(!JSON.stringify(t.seen[idOf(t, bad)]).includes(JSON.stringify(t.game.word)));
    t.proceed();
    assert.equal(t.phase, 'guess');
    t.action(idOf(t, innocent(t)), { a: 'guess', text: t.game.word }); // darf nicht raten
    assert.equal(t.phase, 'guess');
    t.action(idOf(t, bad), { a: 'guess', text: right ? t.game.word : 'Quatschwort' });
    assert.equal(t.phase, 'over');
    assert.equal(t.game.end.winner, right ? 'imposter' : 'group');
    assert.deepEqual(t.seats.map((s) => s.wins), t.seats.map((_, i) => Number((i === bad) === right)));
    t.close();
  }
});

test('Falsche Wahl: sofort verloren oder weiterspielen bis Gleichstand', () => {
  const a = table(5);
  a.start(); toVote(a); votes(a, innocent(a)); a.proceed();
  assert.deepEqual(a.game.end, { winner: 'imposter', why: 'wrong' });
  a.close();

  const b = table(5, { wrong: 'continue' });
  b.start(); toVote(b); votes(b, innocent(b));
  assert.equal(b.game.result.next, 'talk');
  b.proceed();
  assert.equal(b.phase, 'talk');
  b.vote(); votes(b, innocent(b)); b.proceed(); // 3 übrig, 1 davon Imposter
  assert.equal(b.phase, 'talk');
  b.vote(); votes(b, innocent(b)); b.proceed(); // 1 gegen 1
  assert.deepEqual(b.game.end, { winner: 'imposter', why: 'parity' });
  b.close();
});

test('Zwei Imposter: nach dem ersten geht es weiter', () => {
  const t = table(8, { imposters: 2 });
  t.start(); toVote(t);
  const [x, y] = t.game.imposters;
  votes(t, x); t.proceed();
  t.action(idOf(t, x), { a: 'guess', text: 'daneben' });
  assert.equal(t.phase, 'reveal');
  t.proceed();
  assert.equal(t.phase, 'talk');
  t.vote(); votes(t, y); t.proceed(); t.skipGuess();
  assert.equal(t.game.end.winner, 'group');
  t.close();
});

test('Stimmen: kein Selbstwählen, kein Ändern, Gleichstand und Enthaltung verschonen', () => {
  const t = table(4);
  t.start(); toVote(t);
  t.action(HOST, { a: 'vote', target: 0 });
  t.action(HOST, { a: 'vote', target: 9 });
  assert.equal(t.game.votes[0], undefined);
  t.action(HOST, { a: 'vote', target: 1 });
  t.action(HOST, { a: 'vote', target: 2 });
  assert.equal(t.game.votes[0], 1);
  const v = t.view(2);
  assert.deepEqual(v.voted, [true, false, false, false]);
  assert.ok(!('votes' in v));
  t.action('g1', { a: 'vote', target: 0 });
  t.action('g2', { a: 'vote', target: null });
  t.action('g3', { a: 'vote', target: null });
  assert.equal(t.game.result.accused, null);
  assert.equal(t.game.result.next, 'talk');
  t.close();
});

test('Weggehen: Imposter weg beendet die Runde, letzter Wähler blockiert nicht', () => {
  const t = table(6);
  t.start();
  // Der Host geht nie über leave(), daher eine Runde mit einem Gast als Imposter suchen.
  while (t.game.imposters[0] === 0) { t.toLobby(); t.start(); }
  t.leave(idOf(t, t.game.imposters[0]));
  assert.deepEqual(t.game.end, { winner: 'group', why: 'left' });
  t.start();
  assert.equal(t.seats.length, 5);
  while (t.game.imposters[0] === 4) { t.toLobby(); t.start(); }
  toVote(t);
  for (let i = 0; i < 4; i++) t.action(idOf(t, i), { a: 'vote', target: null });
  assert.equal(t.phase, 'vote');
  t.leave(idOf(t, 4));
  assert.equal(t.phase, 'reveal');
  t.close();
});

test('Neuer Tab auf demselben Handy bekommt den Platz zurück, aber nur wenn der alte weg ist', () => {
  const t = table(4);
  t.start();
  const card = t.view(1).card;
  t.setOnline('g1', false);
  assert.equal(t.join('neu', { name: 'Gast 1', device: 'geraet-0001' }), 'g1');
  assert.deepEqual(t.seen.neu.card, card);
  t.join('dieb', { name: 'x', device: 'geraet-0002' }); // g2 ist noch online
  assert.equal(t.seen.dieb.phase, 'wait');
  assert.ok(!('card' in t.seen.dieb));
  t.close();
});

test('Voll bei zwölf, Nachzügler spielen in der nächsten Runde mit', () => {
  const t = table(MAX_PLAYERS);
  assert.equal(t.accept('noch einer', {}), 'full');
  t.leave('g11');
  t.start();
  t.join('spaet', { name: 'Spät' });
  assert.equal(t.seats.length, 11);
  t.toLobby();
  assert.equal(t.seats.length, 12);
  t.close();
});

test('Uhr: anhalten, weiterlaufen, beenden', () => {
  const t = table(3, { minutes: 1 });
  t.start(); t.talk();
  assert.ok(t.view(0).timer.on);
  t.toggleTimer();
  assert.equal(t.view(0).timer.on, false);
  t.stopTimer();
  assert.ok(!('timer' in t.view(0)));
  t.close();
});

test('Hunderte Runden ohne Wiederholung und ohne Hänger', () => {
  for (const mode of ['classic', 'undercover']) {
    const t = table(6, { mode, wrong: 'continue', chance: false });
    const words = [];
    for (let k = 0; k < 150; k++) {
      t.start();
      words.push(t.game.word);
      toVote(t);
      for (let guard = 0; t.phase !== 'over'; guard++) {
        assert.ok(guard < 20);
        votes(t, t.seats.findIndex((_, i) => !t.game.out[i]));
        t.proceed();
        if (t.phase === 'talk') t.vote();
      }
    }
    assert.equal(new Set(words).size, words.length);
    t.close();
  }
});
