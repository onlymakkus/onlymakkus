// Ablauf: Eingabe, Auswertung, Tageswechsel.
import { COLS, emojiGrid, isPlayable, normalize, statusOf, todayKey } from './game.js';
import { ALLOWED_GUESSES } from './words.js';
import { allGames, loadGame, migrate, saveDaily, saveGame, stats } from './storage.js';
import { createSound } from './audio.js';
import * as ui from './ui.js';

const { $ } = ui;
const sound = createSound();
const HELP_SEEN = 'om_wordle_hilfe';

let today = todayKey();
let key;            // Datum des offenen Tages
let game;           // { word, guesses, draft, live }
let playedAsToday;  // Als Tageswort geöffnet, zählt also auch kurz nach Mitternacht für die Serie
let revealing = false;
let enterQueued = false;

function open(day) {
  key = day;
  game = loadGame(key);
  playedAsToday = key === today;
  revealing = enterQueued = false;
  ui.renderBoard(game);
  renderDay();
  // Adresse passend zum Tag, damit Neuladen und Teilen denselben Tag öffnen
  history.replaceState(null, '', key === today ? location.pathname : `?tag=${key}`);
}

const renderDay = () => ui.renderDay({ key, today, status: revealing ? 'playing' : statusOf(game), onToday: () => open(today), onResult: showResult });
const showResult = () => { ui.openResult({ game, status: statusOf(game), key, today, stats: stats() }); tick(); };
const over = () => ['won', 'lost'].includes(statusOf(game));

/* ---------- Eingabe ---------- */
function input(k) {
  if (over()) return;
  if (k === 'Enter') {
    // Wer schneller tippt als die Kacheln drehen, verliert nichts.
    if (revealing) enterQueued = true;
    else submit();
  } else if (k === 'Backspace') {
    enterQueued = false;
    if (!game.draft) return;
    game.draft = game.draft.slice(0, -1);
    sound.erase();
    changed();
  } else {
    for (const ch of normalize(k)) {
      if (game.draft.length >= COLS) return;
      game.draft += ch;
      changed();
      ui.pop(game);
      sound.key();
    }
  }
}
function changed() {
  ui.renderDraft(game);
  saveGame(key, game);
}

function reject(text) {
  ui.shake(game.guesses.length);
  ui.toast(text);
  sound.invalid();
}

async function submit() {
  const guess = game.draft;
  if (guess.length < COLS) return reject('Zu kurz, es braucht fünf Buchstaben');
  // Übernommene Tage können ein Lösungswort haben, das nur das alte Spiel kannte.
  if (!ALLOWED_GUESSES.has(guess) && guess !== game.word) return reject('Wort nicht in der Liste');
  if (game.guesses.includes(guess)) return reject('Hattest du schon');

  ui.hideToast();
  // Erst speichern, dann zeigen: Neuladen mitten im Aufdecken ändert nichts am Ergebnis.
  game.live = playedAsToday;
  game.guesses.push(guess);
  game.draft = '';
  saveGame(key, game);
  saveDaily(today);

  const mine = game;
  const row = game.guesses.length - 1;
  revealing = true;
  const done = await ui.reveal(game, row, (i, state) => sound.flip(i, state));
  if (!done || mine !== game) return;
  revealing = false;
  const status = statusOf(game);
  renderDay();
  if (status === 'playing') {
    ui.say(`Versuch ${row + 1} von 6 ausgewertet.`);
    if (enterQueued) { enterQueued = false; submit(); }
    return;
  }
  if (status === 'won') { ui.celebrate(row); sound.win(); } else { ui.lost(); sound.lose(); }
  setTimeout(() => { if (mine === game && !ui.dialogOpen()) showResult(); }, status === 'won' ? 1900 : 1000);
}

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || ui.dialogOpen()) return;
  const focused = document.activeElement;
  if (e.key === 'Enter') {
    // Ein sichtbar fokussierter Knopf behält sein Enter.
    if (focused?.matches('a:focus-visible, button:focus-visible')) return;
    e.preventDefault();
    if (e.repeat) return;
  } else if (e.key !== 'Backspace' && !/^[a-zäöüß]$/i.test(e.key)) return;
  else if (focused !== document.body) focused?.blur();
  ui.press(e.key.length === 1 ? e.key.toUpperCase() : e.key);
  input(e.key);
});

/* ---------- Fenster und Knöpfe ---------- */
const archive = () => ui.openArchive({ current: key, today, games: allGames(), onPick: (day) => { $('archive').close(); if (day !== key) open(day); } });
$('openArchive').onclick = archive;
$('toArchive').onclick = archive;
$('openStats').onclick = () => { ui.openResult({ today, stats: stats() }); tick(); };
$('openHelp').onclick = () => ui.openDialog('help');

function shareText() {
  const score = statusOf(game) === 'won' ? game.guesses.length : 'X';
  const [y, m, d] = key.split('-');
  const url = new URL(key === today ? '.' : `?tag=${key}`, location.origin + location.pathname);
  return `onlymakkus Wordle ${+d}.${+m}.${y} ${score}/6\n\n${emojiGrid(game)}\n\n${url}`;
}
$('copy').onclick = async () => {
  let ok = true;
  try { await navigator.clipboard.writeText(shareText()); } catch {
    // Ältere Browser und Seiten ohne https
    const area = document.createElement('textarea');
    area.value = shareText();
    $('result').append(area);
    area.select();
    ok = document.execCommand('copy');
    area.remove();
  }
  $('copy').textContent = ok ? 'Kopiert' : 'Kopieren hat nicht geklappt';
  setTimeout(() => { $('copy').textContent = 'Ergebnis kopieren'; }, 1800);
};

function drawMute() {
  $('mute').innerHTML = `<svg viewBox="0 0 20 20"><path fill="currentColor" d="M3.5 7.8h2.8L10 4.8v10.4L6.3 12.2H3.5z"/>${sound.muted ? '<path d="M13 8l4 4M17 8l-4 4"/>' : '<path d="M12.8 7.5a3.5 3.5 0 0 1 0 5M15 5.5a6.4 6.4 0 0 1 0 9"/>'}</svg>`;
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
}
$('mute').onclick = () => { sound.toggle(); drawMute(); };

/* ---------- Mitternacht ---------- */
function tick() {
  const now = new Date();
  if (todayKey() !== today) newDay();
  if (!$('result').open) return;
  const s = Math.max(0, Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) / 1000));
  $('countdown').textContent = [s / 3600, (s / 60) % 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
}
function newDay() {
  const before = today;
  today = todayKey();
  saveDaily(today);
  if (key === before && !revealing && statusOf(game) !== 'playing') {
    open(today);
    if ($('result').open) $('result').close();
    ui.toast('Ein neues Wort ist da', 2600);
  } else renderDay(); // Mitten im Spiel: weiterspielen lassen, „Heute“ steht jetzt oben
}
setInterval(tick, 1000);

// Derselbe Tag in einem zweiten Fenster: Stand übernehmen
addEventListener('storage', (e) => { if (e.key === `om_wordle_${key}` && !revealing) open(key); });

/* ---------- Start ---------- */
ui.buildKeyboard(input);
ui.setupDialogs();
drawMute();
const known = migrate(today);
saveDaily(today);
const wanted = new URLSearchParams(location.search).get('tag');
open(isPlayable(wanted, today) ? wanted : today);
try {
  if (!known && !localStorage.getItem(HELP_SEEN)) ui.openDialog('help');
  localStorage.setItem(HELP_SEEN, '1');
} catch { /* privater Modus */ }
