import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import '@fontsource/ibm-plex-mono/latin-500';
import '@fontsource/ibm-plex-mono/latin-600';
import './style.css';
import { MAX_PLAYERS } from './gameEngine.js';
import { HOST, Table } from './host.js';
import { cleanCode, createHost, joinHost, roomLink, wasGuest } from './network.js';
import { createSound } from './audio.js';
import { TableUI } from './ui.js';
import { face } from './cards.js';

const $ = (id) => document.getElementById(id);
const { body } = document;
const GAME = 'uno', PREFIX = 'UNO';
const NAME = 'om_uno_name', SAVED = 'om_uno_tisch', BOTS = 'om_uno_botnamen';
const KEEP = 20 * 60000; // so lange lässt sich ein Tisch nach dem Neuladen fortsetzen
const TITLE = document.title;

const store = {
  get(area, key) { try { return area().getItem(key); } catch { return null; } },
  set(area, key, value) { try { area().setItem(key, value); } catch { /* privater Modus */ } },
  drop(area, key) { try { area().removeItem(key); } catch { /* privater Modus */ } },
};
const local = () => localStorage, tab = () => sessionStorage;

const sound = createSound();
let table = null; // nur beim Host
let room = null;  // Netzwerk, bei Host und Gast
let state = null; // letzte Nachricht vom Host
let link = '';

const ui = new TableUI({ sound, action: (a) => (table ? table.action(HOST, a) : room?.send(a)), shown });

// ---------- Ablauf ----------
function show(screen) {
  body.dataset.screen = screen;
  if (screen !== 'game') {
    ui.reset();
    $('result').hidden = true;
    document.title = TITLE;
  }
}
function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}
function banner(text) {
  $('banner').textContent = text;
  $('banner').hidden = !text;
}

/** Nachricht vom Tisch, beim Host direkt, beim Gast über das Netz */
function receive(msg) {
  const before = state;
  state = msg;
  if (msg.t === 'game') {
    if (body.dataset.screen !== 'game') show('game');
    if (msg.phase === 'game') $('result').hidden = true;
    ui.push(msg);
  } else {
    show('lobby');
    paintLobby(msg);
    if (before && msg.seats.length > before.seats.length) sound.join();
  }
}

/** Die Darstellung hat einen Stand fertig abgespielt. */
function shown(msg) {
  if (msg !== state) return;
  const mine = msg.phase === 'game' && msg.view.turn === msg.you;
  document.title = mine ? 'Du bist dran! — Obsidian Uno' : TITLE;
  if (msg.phase === 'over') {
    if ($('result').hidden) {
      const won = msg.view.winner === msg.you;
      if (won) ui.shards();
      sound[won ? 'win' : 'lose']();
      setTimeout(() => { if (state?.phase === 'over') paintResult(state, true); }, won ? 900 : 700);
    } else paintResult(msg);
  }
}

const myName = () => $('name').value.trim();
function rememberName() {
  store.set(local, NAME, myName());
  notice('');
}

function openTable({ online, name, saved }) {
  // Der Tisch meldet sich schon beim Anlegen, dann muss das Netz noch nicht stehen.
  const send = (id, msg) => (id === HOST ? receive(msg) : room?.send(id, msg));
  let code = saved?.code ?? '';
  const save = (json) => store.set(tab, SAVED, JSON.stringify({ at: Date.now(), code, online, json }));
  link = '';
  state = null;
  if (online) {
    room = createHost({
      game: GAME, prefix: PREFIX, maxGuests: MAX_PLAYERS - 1, code: saved?.code,
      accept: (id, hello) => table.accept(id, hello),
      emit(type, id, data) {
        if (type === 'code') {
          code = id;
          link = roomLink(id);
          if (state?.t === 'lobby') paintLobby(state);
          table.publish();
        } else if (type === 'join') table.join(id, data);
        else if (type === 'msg') table.action(id, data);
        else if (type === 'down') table.setOnline(id, false);
        else if (type === 'up') table.setOnline(id, true);
        else if (type === 'leave') table.leave(id);
        else if (type === 'error') {
          quit();
          notice(id === 'unsupported' ? 'Dieser Browser kann keine Räume öffnen. Allein gegen Bots geht trotzdem.' : 'Keine Verbindung zum Netz. Prüf dein Internet und versuch es noch einmal.');
        }
      },
    });
  }
  let botNames = {};
  try { botNames = JSON.parse(store.get(local, BOTS)) || {}; } catch { /* kaputter Eintrag */ }
  table = new Table({ name, send, save, botNames, restore: saved && JSON.parse(saved.json) });
  if (!online && !saved) for (let i = 0; i < 3; i++) table.addBot();
}

const REFUSED = {
  full: 'Der Raum ist voll.',
  kicked: 'Der Host hat dich aus dem Raum entfernt.',
  replaced: 'Du spielst in einem anderen Tab weiter.',
  network: 'Keine Verbindung zum Netz. Prüf dein Internet und versuch es noch einmal.',
  unsupported: 'Dieser Browser kann keinem Raum beitreten.',
};
function enter(code) {
  notice('');
  state = null;
  show('lobby');
  paintLobby({ seats: [], options: {}, connecting: code });
  room = joinHost({
    game: GAME, prefix: PREFIX, code, hello: { name: myName() },
    emit(type, data) {
      if (type === 'msg') receive(data);
      else if (type === 'join' || type === 'up') banner('');
      else if (type === 'down') banner('Verbindung wird wiederhergestellt …');
      else if (type === 'searching' && !state) $('waitText').textContent = `Raum ${code} antwortet noch nicht. Stimmt der Code, und ist der Host noch da?`;
      else if (type === 'left') { quit(); notice('Der Host hat den Raum geschlossen.'); }
      else if (type === 'error') { quit(); notice(REFUSED[data] ?? 'Beitritt nicht möglich.'); }
    },
  });
}

function quit() {
  const old = room;
  room = null;
  old?.close();
  table?.close();
  table = null;
  state = null;
  store.drop(tab, SAVED);
  if (location.search) history.replaceState(null, '', location.pathname);
  $('invited').hidden = true;
  $('create').classList.add('primary');
  banner('');
  show('menu');
}

// ---------- Lobby ----------
// Eigenes Fenster statt Eingabe in der Liste: die Liste wird jederzeit neu gezeichnet.
let renaming = null;
function askBotName({ id, name }) {
  renaming = id;
  $('botName').value = name;
  $('rename').returnValue = '';
  $('rename').showModal();
  $('botName').select();
}
$('rename').onclose = () => {
  if ($('rename').returnValue !== 'ok' || !table) return;
  table.renameBot(renaming, $('botName').value);
  store.set(local, BOTS, JSON.stringify(table.botNames));
};
$('renameCancel').onclick = () => $('rename').close();

function paintLobby(msg) {
  const host = !!table, online = !!room, { connecting } = msg;
  $('room').hidden = !online || !!connecting;
  $('roomCode').textContent = host ? (link ? room.code : 'Moment …') : room?.code ?? '';
  $('shareRow').hidden = !host && !online;
  $('copy').disabled = host && !link;
  $('share').hidden = !navigator.share || (host && !link);
  $('seatsHead').parentElement.hidden = !!connecting;
  $('seatsHead').textContent = `Am Tisch: ${msg.seats.length} von ${MAX_PLAYERS}`;
  const rows = msg.seats.map((seat, i) => {
    const li = document.createElement('li');
    const name = document.createElement('span'), tag = document.createElement('small');
    name.textContent = seat.name;
    tag.textContent = [i === msg.you && 'du', seat.kind === 'host' && 'Host', seat.kind === 'bot' && 'KI', !seat.online && 'offline', seat.wins && `${seat.wins} ${seat.wins === 1 ? 'Sieg' : 'Siege'}`].filter(Boolean).join(' · ');
    li.className = seat.kind;
    li.append(name, tag);
    if (host && seat.kind === 'bot') {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = '✎';
      b.setAttribute('aria-label', `${seat.name} umbenennen`);
      b.onclick = () => askBotName(table.seats[i]);
      li.append(b);
    }
    if (host && seat.kind !== 'host') {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = '×';
      b.setAttribute('aria-label', `${seat.name} entfernen`);
      b.onclick = () => {
        const { id, kind } = table.seats[i];
        if (kind === 'guest') room.kick(id);
        table.leave(id);
      };
      li.append(b);
    }
    return li;
  });
  for (let i = msg.seats.length; i < MAX_PLAYERS && !connecting; i++) {
    const li = document.createElement('li');
    li.className = 'free';
    if (host) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = '+ Bot dazusetzen';
      b.onclick = () => table.addBot();
      li.append(b);
    } else li.textContent = 'frei';
    rows.push(li);
  }
  $('seats').replaceChildren(...rows);
  $('options').hidden = !!connecting;
  $('options').disabled = !host;
  for (const box of document.querySelectorAll('[data-opt]')) {
    const value = msg.options[box.dataset.opt];
    box.checked = box.dataset.opt === 'uno' ? value === 'auto' : !!value;
  }
  $('start').hidden = !host;
  $('start').disabled = msg.seats.length < 2;
  $('start').textContent = msg.seats.length < 2 ? 'Mindestens zwei Spieler nötig' : 'Runde starten';
  $('wait').hidden = host;
  $('waitText').textContent = connecting ? `Verbinde mit Raum ${connecting} …`
    : msg.t === 'wait' ? 'Die Runde läuft schon. Bei der nächsten bist du dabei.' : 'Der Host startet die Runde.';
}
for (const box of document.querySelectorAll('[data-opt]')) {
  box.onchange = () => table?.setOption(box.dataset.opt, box.dataset.opt === 'uno' ? (box.checked ? 'auto' : 'catch') : box.checked);
}
$('start').onclick = () => table?.start();

// ---------- Ergebnis ----------
function paintResult(msg, focus) {
  const { view, seats, you, gain } = msg, won = view.winner === you;
  const best = seats[view.winner];
  $('resultTitle').textContent = won ? 'Gewonnen' : `${best.name} gewinnt`;
  $('resultText').textContent = `${gain} Punkte aus den Karten der anderen${msg.waiting.length ? `. Gleich dabei: ${msg.waiting.join(', ')}` : ''}`;
  $('resultRows').replaceChildren(...seats
    .map((s, i) => ({ ...s, i }))
    .sort((a, b) => b.points - a.points || view.counts[a.i] - view.counts[b.i])
    .map((s) => {
      const tr = document.createElement('tr');
      if (s.i === you) tr.className = 'you';
      for (const [j, value] of [s.name, view.counts[s.i], s.wins, s.points].entries()) {
        const cell = document.createElement(j ? 'td' : 'th');
        cell.textContent = value;
        tr.append(cell);
      }
      return tr;
    }));
  $('resultHost').hidden = !table;
  $('resultWait').hidden = !!table;
  $('result').hidden = false;
  $('result').dataset.won = won;
  if (focus) $('result').firstElementChild.focus({ preventScroll: true });
}
$('again').onclick = () => table?.start();
$('toLobby').onclick = () => table?.toLobby();

// ---------- Menü ----------
$('create').onclick = () => { rememberName(); openTable({ online: true, name: myName() || 'Host' }); };
$('solo').onclick = () => { rememberName(); openTable({ online: false, name: myName() || 'Du' }); };
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const code = cleanCode($('code').value, PREFIX);
  if (!code) return notice('Der Raumcode hat vier Ziffern, zum Beispiel UNO-4829.');
  rememberName();
  enter(code);
};
$('copy').onclick = async () => {
  const url = roomLink(room.code), b = $('copy');
  try {
    await navigator.clipboard.writeText(url);
    b.textContent = 'Kopiert';
    setTimeout(() => { b.textContent = 'Link kopieren'; }, 1800);
  } catch { prompt('Link zum Kopieren:', url); }
};
$('share').onclick = () => navigator.share({ title: 'Obsidian Uno', text: `Spiel mit, Raum ${room.code}:`, url: roomLink(room.code) }).catch(() => {});

// Verlassen erst beim zweiten Tippen
$('leave').onclick = (e) => {
  const b = e.currentTarget;
  if (body.dataset.screen !== 'game' || b.classList.contains('sure')) {
    b.classList.remove('sure');
    b.textContent = 'Verlassen';
    return quit();
  }
  b.classList.add('sure');
  b.textContent = 'Wirklich?';
  setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Verlassen'; }, 2500);
};

const ICON = (on) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3.5v-11L6 8z" fill="currentColor"/>${on ? '<path d="M13 7.5a3.6 3.6 0 0 1 0 5M15.3 5.2a6.8 6.8 0 0 1 0 9.6"/>' : '<path d="m13.2 8 4 4m0-4-4 4"/>'}</svg>`;
function paintMute() {
  $('mute').innerHTML = ICON(!sound.muted);
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
}
$('mute').onclick = () => { sound.toggle(); paintMute(); };
paintMute();

addEventListener('keydown', (e) => {
  if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'm') $('mute').click();
  else if (body.dataset.screen === 'game') ui.key(k);
});

// Kartenfächer und wanderndes Tischlicht im Menü
$('show').innerHTML = [['b', '7'], ['g', 'rev'], [null, '+4'], ['y', '+2'], ['r', 'skip']]
  .map(([c, v], i) => `<div class="card" ${c ? `data-c="${c}"` : ''} style="--a:${(i - 2) * 15}deg;animation-delay:${i * 70}ms">${face({ c, v })}</div>`).join('');
let light = 0;
setInterval(() => { if (body.dataset.screen !== 'game' && !document.hidden) $('game').dataset.c = 'bgyr'[++light % 4]; }, 4500);

// ---------- Start ----------
function profileName() {
  try { const s = JSON.parse(localStorage.getItem('om_profile_session') || 'null'); return s?.displayName || s?.name || ''; } catch { return ''; }
}
$('name').value = (store.get(local, NAME) || profileName()).slice(0, 14);

const invited = cleanCode(new URLSearchParams(location.search).get('join'), PREFIX);
let saved = null;
try { saved = JSON.parse(store.get(tab, SAVED)); } catch { /* unlesbar */ }
if (saved && Date.now() - saved.at < KEEP && (!saved.online || saved.code) && !(invited && invited !== saved.code)) {
  openTable({ online: saved.online, saved });
} else if (invited && wasGuest(GAME, invited)) {
  enter(invited);
} else if (invited) {
  $('invited').hidden = false;
  $('create').classList.remove('primary');
  $('accept').textContent = `Raum ${invited} beitreten`;
  $('accept').onclick = () => { rememberName(); enter(invited); };
  if (!$('name').value) $('name').focus();
}
