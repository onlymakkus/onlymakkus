// Regeln, Tages-Seed, Auswertung und Spielstand. Kein DOM, damit alles testbar bleibt.
export const SLOTS = 4;
export const TRIES = 7;
export const EPOCH = '2026-12-23'; // CIPHER #1

// Reihenfolge nie ändern: der Tages-Code besteht aus diesen Nummern.
export const COLORS = [
  { name: 'Rot', shape: 'Kreis', hex: '#ff3b5c' },
  { name: 'Grün', shape: 'Dreieck', hex: '#39ff88' },
  { name: 'Blau', shape: 'Quadrat', hex: '#4d7cff' },
  { name: 'Violett', shape: 'Raute', hex: '#c45cff' },
  { name: 'Gelb', shape: 'Stern', hex: '#ffe83d' },
  { name: 'Weiß', shape: 'Plus', hex: '#f1f5ff' },
];

const two = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const dayNumber = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};
export const puzzleNumber = (key) => dayNumber(key) - dayNumber(EPOCH) + 1;

function hash(text) { // FNV-1a
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCode(random, unique = false) {
  const pool = COLORS.map((_, i) => i);
  return Array.from({ length: SLOTS }, () => {
    const i = Math.floor(random() * pool.length);
    return unique ? pool.splice(i, 1)[0] : pool[i];
  });
}
export const dailyCode = (key) => makeCode(mulberry32(hash(`cipher:${key}`)));

// Mastermind-Wertung: jede Stelle des Codes zählt höchstens einmal.
export function score(code, guess) {
  let exact = 0;
  const open = new Array(COLORS.length).fill(0);
  const rest = [];
  code.forEach((c, i) => {
    if (guess[i] === c) exact++;
    else { open[c]++; rest.push(guess[i]); }
  });
  let near = 0;
  for (const g of rest) if (open[g] > 0) { open[g]--; near++; }
  return { exact, near };
}

export function statusOf(code, guesses) {
  if (guesses.some((g) => score(code, g).exact === SLOTS)) return 'won';
  return guesses.length >= TRIES ? 'lost' : 'open';
}

export const validGuess = (g) => Array.isArray(g) && g.length === SLOTS && g.every((c) => Number.isInteger(c) && c >= 0 && c < COLORS.length);

// Serie: an aufeinanderfolgenden Tagen geknackt. stats = { streak, best, last }
export function currentStreak(stats, today) {
  if (!stats?.last) return 0;
  const gap = dayNumber(today) - dayNumber(stats.last);
  return gap === 0 || gap === 1 ? stats.streak : 0;
}
export function recordResult(stats, key, won) {
  const best = stats?.best ?? 0;
  // Ein älterer Tag (offen gelassener Tab) überschreibt keine neuere Serie.
  if (stats?.last && key <= stats.last) return stats;
  if (!won) return { streak: 0, best, last: key };
  const streak = currentStreak(stats, key) + 1;
  return { streak, best: Math.max(best, streak), last: key };
}

// Gemeinsames Format aller Tages-Rätsel, liest der Gaming-Hub unter `daily_cipher`.
export function hubRecord(date, code, guesses, stats) {
  const status = { won: 'solved', lost: 'failed', open: 'open' }[statusOf(code, guesses)];
  return { date, status, attempts: `${guesses.length}/${TRIES}`, streak: currentStreak(stats, date) };
}

export function shareText(number, code, guesses, streak = 0) {
  const status = statusOf(code, guesses);
  const rows = guesses.map((g) => {
    const { exact, near } = score(code, g);
    return '🟦'.repeat(exact) + '🟨'.repeat(near) + '⬛'.repeat(SLOTS - exact - near);
  });
  const head = `CIPHER #${number} · ${status === 'won' ? guesses.length : 'X'}/${TRIES}${streak > 1 ? ` · 🔥${streak}` : ''}`;
  return [head, ...rows].join('\n');
}
