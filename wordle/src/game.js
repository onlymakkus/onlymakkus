// Spielregeln und Kalender, ohne DOM und ohne Speicher (läuft auch in Node).
import { SOLUTIONS } from './words.js';

export const ROWS = 6;
export const COLS = 5;
export const EPOCH = '2026-01-01';
const DAY = 86400000;

// Tage werden als Kalenderdatum gerechnet, nicht in Millisekunden seit Mitternacht.
// So verschiebt die Zeitumstellung nichts.
const utc = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const pad = (n) => String(n).padStart(2, '0');

export const toKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const todayKey = () => toKey(new Date());
export const dayIndex = (key) => Math.round((utc(key) - utc(EPOCH)) / DAY);
export const keyOf = (index) => new Date(utc(EPOCH) + index * DAY).toISOString().slice(0, 10);

/** Datum als deutscher Text. Rechnet in UTC, weil der Schlüssel keine Uhrzeit hat. */
export const formatDay = (key, options) => new Intl.DateTimeFormat('de-DE', { ...options, timeZone: 'UTC' }).format(utc(key));

/** Nur echte Kalendertage vom EPOCH bis heute sind spielbar. */
export function isPlayable(key, today = todayKey()) {
  if (!/^\d{4}-\d\d-\d\d$/.test(key ?? '')) return false;
  const index = dayIndex(key);
  return keyOf(index) === key && index >= 0 && index <= dayIndex(today);
}

export function solutionFor(key) {
  const n = SOLUTIONS.length;
  return SOLUTIONS[((dayIndex(key) % n) + n) % n];
}

/** ß gibt es auf dem Spielfeld nicht, es zählt als zwei S. */
export const normalize = (text) => text.toUpperCase().replace(/[ßẞ]/g, 'SS');

/** Bewertung wie im Original: Doppelte Buchstaben leuchten höchstens so oft, wie sie vorkommen. */
export function evaluate(guess, word) {
  const result = Array(COLS).fill('absent');
  const left = [...word];
  for (let i = 0; i < COLS; i++) if (guess[i] === word[i]) { result[i] = 'correct'; left[i] = null; }
  for (let i = 0; i < COLS; i++) {
    if (result[i] === 'correct') continue;
    const at = left.indexOf(guess[i]);
    if (at >= 0) { result[i] = 'present'; left[at] = null; }
  }
  return result;
}

/** open, playing, won oder lost. Ergibt sich immer aus den Versuchen. */
export function statusOf({ guesses, word }) {
  if (guesses.at(-1) === word) return 'won';
  if (guesses.length >= ROWS) return 'lost';
  return guesses.length ? 'playing' : 'open';
}

/** Bester bekannter Zustand je Buchstabe für die Tastatur */
export function letterStates({ guesses, word }) {
  const rank = { absent: 1, present: 2, correct: 3 };
  const states = {};
  for (const guess of guesses) {
    evaluate(guess, word).forEach((s, i) => { if (rank[s] > (rank[states[guess[i]]] ?? 0)) states[guess[i]] = s; });
  }
  return states;
}

const EMOJI = { correct: '🟩', present: '🟨', absent: '⬛' };
export const emojiGrid = ({ guesses, word }) => guesses.map((g) => evaluate(g, word).map((s) => EMOJI[s]).join('')).join('\n');
