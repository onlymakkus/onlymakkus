import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOTS, TRIES, COLORS, EPOCH, dateKey, puzzleNumber, dailyCode, makeCode, mulberry32, score, statusOf, currentStreak, recordResult, shareText, hubRecord } from '../src/game.js';

test('Tages-Code ist deterministisch und gültig', () => {
  assert.deepEqual(dailyCode('2027-01-01'), dailyCode('2027-01-01'));
  const codes = new Set();
  let doubles = 0;
  for (let i = 0; i < 365; i++) {
    const code = dailyCode(dateKey(new Date(2027, 0, 1 + i)));
    assert.equal(code.length, SLOTS);
    assert.ok(code.every((c) => c >= 0 && c < COLORS.length));
    codes.add(code.join(''));
    if (new Set(code).size < SLOTS) doubles++;
  }
  assert.ok(codes.size > 280);
  assert.ok(doubles > 200); // im Daily sind doppelte Farben erlaubt
});

test('Training ohne Doppelte', () => {
  const random = mulberry32(7);
  for (let i = 0; i < 500; i++) assert.equal(new Set(makeCode(random, true)).size, SLOTS);
});

test('Auswertung, auch mit doppelten Farben', () => {
  assert.deepEqual(score([0, 1, 2, 3], [0, 1, 2, 3]), { exact: 4, near: 0 });
  assert.deepEqual(score([0, 1, 2, 3], [3, 2, 1, 0]), { exact: 0, near: 4 });
  assert.deepEqual(score([0, 0, 1, 2], [0, 1, 0, 0]), { exact: 1, near: 2 });
  assert.deepEqual(score([1, 2, 3, 4], [1, 1, 1, 1]), { exact: 1, near: 0 });
  assert.deepEqual(score([0, 1, 2, 3], [4, 4, 5, 5]), { exact: 0, near: 0 });
});

test('Status und Nummer', () => {
  const code = [0, 1, 2, 3];
  assert.equal(statusOf(code, []), 'open');
  assert.equal(statusOf(code, [code]), 'won');
  assert.equal(statusOf(code, Array(TRIES).fill([5, 5, 5, 5])), 'lost');
  assert.equal(puzzleNumber(EPOCH), 1);
  assert.equal(puzzleNumber('2027-02-02'), 42);
});

test('Serie', () => {
  let s = recordResult(null, '2027-03-27', true);
  s = recordResult(s, '2027-03-28', true); // Zeitumstellung
  s = recordResult(s, '2027-03-29', true);
  assert.equal(s.streak, 3);
  assert.equal(currentStreak(s, '2027-03-30'), 3);
  assert.equal(currentStreak(s, '2027-03-31'), 0);
  assert.equal(recordResult(s, '2027-03-29', true), s); // nicht doppelt zählen
  assert.deepEqual(recordResult(s, '2027-03-30', false), { streak: 0, best: 3, last: '2027-03-30' });
  assert.equal(recordResult(s, '2027-04-05', true).streak, 1);
});

test('Teilen-Text', () => {
  const code = [0, 1, 2, 3];
  assert.equal(shareText(42, code, [[3, 1, 5, 5], code]), 'CIPHER #42 · 2/7\n🟦🟨⬛⬛\n🟦🟦🟦🟦');
  assert.match(shareText(1, code, Array(TRIES).fill([5, 5, 5, 5])), /^CIPHER #1 · X\/7\n/);
});

test('Stand für den Hub', () => {
  const code = [0, 1, 2, 3];
  const stats = { streak: 5, best: 5, last: '2027-01-01' };
  assert.deepEqual(hubRecord('2027-01-02', code, [], stats), { date: '2027-01-02', status: 'open', attempts: '0/7', streak: 5 });
  assert.equal(hubRecord('2027-01-02', code, [code], stats).status, 'solved');
  assert.equal(hubRecord('2027-01-02', code, Array(TRIES).fill([5, 5, 5, 5]), stats).status, 'failed');
});
