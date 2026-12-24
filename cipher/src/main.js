import { SLOTS, TRIES, COLORS, dateKey, puzzleNumber, dailyCode, makeCode, score, statusOf, validGuess, currentStreak, recordResult, shareText, hubRecord } from './game.js';
import * as audio from './audio.js';
import { burst, popup, shake } from './fx.js';

const $ = (id) => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const DAY = 'om_cipher_';
const STATS = 'om_cipher_stats';
const HUB = 'daily_cipher';
const UNIQUE = 'om_cipher_unique';

const SHAPES = [
  '<circle cx="12" cy="12" r="8.5"/>',
  '<path d="M12 3 21.5 20h-19Z"/>',
  '<rect x="4" y="4" width="16" height="16" rx="1.5"/>',
  '<path d="M12 2 20.5 12 12 22 3.5 12Z"/>',
  '<path d="m12 2 2.9 6.6 7.1.7-5.400 4.800 1.6 7.100L12 17.500l-6.2 3.7 1.6-7.1L2 9.300l7.1-.7Z"/>',
  '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"/>',
];
const icon = (c) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SHAPES[c]}</svg>`;
const label = (c) => `${COLORS[c].name}, ${COLORS[c].shape}`;

// ---------- Speicher (darf fehlen, z. B. im privaten Modus) ----------
const load = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

// ---------- Zustand ----------
let game; // { mode, key, code, guesses, draft, busy }
let run = 0; // jede neue Runde macht laufende Animationen ungültig
let unique = load(UNIQUE) === true;

const empty = () => new Array(SLOTS).fill(null);

function startDaily() {
  const key = dateKey();
  const stored = load(DAY + key);
  const guesses = Array.isArray(stored?.guesses) ? stored.guesses.filter(validGuess).slice(0, TRIES) : [];
  begin({ mode: 'daily', key, code: dailyCode(key), guesses });
  publish();
}
// Stand für den Gaming-Hub. Nur für heute, ein alter Tab überschreibt nichts Neueres.
function publish() {
  if (game.mode !== 'daily' || game.key !== dateKey()) return;
  const next = hubRecord(game.key, game.code, game.guesses, load(STATS));
  if (JSON.stringify(load(HUB)) !== JSON.stringify(next)) save(HUB, next);
}
function startTraining() {
  begin({ mode: 'training', key: dateKey(), code: makeCode(Math.random, unique), guesses: [] });
}
function begin(next) {
  run++;
  game = { ...next, draft: empty(), busy: false };
  $('flash').classList.remove('on');
  render();
}

const status = () => statusOf(game.code, game.guesses);
const playing = () => !game.busy && status() === 'open';

// ---------- Aufbau ----------
const rows = Array.from({ length: TRIES }, (_, r) => {
  const row = document.createElement('div');
  row.className = 'row';
  row.setAttribute('role', 'group');
  row.innerHTML = `<span class="num" aria-hidden="true">${r + 1}</span><div class="slots">${'<button type="button" class="slot"></button>'.repeat(SLOTS)}</div><div class="leds" role="img">${'<i></i>'.repeat(SLOTS)}</div>`;
  $('board').append(row);
  const slots = [...row.querySelectorAll('.slot')];
  slots.forEach((slot, i) => slot.addEventListener('click', () => clearSlot(r, i)));
  return { row, slots, leds: row.querySelector('.leds') };
});
const secret = Array.from({ length: SLOTS }, () => {
  const el = document.createElement('span');
  el.className = 'slot';
  $('secret').append(el);
  return el;
});
const pins = COLORS.map((color, c) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pin';
  b.style.setProperty('--c', color.hex);
  b.setAttribute('aria-label', label(c));
  b.innerHTML = icon(c);
  b.addEventListener('click', () => put(c));
  $('pins').append(b);
  return b;
});

function paintSlot(el, c, where) {
  if (c === null || c === undefined) {
    el.classList.remove('full');
    el.style.removeProperty('--c');
    el.innerHTML = '';
    el.setAttribute('aria-label', `${where}: leer`);
  } else {
    el.classList.add('full');
    el.style.setProperty('--c', COLORS[c].hex);
    el.innerHTML = icon(c);
    el.setAttribute('aria-label', `${where}: ${label(c)}`);
  }
}

// Die LEDs sind sortiert und verraten keine Position.
function ledKinds({ exact, near }) {
  return [...Array(exact).fill('exact'), ...Array(near).fill('near'), ...Array(SLOTS - exact - near).fill('miss')];
}
const resultWords = ({ exact, near }) => `${exact} richtig am Platz, ${near} am falschen Platz`;

function renderRow(r) {
  const { row, slots, leds } = rows[r];
  const guess = game.guesses[r];
  const active = !guess && r === game.guesses.length && status() === 'open';
  row.className = `row${guess ? ' done' : ''}${active ? ' active' : ''}`;
  row.setAttribute('aria-label', `Versuch ${r + 1}`);
  slots.forEach((slot, i) => {
    const c = guess ? guess[i] : active ? game.draft[i] : null;
    paintSlot(slot, c, `Feld ${i + 1}`);
    slot.disabled = !active || c === null;
  });
  const result = guess && score(game.code, guess);
  [...leds.children].forEach((led, i) => { led.className = result ? ledKinds(result)[i] : ''; });
  leds.setAttribute('aria-label', result ? resultWords(result) : 'noch keine Auswertung');
}

function render() {
  const over = status() !== 'open' && !game.busy;
  rows.forEach((_, r) => renderRow(r));
  secret.forEach((el, i) => {
    paintSlot(el, over ? game.code[i] : null, `Code, Feld ${i + 1}`);
    if (!over) el.textContent = '?';
  });
  document.body.dataset.mode = game.mode;
  document.body.classList.toggle('ended', over);
  $('entry').hidden = over;
  $('over').hidden = !over;
  if (over) renderOver();
  renderHead();
  renderControls();
}

function renderHead() {
  const daily = game.mode === 'daily';
  const state = status();
  $('title').textContent = daily ? `Daily #${puzzleNumber(game.key)}` : 'Training';
  const chip = $('state');
  const shown = game.busy ? 'open' : state;
  chip.textContent = { open: 'offen', won: 'gelöst', lost: 'nicht geknackt' }[shown];
  chip.className = `state ${shown}`;
  $('streak').textContent = `🔥 ${currentStreak(load(STATS), dateKey())}`;
  $('rule').textContent = !daily && unique ? 'Jede Farbe höchstens einmal' : 'Farben können doppelt vorkommen';
  $('uniqueWrap').hidden = daily;
  $('toDaily').hidden = daily;
}

function renderControls() {
  const open = playing();
  pins.forEach((p) => { p.disabled = !open; });
  $('delete').disabled = !open || game.draft.every((c) => c === null);
  $('check').disabled = !open || game.draft.includes(null);
}

function renderOver() {
  const won = status() === 'won';
  const daily = game.mode === 'daily';
  $('overTitle').textContent = won ? 'Code geknackt' : 'Zugriff verweigert';
  $('over').className = `over ${won ? 'won' : 'lost'}`;
  $('overText').textContent = won
    ? `${game.guesses.length} von ${TRIES} Versuchen.`
    : 'Oben steht der gesuchte Code.';
  $('share').hidden = !daily;
  $('next').hidden = !daily;
  $('train').textContent = daily ? 'Training starten' : 'Neuer Code';
  $('train').classList.toggle('primary', !daily);
  countdown();
}

// ---------- Eingabe ----------
function put(c) {
  if (!playing()) return;
  const i = game.draft.indexOf(null);
  if (i < 0) return;
  audio.unlock();
  audio.place(c);
  game.draft[i] = c;
  renderRow(game.guesses.length);
  renderControls();
  burst(rows[game.guesses.length].slots[i], COLORS[c].hex, { count: 8, speed: 110, size: 5 });
}
function clearSlot(r, i) {
  if (!playing() || r !== game.guesses.length || game.draft[i] === null) return;
  audio.unlock();
  audio.remove();
  game.draft[i] = null;
  renderRow(r);
  renderControls();
}
function removeLast() {
  if (!playing()) return;
  for (let i = SLOTS - 1; i >= 0; i--) if (game.draft[i] !== null) return clearSlot(game.guesses.length, i);
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function check() {
  if (!playing() || game.draft.includes(null)) return;
  audio.unlock();
  const mine = run;
  const r = game.guesses.length;
  game.guesses.push(game.draft);
  game.draft = empty();
  game.busy = true;

  // Sofort speichern: auch wer mitten in der Animation schließt, verliert nichts.
  const state = status();
  if (game.mode === 'daily') {
    save(DAY + game.key, { status: state, tries: game.guesses.length, guesses: game.guesses });
    if (state !== 'open') save(STATS, recordResult(load(STATS), game.key, state === 'won'));
    publish();
  }

  renderRow(r);
  renderControls();
  const result = score(game.code, game.guesses[r]);
  const lamps = [...rows[r].leds.children];
  lamps.forEach((led) => { led.className = ''; });
  const kinds = ledKinds(result);
  for (let i = 0; i < SLOTS; i++) {
    await wait(calm.matches ? 40 : 170);
    if (mine !== run) return;
    lamps[i].className = `${kinds[i]} pop`;
    audio.led(kinds[i]);
    if (kinds[i] !== 'miss') burst(lamps[i], kinds[i] === 'exact' ? '#22e4ff' : '#ffac1f', { count: 7, speed: 90, size: 4 });
  }
  await wait(calm.matches ? 80 : 260);
  if (mine !== run) return;
  game.busy = false;
  if (state === 'won') { audio.win(); $('flash').classList.add('on'); }
  if (state === 'lost') audio.lose();
  $('live').textContent = state === 'won' ? 'Code geknackt' : state === 'lost' ? `Nicht geknackt. Der Code war ${game.code.map((c) => COLORS[c].name).join(', ')}.` : `Versuch ${r + 1}: ${resultWords(result)}`;
  render();
  if (state === 'won') {
    popup($('title').parentElement, 'Geknackt!', '#22e4ff');
    secret.forEach((el, i) => burst(el, [COLORS[game.code[i]].hex, '#ffffff'], { count: 18, speed: 260 }));
    shake(document.querySelector('main'), 4);
  } else if (state === 'lost') shake(document.querySelector('main'), 8);
}

// ---------- Teilen ----------
let toastTimer;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2000);
}
function copyFallback(text) { // für ältere Browser und Seiten ohne HTTPS
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;opacity:0';
  document.body.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  area.remove();
  return ok;
}
async function share() {
  const text = shareText(puzzleNumber(game.key), game.code, game.guesses, currentStreak(load(STATS), game.key));
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = copyFallback(text); }
  toast(ok ? 'Ergebnis kopiert' : 'Kopieren nicht möglich');
}

// ---------- Tageswechsel ----------
function countdown() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const s = Math.max(0, Math.round((midnight - now) / 1000));
  const two = (n) => String(n).padStart(2, '0');
  $('countdown').textContent = `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
function newDay() {
  if (game.mode === 'daily' && !game.busy && game.key !== dateKey()) startDaily();
}
setInterval(() => { newDay(); if (!$('over').hidden) countdown(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) newDay(); });
window.addEventListener('pageshow', (e) => { if (e.persisted && game.mode === 'daily') startDaily(); });
window.addEventListener('storage', (e) => { if (e.key === DAY + game.key && game.mode === 'daily' && !game.busy) startDaily(); });

// ---------- Knöpfe ----------
$('delete').addEventListener('click', removeLast);
$('check').addEventListener('click', check);
$('share').addEventListener('click', share);
$('train').addEventListener('click', startTraining);
$('toDaily').addEventListener('click', startDaily);
$('unique').checked = unique;
$('unique').addEventListener('change', (e) => {
  unique = e.target.checked;
  save(UNIQUE, unique);
  startTraining(); // die Regel gilt ab einem neuen Code
  toast('Neuer Code');
});
document.querySelectorAll('[data-hub]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  location.replace('../gaming.html');
}));
const paintMute = () => {
  const muted = audio.isMuted();
  $('mute').textContent = muted ? '🔇' : '🔊';
  $('mute').setAttribute('aria-label', muted ? 'Ton einschalten' : 'Ton ausschalten');
};
$('mute').addEventListener('click', () => { audio.toggleMute(); paintMute(); });
$('help').addEventListener('click', () => $('rules').showModal());
$('rules').addEventListener('click', (e) => { if (e.target === $('rules') || e.target.closest('[data-close]')) $('rules').close(); });

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('rules').open) return;
  if (/^[1-6]$/.test(e.key)) put(Number(e.key) - 1);
  else if (e.key === 'Backspace') { e.preventDefault(); removeLast(); }
  // Enter auf einem fokussierten Knopf löst schon dessen Klick aus
  else if (e.key === 'Enter' && !e.target.closest('button, a, input')) check();
});

paintMute();
startDaily();
