import test from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../src/host.js';

/** Host ohne Netz: Gäste antworten direkt, Zeiten laufen fast sofort ab. */
function table({ guests, bots = 0 }) {
  const boxes = {};
  const inbox = (id) => (msg) => { (boxes[id] ??= []).push(msg); };
  const host = new Host({
    name: 'Markus', pace: 0.0005,
    local: inbox('host'), send: (id, msg) => inbox(id)(JSON.parse(JSON.stringify(msg))),
    store: (d) => { boxes.saved = JSON.stringify(d); },
  });
  for (let i = 1; i <= guests; i++) host.join(`g${i}`, { name: 'Gast' });
  for (let i = 0; i < bots; i++) host.addBot();
  return { host, boxes };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const last = (box) => box.at(-1);

test('Lobby: Plätze, Namen, Grenzen, Menschen verdrängen Bots', () => {
  const { host, boxes } = table({ guests: 2, bots: 5 });
  assert.equal(host.seats.length, 6);
  assert.deepEqual(host.seats.slice(0, 3).map((s) => s.name), ['Markus', 'Gast', 'Gast 2']);
  host.join('g3', { name: '  <b>Mara</b>   und noch viel mehr ' });
  assert.equal(host.seats.length, 6);
  assert.equal(host.seats.filter((s) => s.type === 'bot').length, 2);
  host.join('g4', {}); host.join('g5', {});
  assert.equal(host.accept('g6'), 'full');
  host.leave('g5');
  assert.equal(host.seats.length, 5);
  assert.equal(last(boxes.g1).me, 1);
  host.close();
});

test('Partie mit Gästen: keine fremde Hand geht über die Leitung, Abgang wird ersetzt', async () => {
  const { host, boxes } = table({ guests: 3, bots: 1 });
  host.setOption('rounds', 6);
  host.start();
  assert.equal(host.accept('neu'), 'running');
  const check = () => {
    host.seats.forEach((s, i) => {
      if (s.type !== 'human' || !s.online) return;
      const { view } = last(boxes[s.id]);
      assert.deepEqual([...view.hand].sort(), [...host.game.hands[i]].sort());
      const text = JSON.stringify(last(boxes[s.id]));
      host.game.hands.forEach((h, k) => { if (k !== i) for (const c of h) assert.ok(!text.includes(`"${c}"`), `${s.id} sieht ${c}`); });
    });
  };
  let left = false;
  for (let i = 0; i < 6000 && host.game.phase !== 'over'; i++) {
    check();
    const { game } = host;
    if (game.round === 3 && !left) { left = true; host.leave('g2'); assert.equal(host.seats[2].auto, true); }
    if (game.round === 5 && !host.seats[2].online) { host.join('g2', {}); assert.equal(host.seats[2].auto, false); }
    if (game.phase === 'round') host.seats.forEach((s, k) => s.type === 'human' && host.act(k, { a: 'ready' }));
    else if (game.turn !== null && host.seats[game.turn].type === 'human' && !host.seats[game.turn].auto) {
      const seat = game.turn, { view } = last(boxes[host.seats[seat].id]);
      if (game.phase === 'trump') host.act(seat, { a: 'trump', c: 'g' });
      else if (game.phase === 'bid') host.act(seat, { a: 'bid', n: view.forbidden === 0 ? 1 : 0 });
      else host.act(seat, { a: 'play', c: view.legal[0] });
    }
    await wait(1);
  }
  assert.equal(host.game.phase, 'over');
  assert.equal(host.game.history.length, 6);
  host.toLobby();
  assert.equal(last(boxes.g1).t, 'lobby');
  host.close();
});

test('Ungültige Züge ändern nichts und melden sich nur beim Absender', () => {
  const { host, boxes } = table({ guests: 2 });
  host.start();
  const before = JSON.stringify(host.game);
  const wrong = [0, 1, 2].find((i) => i !== host.game.turn && i > 0) ?? 1;
  host.message(`g${wrong}`, { a: 'play', c: 'z1' });
  host.message(`g${wrong}`, { a: 'bid', n: '1' });
  host.message(`g${wrong}`, 'quatsch');
  host.message('fremd', { a: 'bid', n: 0 });
  assert.equal(JSON.stringify(host.game), before);
  assert.equal(last(boxes[`g${wrong}`]).t, 'no');
  host.close();
});

test('Gesicherte Partie läuft nach einem Neuladen des Hosts weiter', () => {
  const { host, boxes } = table({ guests: 1, bots: 2 });
  host.start();
  host.close();
  const saved = JSON.parse(boxes.saved);
  const again = new Host({ local: () => {}, saved });
  assert.deepEqual(again.game.hands, host.game.hands);
  assert.equal(again.seats[1].online, false);
  assert.equal(again.accept('g1'), null);
  again.join('g1', {});
  assert.equal(again.seats[1].online, true);
  again.close();
});
