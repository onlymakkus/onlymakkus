// Spielstand pro Tag, Statistik und Ton-Einstellung. Ohne nutzbaren Speicher läuft alles nur für diesen Besuch.
import { emptyRound, emptyStats, isValidGuess, judge, bestGuess, MAX_TRIES } from './game.js';

const PREFIX = 'om_vector_';
const memory = new Map();

function read(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw !== null) return JSON.parse(raw);
  } catch {}
  return memory.get(key) ?? null;
}
function write(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch {}
}

export function loadRound(day, target) {
  const saved = read(day);
  if (!saved || !Array.isArray(saved.guesses)) return emptyRound();
  const guesses = saved.guesses.filter(isValidGuess).slice(0, MAX_TRIES);
  // Status aus den Schätzungen ableiten, damit er immer zu ihnen passt
  const status = guesses.some((g) => judge(target, g).hit) ? 'gelöst' : guesses.length >= MAX_TRIES ? 'verfehlt' : 'offen';
  return { status, guesses };
}

export function saveRound(day, target, round) {
  const best = bestGuess(target, round.guesses);
  write(day, {
    status: round.status,
    guesses: round.guesses,
    versuche: round.guesses.length,
    abweichung: best === null ? null : Math.abs(target - best),
  });
}

// Kurzfassung für den Gaming-Hub, gleiches Format bei allen Tagesrätseln
export function saveSummary(day, round, streak) {
  const status = { offen: 'open', 'gelöst': 'solved', verfehlt: 'failed' }[round.status];
  const summary = { date: day, status, attempts: `${round.guesses.length}/${MAX_TRIES}`, streak };
  try { localStorage.setItem('daily_vector', JSON.stringify(summary)); } catch {}
}

export const loadStats = () => ({ ...emptyStats(), ...read('stats') });
export const saveStats = (stats) => write('stats', stats);
export const loadMuted = () => read('muted') === true;
export const saveMuted = (muted) => write('muted', muted);
export const DAY_PREFIX = PREFIX;
