import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { answerFor, fullLines, HOST, linesOf, Table, WHEELS } from '../src/game.js';
import { bestMatch, deckOf, lookup, parseCode } from '../src/cards.js';

const SONG = { title: 'Some Nights', artist: 'fun.', year: 2012, source: 'card' };
function setup(options = {}) {
  let t = 1000;
  const views = {};
  const table = new Table({ options, send: (id, v) => { views[id] = structuredClone(v); }, now: () => t, random: () => 0 });
  table.wait = (ms) => { t += ms; };
  table.views = views;
  return table;
}

test('QR-Codes: Hitster-Karten, Spotify-Links und Fremdes', () => {
  assert.deepEqual(parseCode('http://www.hitstergame.com/de/00268'), { kind: 'card', lang: 'de', sku: '', nr: 268 });
  assert.deepEqual(parseCode('https://www.hitstergame.com/de/aaaa0019/00001'), { kind: 'card', lang: 'de', sku: 'aaaa0019', nr: 1 });
  const id = '4uLU6hMCjMI75M1A2tKUQC';
  for (const s of [`https://open.spotify.com/track/${id}`, `https://open.spotify.com/intl-de/track/${id}?si=abc`, `spotify:track:${id}`]) assert.deepEqual(parseCode(s), { kind: 'track', id });
  for (const s of ['', 'hallo', 'https://example.com/track/1', `https://open.spotify.com/album/${id}`, 'https://hitstergame.com/de-de/', `https://boese.de/?u=https://open.spotify.com/track/${id}`]) assert.equal(parseCode(s), null);
});

test('Ausgaben werden zugeordnet, unbekannte erkannt', async () => {
  assert.equal(deckOf({ lang: 'de', sku: '' }), 'de');
  assert.equal(deckOf({ lang: 'de', sku: 'aaaa0019' }), 'de-aaaa0019');
  assert.equal(deckOf({ lang: 'xx', sku: 'zzzz9999' }), '');
  const load = async (key) => JSON.parse(readFileSync(new URL(`../public/decks/${key}.json`, import.meta.url)));
  const song = await lookup(parseCode('https://www.hitstergame.com/de/aaaa0019/00002'), load);
  assert.equal(song.title, 'Some Nights');
  assert.equal(song.year, 2012);
  assert.equal(song.isrc, 'USAT21104050');
  assert.equal((await lookup(parseCode('https://www.hitstergame.com/de/aaaa0019/09999'), load)).unknown, true);
});

test('Alle Kartenlisten sind vollständig', () => {
  const dir = new URL('../public/decks/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 19);
  for (const f of files) {
    for (const [nr, [title, artist, year]] of Object.entries(JSON.parse(readFileSync(new URL(f, dir))))) {
      assert.ok(title && artist && year > 1890 && year < 2030, `${f} ${nr}`);
    }
  }
});

test('Spotify-Suche: richtiger Künstler, keine Live- oder Karaoke-Fassung', () => {
  const t = (id, name, ...artists) => ({ id, name, artists: artists.map((n) => ({ name: n })) });
  const hits = [t('k', 'Some Nights (Karaoke)', 'Sing King'), t('l', 'Some Nights - Live', 'fun.'), t('r', 'Some Nights', 'fun.')];
  assert.equal(bestMatch(SONG, hits).id, 'r');
  assert.equal(bestMatch({ title: '99 Luftballons', artist: 'Nena' }, [t('x', '99 Luftballons - 2003 Remaster', 'NENA')]).id, 'x');
  assert.equal(bestMatch(SONG, [t('z', 'Other Song', 'fun.'), t('y', 'Some Nights', 'Jemand')]), null);
});

test('Antworten: Jahrzehnt, vor/nach, Toleranz', () => {
  assert.equal(answerFor('decade', { year: 1989 }, 2000), '1980er');
  assert.equal(answerFor('pivot', { year: 1999 }, 2000), 'Vor 2000');
  assert.equal(answerFor('pivot', { year: 2000 }, 2000), '2000 oder später');
  assert.equal(answerFor('pivot', { year: 2005 }, 2010), 'Vor 2010');
  assert.equal(answerFor('pm3', { year: 1985 }, 2000), '1982 bis 1988');
  assert.equal(answerFor('year', {}, 2000), null);
});

test('Lösung und Kategorie-Reihenfolge: niemand sieht den Song vor dem Auflösen', () => {
  const g = setup();
  g.join('a', { name: 'Lena' });
  g.scan({ ...SONG });
  g.start();
  for (const id of [HOST, 'a']) assert.ok(!JSON.stringify(g.views[id]).match(/Some Nights|fun\.|2012/), id);
  g.reveal();
  for (const id of [HOST, 'a']) assert.equal(g.views[id].solution.year, 2012);
  g.close();
});

test('Timer: Pause, +15 s, Ablauf, unbegrenzt', () => {
  const g = setup({ mode: 'classic', seconds: 30 });
  g.scan({ ...SONG }); g.start();
  g.wait(10000); assert.equal(g.timeLeft(), 20000);
  g.pause(); g.wait(60000); assert.equal(g.timeLeft(), 20000);
  g.addTime(); assert.equal(g.timeLeft(), 35000); assert.equal(g.timer.total, 35000);
  g.resume(); g.wait(40000); assert.equal(g.timeLeft(), 0);
  g.setOption('seconds', 0); g.scan({ ...SONG }); g.start();
  g.wait(1e7); assert.equal(g.running, true); assert.equal(g.views[HOST].timer.total, 0);
  g.close();
});

test('Tafeln: ein Kreuz pro Runde, nur in der gefragten Kategorie, Joker überall', () => {
  const g = setup();
  g.join('a', { name: 'Lena' });
  const board = () => g.player('a').board;
  assert.equal(board().length, 25);
  assert.ok(!board().some((c) => c.k === 'year'));
  g.scan({ ...SONG }); g.start(); // random 0 → Jahrzehnt
  assert.equal(g.category, 'decade');
  const right = board().findIndex((c) => c.k === 'decade'), wrong = board().findIndex((c) => c.k === 'artist'), other = board().findLastIndex((c) => c.k === 'decade');
  g.mark('a', right); assert.equal(board()[right].mark, 0, 'vor dem Auflösen');
  g.reveal();
  g.mark('a', wrong); assert.equal(board()[wrong].mark, 0);
  g.mark('a', right); g.mark('a', other);
  assert.equal(board().filter((c) => c.mark).length, 1);
  assert.equal(board()[other].mark, 1);
  g.scan({ ...SONG }); g.mark('a', right); assert.equal(board()[right].mark, 1, 'Nachtrag bis zum nächsten Dreh');
  g.random = () => 0.45; g.start(); assert.equal(g.category, 'year'); g.reveal();
  g.mark('a', wrong); assert.equal(board()[wrong].mark, 2);
  g.mark('a', right); assert.equal(board()[right].mark, 1, 'alte Kreuze bleiben');
  g.close();
});

test('Bingo nur mit voller Reihe, einmal pro Person', () => {
  assert.equal(linesOf(5).length, 12); assert.equal(linesOf(4).length, 10);
  const g = setup({ size: 4 });
  g.join('a', { name: 'Lena' });
  g.callBingo('a'); assert.equal(g.bingo.n, 0);
  for (const i of [0, 5, 10, 15]) g.player('a').board[i].mark = 1;
  assert.equal(fullLines(g.player('a').board, 4).length, 1);
  g.callBingo('a'); g.callBingo('a');
  assert.deepEqual(g.views[HOST].bingo, { n: 1, names: ['Lena'], me: false });
  g.newGame(); assert.equal(g.views.a.bingo.names.length, 0); assert.ok(g.player('a').board.every((c) => !c.mark));
  g.close();
});

test('Buzzer: der Erste sperrt, nach Freigabe sind die anderen dran', () => {
  const g = setup({ mode: 'classic' });
  g.join('a', { name: 'Lena' }); g.join('b', { name: 'Tom' });
  assert.equal(g.buzzIn('a', 0), false, 'ohne Runde');
  g.scan({ ...SONG }); g.start();
  assert.equal(g.buzzIn('b', 0), false, 'alte Runde');
  assert.equal(g.buzzIn('a', 1), true); assert.equal(g.buzzIn('b', 1), false);
  assert.equal(g.running, false);
  assert.equal(g.views.b.buzz.holder, 0); assert.equal(g.views.b.buzz.open, false);
  g.release(); assert.equal(g.running, true);
  assert.equal(g.buzzIn('a', 1), false); assert.equal(g.buzzIn('b', 1), true);
  g.judge(true); assert.equal(g.player('b').tokens, 2, 'erst nach dem Auflösen');
  g.reveal(); g.judge(true); g.judge(true);
  assert.equal(g.player('b').tokens, 3);
  g.close();
});

test('Wiederkommen: gleicher Platz mit neuer Kennung, Stand übersteht das Neuladen', () => {
  const g = setup();
  let data;
  g.saveFn = (d) => { data = structuredClone(d); };
  g.join('a', { name: 'Lena', device: 'h1' });
  assert.equal(g.join('z', { name: 'Lena', device: 'h1' }), 'a');
  assert.equal(g.players.length, 1);
  g.scan({ ...SONG }); g.start(); g.wait(5000); g.save();
  const h = new Table({ send() {}, restore: data, now: g.now });
  assert.equal(h.round, 1); assert.equal(h.timeLeft(), 25000); assert.equal(h.player('z').online, false);
  g.close(); h.close();
});

test('Räder: fünf Kategorien, Seitenwechsel gibt neue Tafeln', () => {
  for (const w of Object.values(WHEELS)) assert.equal(new Set(w).size, 5);
  const g = setup();
  g.setHostBoard(true);
  g.setOption('wheel', 'b');
  assert.ok(g.hostBoard.every((c) => WHEELS.b.includes(c.k)));
  g.setOption('wheel', 'quatsch'); assert.equal(g.options.wheel, 'mix');
  g.close();
});
