// Spielstände im localStorage, ein Eintrag pro Kalendertag:
//   om_wordle_2026-12-23 = { word, guesses, draft, status, tries, live }
// live heißt: am Tag selbst gespielt. Nur solche Tage zählen für die Serie.
import { ROWS, dayIndex, keyOf, solutionFor, statusOf, todayKey } from './game.js';
import { OLD_WORDS } from './legacy.js';

const PREFIX = 'om_wordle_';
const META = 'om_wordle_meta';
const DAY_KEY = /^om_wordle_(\d{4}-\d\d-\d\d)$/;

// Im privaten Modus kann localStorage fehlen oder voll sein. Dann gilt der Stand
// nur bis zum Schließen der Seite.
const memory = new Map();
function read(key) {
  if (memory.has(key)) return memory.get(key);
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); memory.delete(key); } catch { memory.set(key, value); }
}

const valid = (g) => g && typeof g.word === 'string' && Array.isArray(g.guesses);

export function loadGame(key) {
  const saved = read(PREFIX + key);
  if (valid(saved)) return { word: saved.word, guesses: saved.guesses, draft: saved.draft ?? '', live: !!saved.live };
  return { word: solutionFor(key), guesses: [], draft: '', live: false };
}

export function saveGame(key, { word, guesses, draft, live }) {
  write(PREFIX + key, { word, guesses, draft, status: statusOf({ word, guesses }), tries: guesses.length, live });
}

/** Alle gespeicherten Tage als Map: Datum → Spielstand mit status und tries */
export function allGames() {
  const games = new Map();
  const add = (name) => {
    const day = DAY_KEY.exec(name)?.[1];
    const g = day && read(name);
    if (valid(g)) games.set(day, { ...g, status: statusOf(g), tries: g.guesses.length });
  };
  try { for (let i = 0; i < localStorage.length; i++) add(localStorage.key(i)); } catch { /* privater Modus */ }
  for (const name of memory.keys()) add(name);
  return games;
}

/**
 * Wird jedes Mal aus den Spielständen berechnet statt mitgezählt. Deshalb kann
 * Neuladen nichts doppelt zählen.
 */
export function stats(games = allGames(), today = todayKey()) {
  const meta = read(META) ?? {};
  const spread = Array(ROWS).fill(0);
  let played = meta.played ?? 0, won = meta.won ?? 0;
  for (const g of games.values()) {
    if (g.status === 'won') { won++; played++; spread[g.tries - 1]++; } else if (g.status === 'lost') played++;
  }

  // Serie: lückenlose Tage, jeweils am Tag selbst gelöst. carry ist die Serie aus
  // dem alten Spiel und der Tag, bis zu dem sie reicht.
  const carry = meta.carry;
  const now = dayIndex(today);
  const hit = (i) => { const g = games.get(keyOf(i)); return g?.live && g.status === 'won'; };
  let run = carry?.count ?? 0, best = Math.max(meta.best ?? 0, run);
  for (let i = carry ? carry.day + 1 : 0; i <= now; i++) {
    if (hit(i)) best = Math.max(best, ++run);
    // Heute noch offen: Die Serie bis gestern steht noch.
    else if (i < now || games.get(keyOf(i))?.status === 'lost') run = 0;
  }
  return { played, won, rate: played ? Math.round((won / played) * 100) : 0, streak: run, best, spread };
}

/** Tagesstand für die Daily-Leiste im Gaming-Hub, gleiches Format wie bei Prism, Vector und Cipher. */
export function saveDaily(today = todayKey()) {
  const games = allGames();
  const g = games.get(today);
  const status = { won: 'solved', lost: 'failed' }[g?.status] ?? 'open';
  write('daily_wordle', {
    date: today,
    status,
    attempts: `${status === 'failed' ? 'X' : g?.tries ?? 0}/${ROWS}`,
    streak: stats(games, today).streak,
  });
}

/** Holt Spielstände und Statistik des alten wordle.html. Die alten Einträge bleiben liegen. */
export function migrate(today = todayKey()) {
  if (read(META)) return false;
  const old = read('wl_stats');
  let last = -1, played = 0, won = 0;
  for (let i = 0; i <= dayIndex(today); i++) {
    // Das alte Spiel zählte ab Mitternacht UTC, in Deutschland also um einen Tag versetzt.
    const key = keyOf(i);
    const [y, m, d] = key.split('-').map(Number);
    const n = Math.floor((new Date(y, m - 1, d) - new Date('2026-01-01')) / 86400000);
    const state = read(`wl_state_${n}`);
    if (!state?.board || !(state.curR > 0) || n < 0 || valid(read(PREFIX + key))) continue;
    const word = OLD_WORDS[n % OLD_WORDS.length];
    const guesses = state.board.slice(0, state.curR).map((row) => row.join(''));
    if (guesses.some((g) => g.length !== 5)) continue;
    const game = { word, guesses, draft: '', live: true };
    saveGame(key, game);
    const status = statusOf(game);
    if (status === 'playing') continue;
    last = i;
    played++;
    if (status === 'won') won++;
  }
  const now = dayIndex(today);
  write(META, old ? {
    played: Math.max(0, (old.played || 0) - played),
    won: Math.max(0, (old.won || 0) - won),
    best: old.best || 0,
    // Eine laufende Serie soll am Umstieg nicht abreißen, auch wenn gestern fehlt.
    carry: { day: last === now ? now : now - 1, count: old.streak || 0 },
  } : {});
  return !!old;
}
