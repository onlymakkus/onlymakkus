import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import '@fontsource/ibm-plex-mono/latin-600';
import './style.css';
import { cleanCode, createHost, joinHost, roomLink, wasGuest } from './network.js';
import { HOST, MAX_PLAYERS, Table } from './game.js';
import { createSound } from './audio.js';
import { twice, UI } from './ui.js';

const $ = (id) => document.getElementById(id);
const { body } = document;
const GAME = 'imposter', PREFIX = 'IMP';
const NAME = 'om_imposter_name', SAVED = 'om_imposter_tisch', PREFS = 'om_imposter_regeln', DEVICE = 'om_imposter_geraet';
const KEEP = 60 * 60000; // so lange lässt sich ein Raum nach dem Neuladen fortsetzen

const store = {
  get(area, key) { try { return JSON.parse(area().getItem(key)); } catch { return null; } },
  set(area, key, value) { try { area().setItem(key, JSON.stringify(value)); } catch { /* privater Modus */ } },
  drop(area, key) { try { area().removeItem(key); } catch { /* privater Modus */ } },
};
const local = () => localStorage, tab = () => sessionStorage;
const digits = (code) => code.slice(-4); // im Netz „IMP-4829“, angezeigt „4829“

const sound = createSound();
let table = null; // nur beim Host
let room = null;  // Netzwerk, bei Host und Gast
let state = null; // letzter Stand vom Host

const host = Object.fromEntries(
  ['setOption', 'start', 'talk', 'vote', 'toggleTimer', 'stopTimer', 'closeVote', 'proceed', 'skipGuess', 'toLobby']
    .map((name) => [name, (...a) => table?.[name](...a)]),
);
const ui = new UI({
  sound, host,
  act: (msg) => (table ? table.action(HOST, msg) : room?.send(msg)),
  kick(i) {
    const { id } = table.seats[i];
    room?.kick(id);
    table.leave(id);
  },
});

/** Kennung dieses Handys. Wer den QR-Code nach einem Abbruch neu scannt, bekommt seinen Platz zurück. */
function device() {
  let id = store.get(local, DEVICE);
  if (typeof id !== 'string') {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    store.set(local, DEVICE, id);
  }
  return id;
}

// ---------- Ablauf ----------
function receive(msg) {
  state = msg;
  ui.render(msg, !!table);
}
function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}
function banner(text) {
  $('banner').textContent = text;
  $('banner').hidden = !text;
}
const myName = () => $('name').value.trim();
const showRoom = (code, ready) => ui.room({ code: digits(code), link: roomLink(digits(code)), ready });

// Ohne das geht das Handy während der Diskussion aus und die Verbindung ist weg.
let lock = null;
async function stayAwake() {
  if (!room || document.hidden || (lock && !lock.released)) return;
  try {
    lock = await navigator.wakeLock?.request('screen') ?? null;
    if (!room) lock?.release();
  } catch { /* Akkusparmodus */ }
}
document.addEventListener('visibilitychange', stayAwake);

function openTable(saved) {
  let code = saved?.code ?? '';
  const save = (data) => {
    store.set(tab, SAVED, { at: Date.now(), code, data });
    store.set(local, PREFS, { options: data.options, used: data.used });
  };
  state = null;
  room = createHost({
    game: GAME, prefix: PREFIX, code: saved?.code,
    // Das Limit zieht der Tisch. Hier zählen auch Leitungen mit, die gerade ersetzt werden.
    maxGuests: MAX_PLAYERS * 2,
    accept: (id, hello) => table.accept(id, hello),
    emit(type, id, data) {
      if (type === 'code') {
        code = id;
        showRoom(code, true);
        table.publish();
      } else if (type === 'join') {
        const old = table.join(id, data);
        if (old) room.kick(old, false);
      } else if (type === 'msg') table.action(id, data);
      else if (type === 'down') table.setOnline(id, false);
      else if (type === 'up') table.setOnline(id, true);
      else if (type === 'leave') table.leave(id);
      else if (type === 'error') {
        quit();
        notice(id === 'unsupported' ? 'Dieser Browser kann keine Räume öffnen.' : REFUSED.network);
      }
    },
  });
  showRoom(room.code, false);
  table = new Table({
    name: myName() || 'Host', ...store.get(local, PREFS), save, restore: saved?.data,
    send: (id, msg) => (id === HOST ? receive(msg) : room?.send(id, msg)),
  });
  stayAwake();
}

const REFUSED = {
  full: 'Der Raum ist voll, mehr als zwölf passen nicht rein.',
  kicked: 'Der Host hat dich aus dem Raum entfernt.',
  replaced: 'Du spielst in einem anderen Tab weiter.',
  network: 'Keine Verbindung zum Netz. Prüf dein Internet und versuch es noch einmal.',
  unsupported: 'Dieser Browser kann keinem Raum beitreten.',
};
function enter(code) {
  notice('');
  state = null;
  ui.waiting('Verbinde …', `Raum ${digits(code)}`);
  showRoom(code, true);
  // Neuladen führt so zurück in den Raum.
  history.replaceState(null, '', roomLink(digits(code)));
  room = joinHost({
    game: GAME, prefix: PREFIX, code, hello: { name: myName(), device: device() },
    emit(type, data) {
      if (type === 'msg') receive(data);
      else if (type === 'join' || type === 'up') banner('');
      else if (type === 'down') banner('Verbindung unterbrochen, wird wiederhergestellt …');
      else if (type === 'searching' && !state) ui.waiting('Noch keine Antwort', `Stimmt der Code ${digits(code)}, und ist der Host noch da?`);
      else if (type === 'left') { quit(); notice('Der Host hat den Raum geschlossen.'); }
      else if (type === 'error') { quit(); notice(REFUSED[data] ?? 'Beitritt nicht möglich.'); }
    },
  });
  stayAwake();
}

function quit() {
  const old = room;
  room = null;
  old?.close();
  table?.close();
  table = null;
  state = null;
  lock?.release().catch(() => {});
  lock = null;
  store.drop(tab, SAVED);
  if (location.search) history.replaceState(null, '', location.pathname);
  banner('');
  ui.reset();
  invite('');
  ui.screen('menu');
}

// ---------- Start ----------
let invited = '';
/** Kommt jemand über den QR-Code, bleibt nur der Name und ein Knopf. */
function invite(code) {
  invited = code;
  $('go').textContent = code ? `Raum ${digits(code)} beitreten` : 'Raum erstellen';
  $('join').hidden = !!code;
  $('own').hidden = !code;
}
function remember() {
  store.set(local, NAME, myName());
  notice('');
}
function named() {
  if (myName()) return true;
  notice('Trag zuerst deinen Namen ein.');
  $('name').focus();
  return false;
}
function joinByCode() {
  if (!named()) return;
  const code = cleanCode($('code').value, PREFIX);
  if (!code) {
    notice('Der Raumcode hat vier Ziffern.');
    return $('code').focus();
  }
  remember();
  enter(code);
}
$('entry').onsubmit = (e) => {
  e.preventDefault();
  if (document.activeElement === $('code')) return joinByCode();
  if (!named()) return;
  remember();
  if (invited) enter(invited);
  else openTable();
};
$('joinGo').onclick = joinByCode;
$('own').onclick = () => { history.replaceState(null, '', location.pathname); invite(''); };

$('copy').onclick = async () => {
  const url = roomLink(digits(room.code)), b = $('copy');
  try {
    await navigator.clipboard.writeText(url);
    b.textContent = 'Kopiert';
    setTimeout(() => { b.textContent = 'Link kopieren'; }, 1800);
  } catch { prompt('Link zum Kopieren:', url); }
};
$('share').onclick = () => navigator.share({ title: 'Obsidian Imposter', text: `Spiel mit, Raum ${digits(room.code)}:`, url: roomLink(digits(room.code)) }).catch(() => {});
twice($('leave'), 'Wirklich?', quit, () => !!state);

const ICON = (on) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3.500v-11L6 8z" fill="currentColor"/>${on ? '<path d="M13 7.500a3.600 3.600 0 0 1 0 5M15.300 5.200a6.800 6.800 0 0 1 0 9.600"/>' : '<path d="m13.200 8 4 4m0-4-4 4"/>'}</svg>`;
function paintMute() {
  $('mute').innerHTML = ICON(!sound.muted);
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
}
$('mute').onclick = () => { sound.toggle(); paintMute(); };
paintMute();

const profile = store.get(local, 'om_profile_session');
$('name').value = String(store.get(local, NAME) || profile?.displayName || profile?.name || '').slice(0, 14);

const code = cleanCode(new URLSearchParams(location.search).get('join'), PREFIX);
const saved = store.get(tab, SAVED);
if (saved?.code && Date.now() - saved.at < KEEP && !(code && code !== saved.code)) openTable(saved);
else if (code && wasGuest(GAME, code)) enter(code);
else {
  invite(code);
  body.dataset.mood = 'both';
}
