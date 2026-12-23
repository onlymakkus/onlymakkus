import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyGuess, bestGuess, currentStreak, dailyPuzzle, dayNumber, emptyRound, emptyStats, finishDay, judge, previousKey, shareText } from '../src/game.js';

test('Tagesrätsel ist deterministisch und im gültigen Bereich', () => {
  assert.deepEqual(dailyPuzzle('2027-02-14'), dailyPuzzle('2027-02-14'));
  const targets = new Set();
  for (let i = 0; i < 2000; i++) {
    const { target, rotation } = dailyPuzzle(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));
    assert.ok(target >= 1 && target <= 359 && rotation >= 0 && rotation <= 359);
    targets.add(target);
  }
  assert.ok(targets.size > 340);
});

test('Kalender: Nummer und Vortag', () => {
  assert.equal(dayNumber('2026-12-23'), 1);
  assert.equal(dayNumber('2027-02-02'), 42);
  assert.equal(previousKey('2027-03-01'), '2027-02-28');
  assert.equal(previousKey('2027-01-01'), '2026-12-31');
});

test('Bewertung: Toleranz, Richtung, Temperatur', () => {
  assert.equal(judge(137, 140).hit, true);
  assert.equal(judge(137, 141).hit, false);
  assert.deepEqual([judge(100, 90).dir, judge(100, 110).dir, judge(100, 100).dir], [1, -1, 0]);
  const levels = [3, 4, 10, 11, 25, 26, 60, 61].map((off) => judge(100, 100 + off).level);
  assert.deepEqual(levels, ['hit', 'near', 'near', 'hot', 'hot', 'warm', 'warm', 'far']);
  assert.equal(judge(359, 1).diff, 358); // der gemessene Winkel läuft nicht über 360° herum
});

test('Vier Versuche, danach ist Schluss', () => {
  let round = emptyRound();
  for (const g of [10, 20, 30]) round = applyGuess(round, 200, g);
  assert.equal(round.status, 'offen');
  round = applyGuess(round, 200, 40);
  assert.equal(round.status, 'verfehlt');
  assert.equal(applyGuess(round, 200, 200), round);
  assert.equal(applyGuess(emptyRound(), 200, 0).guesses.length, 0);
  assert.equal(applyGuess(emptyRound(), 200, 360).guesses.length, 0);
});

test('Serie', () => {
  let s = finishDay(emptyStats(), '2027-01-01', true);
  s = finishDay(s, '2027-01-02', true);
  assert.equal(s.streak, 2);
  assert.equal(finishDay(s, '2027-01-02', true), s);
  assert.equal(currentStreak(s, '2027-01-03'), 2);
  assert.equal(currentStreak(s, '2027-01-04'), 0);
  assert.equal(finishDay(s, '2027-01-03', false).streak, 0);
  assert.equal(finishDay(s, '2027-01-05', true).streak, 1);
  assert.equal(finishDay(s, '2027-01-05', true).best, 2);
});

test('Teilen-Text', () => {
  assert.equal(shareText({ number: 42, target: 139, round: { status: 'gelöst', guesses: [90, 137] } }), 'VECTOR #42 · 🎯 137° · 2/4 · ±2°');
  assert.equal(shareText({ number: 3, target: 200, round: { status: 'verfehlt', guesses: [10, 180, 20, 30] } }), 'VECTOR #3 · ✖️ 180° · X/4 · ±20°');
  assert.equal(bestGuess(200, []), null);
});
