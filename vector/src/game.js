// Regeln, Kalender und Serie ohne DOM.
export const EPOCH = '2026-12-23'; // VECTOR #1
export const MAX_TRIES = 4;
export const HIT = 3; // Treffer bis zu dieser Abweichung in Grad
// Näherungsstufen während der Runde, von nah nach fern: [Kennung, bis zu dieser Abweichung, Anzeige]
export const LEVELS = [
  ['hit', HIT, 'Treffer!'],
  ['near', 10, 'SEHR NAH'],
  ['hot', 25, 'HEISS'],
  ['warm', 60, 'WARM'],
  ['far', Infinity, 'WEIT'],
];

const two = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

// Tage seit 1970, unabhängig von Zeitzone und Sommerzeit
const dayIndex = (key) => Date.parse(`${key}T00:00:00Z`) / 86400000;
export const dayNumber = (key) => dayIndex(key) - dayIndex(EPOCH) + 1;
export const previousKey = (key) => new Date((dayIndex(key) - 1) * 86400000).toISOString().slice(0, 10);

// FNV-1a als Startwert, mulberry32 als Zufallsfolge: gleiches Datum, gleiches Rätsel auf jedem Gerät
export function seeded(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makePuzzle(random) {
  return { target: 1 + Math.floor(random() * 359), rotation: Math.floor(random() * 360) };
}
export const dailyPuzzle = (key) => makePuzzle(seeded(`vector:${key}`));

export function judge(target, guess) {
  const diff = Math.abs(target - guess);
  const [level, , label] = LEVELS.find(([, max]) => diff <= max);
  return {
    diff,
    hit: diff <= HIT,
    dir: diff === 0 ? 0 : target > guess ? 1 : -1, // 1: größer schätzen
    level,
    label,
  };
}

export const emptyRound = () => ({ status: 'offen', guesses: [] });
export const isValidGuess = (n) => Number.isInteger(n) && n >= 1 && n <= 359;

export function applyGuess(round, target, guess) {
  if (round.status !== 'offen' || !isValidGuess(guess)) return round;
  const guesses = [...round.guesses, guess];
  const status = judge(target, guess).hit ? 'gelöst' : guesses.length >= MAX_TRIES ? 'verfehlt' : 'offen';
  return { status, guesses };
}

// Die Schätzung, die am nächsten dran war
export function bestGuess(target, guesses) {
  return guesses.reduce((best, g) => (best === null || Math.abs(target - g) < Math.abs(target - best) ? g : best), null);
}

export const emptyStats = () => ({ streak: 0, best: 0, played: 0, solved: 0, lastSolved: null, lastPlayed: null });

export function finishDay(stats, key, solved) {
  if (stats.lastPlayed !== null && stats.lastPlayed >= key) return stats; // jeder Tag zählt nur einmal
  const streak = solved ? (stats.lastSolved === previousKey(key) ? stats.streak + 1 : 1) : 0;
  return {
    streak,
    best: Math.max(stats.best, streak),
    played: stats.played + 1,
    solved: stats.solved + (solved ? 1 : 0),
    lastSolved: solved ? key : stats.lastSolved,
    lastPlayed: key,
  };
}

// Die Serie gilt nur, solange gestern oder heute gelöst wurde
export const currentStreak = (stats, key) => (stats.lastSolved === key || stats.lastSolved === previousKey(key) ? stats.streak : 0);

export function shareText({ number, target, round }) {
  const best = bestGuess(target, round.guesses);
  const solved = round.status === 'gelöst';
  return `VECTOR #${number} · ${solved ? '🎯' : '✖️'} ${best}° · ${solved ? round.guesses.length : 'X'}/${MAX_TRIES} · ±${Math.abs(target - best)}°`;
}
