// Ablauf: Menü, Lobby, Tisch. Verbindet Spielleitung oder Host-Leitung mit der Oberfläche.
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import '@fontsource/big-shoulders-display/latin-600';
import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/grenze-gotisch/latin-700';
import '@fontsource/crimson-text/latin-700';
import './style.css';
import './spielfeld.css';
import { MAX_PLAYERS, MIN_PLAYERS, fullRounds } from './gameEngine.js';
import { Host, cleanName } from './host.js';
import { cleanCode, createHost, joinHost, roomLink, wasGuest } from './network.js';
import { createSound } from './audio.js';
import { createUI, el } from './ui.js';

const GAME = 'wizard';
const PREFIX = 'WIZ';
const NAME_KEY = 'om_wizard_name';
const BOTS_KEY = 'om_wizard_botnamen';
const SAVE_KEY = 'om_wizard_host'; // nur für diesen Tab: Partie des Hosts übersteht ein Neuladen
const $ = (id) => document.getElementById(id);

const sound = createSound();
let host = null; // Spielleitung, wenn dieser Browser Host ist
let room = null; // Netzwerkraum als Host oder Gast
let code = '';
let lobby = null;

const session = {
  read() { try { return JSON.parse(sessionStorage.getItem(SAVE_KEY)); } catch { return null; } },
  write(d) { try { sessionStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch { /* privater Modus */ } },
  clear() { try { sessionStorage.removeItem(SAVE_KEY); } catch { /* privater Modus */ } },
};

const ui = createUI({
  sound,
  isHost: () => !!host,
  act(move) {
    if (!host) return room?.send(move);
    if (move.a === 'again') host.toLobby();
    else if (move.a === 'nudge') { if (host.game?.turn === move.seat) host.autoMove(); }
    else host.act(0, move);
  },
});

// ---------- Anzeige ----------
function show(screen) {
  document.body.dataset.screen = screen;
  for (const id of ['menu', 'lobby']) $(id).inert = screen !== id;
  $('table').inert = screen !== 'table';
  awake(screen === 'table');
}
let lock;
async function awake(on) {
  try {
    if (!on) { await lock?.release(); lock = null; } else if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen');
  } catch { /* nicht erlaubt oder nicht vorhanden */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.screen === 'table') awake(true); });

function net(text) {
  $('net').hidden = !text;
  $('net').textContent = text ?? '';
}
function notice(text) {
  $('notice').hidden = !text;
  $('notice').textContent = text ?? '';
}
function wait(text) {
  $('wait').hidden = !text;
  $('waitText').textContent = text ?? '';
}

function receive(msg) {
  if (msg.t === 'no') return ui.refuse(msg.text);
  if (msg.t === 'lobby') {
    if (document.body.dataset.screen === 'table') ui.reset();
    lobby = msg;
    drawLobby();
    show('lobby');
  } else if (msg.t === 'game') {
    if (document.body.dataset.screen !== 'table') show('table');
    ui.render(msg);
  }
}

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
  if ($('rename').returnValue !== 'ok' || !host) return;
  host.renameBot(renaming, $('botName').value);
  try { localStorage.setItem(BOTS_KEY, JSON.stringify(host.botNames)); } catch { /* privater Modus */ }
};
$('renameCancel').onclick = () => $('rename').close();

function drawLobby() {
  const { seats, me, options } = lobby;
  const boss = !!host, n = seats.length;
  $('share').hidden = !room;
  $('tableSetup').hidden = false;
  $('roomCode').textContent = code || `${PREFIX}-····`;
  $('copy').disabled = !code;
  $('seatHead').textContent = `Am Tisch: ${n} von ${MAX_PLAYERS}`;
  const rows = seats.map((s, i) => el('li', {},
    el('span', {}, s.name),
    el('small', {}, i === me ? (i ? 'du' : 'du, Host') : i === 0 ? 'Host' : s.bot ? 'Bot' : s.online ? '' : 'offline'),
    boss && s.bot ? button('✎', () => askBotName(host.seats[i]), `${s.name} umbenennen`) : null,
    boss && i ? button('Entfernen', () => host.removeSeat(i), `${s.name} entfernen`) : null));
  if (n < MAX_PLAYERS) {
    const free = MAX_PLAYERS - n;
    rows.push(el('li', { className: 'free' }, el('span', {}, free === 1 ? 'Noch ein Platz frei' : `Noch ${free} Plätze frei`), boss ? button('Bot dazu', () => host.addBot()) : null));
  }
  $('lobbySeats').replaceChildren(...rows);

  const full = n >= MIN_PLAYERS ? fullRounds(n) : null;
  $('options').disabled = !boss;
  $('rounds').replaceChildren(...[0, 8, 6].map((r) => {
    const b = el('button', { type: 'button', onclick: () => host?.setOption('rounds', r) },
      r ? `Schnell: ${r}` : full ? `Voll: ${full} Runden` : 'Volle Partie');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(options.rounds === r));
    return b;
  }));
  for (const box of document.querySelectorAll('[data-opt]')) box.checked = options[box.dataset.opt];
  $('start').hidden = !boss;
  $('start').disabled = n < MIN_PLAYERS;
  $('start').textContent = n < MIN_PLAYERS ? `Noch ${MIN_PLAYERS - n} ${MIN_PLAYERS - n === 1 ? 'Platz' : 'Plätze'} besetzen` : 'Spiel starten';
  wait(boss ? (room && !code ? 'Raum wird angelegt …' : '') : 'Der Host startet das Spiel.');
}
function button(text, onclick, label) {
  const b = el('button', { type: 'button', onclick: () => { sound.tap(); onclick(); } }, text);
  if (label) b.setAttribute('aria-label', label);
  return b;
}

// ---------- Host ----------
function openHost({ online, saved }) {
  notice('');
  code = '';
  const keep = (data) => session.write({ online, code, data });
  if (online) {
    room = createHost({
      game: GAME, prefix: PREFIX, maxGuests: MAX_PLAYERS - 1, code: saved?.code || undefined,
      accept: (id) => host.accept(id),
      emit(event, a, b) {
        if (!host) return;
        if (event === 'code') { code = a; net(''); host.update(); }
        else if (event === 'join') host.join(a, b);
        else if (event === 'msg') host.message(a, b);
        else if (event === 'down') host.connection(a, false);
        else if (event === 'up') host.connection(a, true);
        else if (event === 'leave') host.leave(a);
        else if (event === 'error' && !code) toMenu(a === 'unsupported' ? 'Dieser Browser kann keine Räume öffnen. Gegen Bots geht es trotzdem.' : 'Der Raum ließ sich nicht anlegen. Prüf deine Internetverbindung und versuch es nochmal.');
      },
    });
    if (saved?.code) code = saved.code;
  }
  let botNames = {};
  try { botNames = JSON.parse(localStorage.getItem(BOTS_KEY)) || {}; } catch { /* privater Modus */ }
  host = new Host({
    name: playerName(), saved: saved?.data, store: keep, local: receive, botNames,
    send: (id, m) => room?.send(id, m),
    kick: (id, ban) => room?.kick(id, ban),
  });
  host.update();
  if (!online && !saved) for (let i = 0; i < 3; i++) host.addBot();
}

// ---------- Gast ----------
const REFUSED = {
  full: 'Der Tisch ist schon voll.',
  running: 'Dort läuft schon eine Partie. Frag den Host, ob ihr danach zusammen neu startet.',
  kicked: 'Der Host hat dich vom Tisch genommen.',
  replaced: 'Du spielst jetzt in einem anderen Tab weiter.',
  network: 'Keine Verbindung. Prüf dein Internet und versuch es nochmal.',
  unsupported: 'Dieser Browser kann nicht online spielen.',
};
function openGuest(wanted) {
  notice('');
  code = wanted;
  lobby = null;
  room = joinHost({
    game: GAME, prefix: PREFIX, code: wanted, hello: { name: playerName() },
    emit(event, a) {
      if (event === 'join') { net(''); history.replaceState(null, '', roomLink(wanted)); }
      else if (event === 'msg') receive(a);
      else if (event === 'up') net('');
      else if (event === 'down') net('Verbindung wird wiederhergestellt …');
      else if (event === 'searching' && !lobby && document.body.dataset.screen === 'lobby') wait(`Raum ${wanted} antwortet noch nicht. Stimmt der Code? Ich versuche es weiter.`);
      else if (event === 'left') toMenu('Der Host hat den Tisch geschlossen.');
      else if (event === 'error') toMenu(REFUSED[a] ?? 'Beitreten hat nicht geklappt.');
    },
  });
  $('roomCode').textContent = wanted;
  $('share').hidden = true;
  $('tableSetup').hidden = true;
  wait(`Verbinde mit ${wanted} …`);
  show('lobby');
}

function toMenu(text = '') {
  host?.close();
  room?.close();
  host = room = lobby = null;
  code = '';
  session.clear();
  if (location.search) history.replaceState(null, '', location.pathname);
  net('');
  ui.reset();
  notice(text);
  show('menu');
}

// ---------- Bedienung ----------
function playerName() {
  const name = cleanName($('name').value);
  try { if (name) localStorage.setItem(NAME_KEY, name); } catch { /* privater Modus */ }
  return name;
}
/** Online braucht es einen Namen, damit man sich am Tisch erkennt. */
function named() {
  if (playerName()) return true;
  notice('Trag zuerst deinen Namen ein.');
  $('name').focus();
  return false;
}
$('create').onclick = () => { if (named()) openHost({ online: true }); };
$('solo').onclick = () => openHost({ online: false });
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const wanted = cleanCode($('code').value, PREFIX);
  if (!wanted) { notice(`Ein Raumcode sieht so aus: ${PREFIX}-4829.`); $('code').focus(); return; }
  if (named()) openGuest(wanted);
};
$('start').onclick = () => host?.start();
$('cancel').onclick = () => toMenu();
for (const box of document.querySelectorAll('[data-opt]')) box.onchange = () => host?.setOption(box.dataset.opt, box.checked);

$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(roomLink(code)); } catch {
    const t = el('textarea', { value: roomLink(code) });
    document.body.append(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
  $('copy').textContent = 'Kopiert';
  setTimeout(() => { $('copy').textContent = 'Link kopieren'; }, 1600);
};
if (navigator.share && matchMedia('(pointer: coarse)').matches) $('native').hidden = false;
$('native').onclick = () => navigator.share({ title: 'Obsidian Wizard', text: `Komm an den Tisch, Raum ${code}`, url: roomLink(code) }).catch(() => {});

let sure;
function askLeave(on) {
  clearTimeout(sure);
  const b = $('leave'), text = !on ? 'Verlassen' : host && room ? 'Für alle beenden?' : 'Wirklich?';
  b.classList.toggle('sure', on);
  b.querySelector('span').textContent = text;
  b.setAttribute('aria-label', text);
  if (on) sure = setTimeout(() => askLeave(false), 3000);
}
$('leave').onclick = () => {
  const leaving = $('leave').classList.contains('sure');
  askLeave(!leaving);
  if (leaving) toMenu();
};

function drawMute() {
  $('mute').innerHTML = `<svg viewBox="0 0 20 20"><path d="M3.500 8v4H6l4 3.500v-11L6 8z"/>${sound.muted ? '<path d="M13 8l4 4M17 8l-4 4"/>' : '<path d="M13 7.500q2 2.500 0 5M15.500 5.500q3.500 4.500 0 9"/>'}</svg>`;
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton an' : 'Ton aus');
}
$('mute').onclick = () => { sound.toggle(); drawMute(); };
addEventListener('keydown', (e) => {
  if (!e.target.matches('input') && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm') $('mute').click();
});
drawMute();

// ---------- Start ----------
try { $('name').value = localStorage.getItem(NAME_KEY) ?? ''; } catch { /* privater Modus */ }
const invited = cleanCode(new URLSearchParams(location.search).get('join'), PREFIX);
const saved = session.read();
show('menu');
if (saved?.data && (!saved.online || saved.code)) openHost({ online: saved.online, saved });
else if (invited) {
  $('code').value = invited;
  if (wasGuest(GAME, invited) && $('name').value) openGuest(invited);
  else {
    $('joinForm').parentElement.prepend($('joinForm'));
    $('join').classList.add('primary');
    $('create').classList.remove('primary');
    notice(`Du bist eingeladen an den Tisch ${invited}.`);
    $('name').focus();
  }
}
