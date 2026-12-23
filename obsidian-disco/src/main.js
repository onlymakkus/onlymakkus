import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import '@fontsource/ibm-plex-mono/latin-600';
import './style.css';
import { cleanCode, createHost, joinHost, roomLink, wasGuest } from './network.js';
import { category, cleanName, HOST, MAX_PLAYERS, Table, WHEELS } from './game.js';
import { lookup, parseCode } from './cards.js';
import { Scanner } from './scanner.js';
import * as spotify from './spotify.js';
import { createSound } from './audio.js';
import { $, el, UI } from './ui.js';

const { body } = document;
const GAME = 'disco', PREFIX = 'DSC';
const NAME = 'om_disco_name', SAVED = 'om_disco_tisch', PREFS = 'om_disco_regeln', DEVICE = 'om_disco_geraet';
const KEEP = 6 * 60 * 60000; // so lange lässt sich ein Abend nach dem Neuladen fortsetzen

const store = {
  get(area, key) { try { return JSON.parse(area().getItem(key)); } catch { return null; } },
  set(area, key, value) { try { area().setItem(key, JSON.stringify(value)); } catch { /* privater Modus */ } },
  drop(area, key) { try { area().removeItem(key); } catch { /* privater Modus */ } },
};
const local = () => localStorage, tab = () => sessionStorage;
const digits = (code) => code.slice(-4); // im Netz „DSC-4829“, angezeigt „4829“

const sound = createSound();
const scanner = new Scanner('reader');
let table = null;    // nur bei der Spielleitung
let room = null;     // Netzwerk, bei der Spielleitung erst nach „Raum öffnen“
let roomCode = '';
let state = null;
let prefs = store.get(local, PREFS) ?? {};

const ui = new UI({
  sound,
  act: (msg) => (table ? table.action(HOST, msg) : room?.send(msg)),
  host: {
    release() { table.release(); if (table.running || table.timer.done) music.resume(); },
    judge: (ok) => table.judge(ok),
    addToken: (n, by) => table.addToken(n, by),
    kick(n) {
      const { id } = table.players[n];
      room?.kick(id);
      table.leave(id);
    },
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

function notice(s) { $('notice').textContent = s; $('notice').hidden = !s; }
function banner(s) { $('banner').textContent = s; $('banner').hidden = !s; }

let lock = null;
async function stayAwake() {
  if (!(table || room) || document.hidden || (lock && !lock.released)) return;
  try {
    lock = await navigator.wakeLock?.request('screen') ?? null;
    if (!(table || room)) lock?.release();
  } catch { /* Akkusparmodus */ }
}
document.addEventListener('visibilitychange', stayAwake);

function receive(view) {
  const before = state;
  state = view;
  ui.render(view);
  if (view.host) {
    ui.crew(view);
    paintPeople();
    // Jemand hat gebuzzert: Musik aus, damit man die Antwort hört.
    if (view.buzz.holder >= 0 && !(before?.buzz.holder >= 0) && view.options.stopOnBuzz) music.pause();
  }
}

// ---------- Musik ----------
const TROUBLE = {
  auth: ['Spotify-Login abgelaufen', 'Verbinden', () => openSettings(true)],
  premium: ['Fernsteuern geht nur mit Spotify Premium'],
  forbidden: ['Dieses Konto ist für deine Client-ID nicht freigeschaltet. Trag es im Dashboard unter „User Management“ ein.'],
  device: ['Kein Spotify-Gerät gefunden. Öffne Spotify kurz auf dem Handy oder der Box.', 'Nochmal', () => music.start()],
  choose: ['Auf welchem Gerät soll die Musik laufen?', 'Auswählen', () => openSettings(true)],
  rate: ['Spotify braucht kurz Pause. Gleich nochmal versuchen.', 'Nochmal', () => music.start()],
  network: ['Spotify ist nicht erreichbar', 'Nochmal', () => music.start()],
  server: ['Bei Spotify klemmt es gerade', 'Nochmal', () => music.start()],
  notfound: ['Diesen Song finde ich bei Spotify nicht'],
};
const music = {
  job: 0,
  playing: false,
  started: false,
  show(m) {
    const song = table?.song;
    ui.setMusic({ extern: !!(song?.track || song?.title), youtube: !!song?.youtube && !this.playing, ...m });
  },
  trouble(e) {
    this.playing = false;
    const [text, button, go] = TROUBLE[e.kind] ?? TROUBLE.server;
    if (!e.kind) console.error(e);
    this.show({ state: 'error', text, button, do: go });
  },
  /** Song der aktuellen Karte suchen und starten */
  async start() {
    const job = ++this.job, { song } = table;
    this.playing = this.started = false;
    if (song.failed) return this.show({ state: 'error', text: 'Die Kartenliste lädt nicht. Prüf dein Internet.', button: 'Nochmal', do: () => take(song.failed) });
    if (song.unknown) return this.show({ state: 'off', text: 'Diese Karte kenne ich nicht. Rad und Timer laufen trotzdem.' });
    if (!spotify.loggedIn()) return this.show({ state: 'off', text: 'Spotify ist nicht verbunden', button: 'Verbinden', do: () => openSettings(true) });
    this.show({ state: 'loading', text: 'Song wird gestartet …' });
    try {
      const full = await spotify.resolve(song);
      if (job !== this.job || !table) return;
      Object.assign(song, full);
      table.save();
      if (table.phase === 'solution') table.publish(); // schon aufgelöst: Angaben nachreichen
      const where = await spotify.play(full.track);
      if (job !== this.job || !table) return;
      this.playing = this.started = true;
      this.where = where;
      this.show({ state: 'playing', text: `Läuft auf ${where}` });
      if (table.options.mode === 'classic' && table.phase === 'ready') table.start();
    } catch (e) {
      if (job === this.job && table) this.trouble(e);
    }
  },
  async set(on) {
    if (!this.started || this.playing === on) return;
    const { job } = this;
    this.playing = on;
    this.show({ state: on ? 'playing' : 'paused', text: on ? `Läuft auf ${this.where}` : 'Musik angehalten' });
    try { await (on ? spotify.resume() : spotify.pause()); } catch (e) {
      // 403 heißt hier meist nur: war schon an oder aus.
      if (job === this.job && table && e.kind !== 'forbidden') this.trouble(e);
    }
  },
  pause() { return this.set(false); },
  resume() { return this.set(true); },
  stop() { this.pause(); this.job++; this.started = false; },
};

function openExternal(url) {
  // Nicht als Link im Dokument: Dort stünde der Titel für alle lesbar.
  const a = el('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
}
$('extern').onclick = () => {
  const { track, title, artist } = table.song;
  openExternal(track ? `https://open.spotify.com/track/${track}` : `https://open.spotify.com/search/${encodeURIComponent(`${title} ${artist}`)}`);
};
$('extern2').onclick = () => openExternal(`https://www.youtube.com/watch?v=${table.song.youtube}`);

// ---------- Scannen ----------
const CAMERA = {
  denied: 'Die Kamera ist gesperrt. Erlaub sie in den Einstellungen des Browsers oder füg unten den Link ein.',
  none: 'Keine Kamera gefunden. Du kannst unten den Link der Karte einfügen.',
  insecure: 'Die Kamera geht nur über https. Du kannst unten den Link der Karte einfügen.',
  failed: 'Die Kamera startet nicht. Schließ andere Apps, die sie benutzen, und versuch es nochmal.',
};
const AIM = 'QR-Code der Karte ins Feld halten';
const camText = (s) => { $('camText').textContent = s; };
let lastWrong = '', wrongTimer;
function scan() {
  if ($('camera').open) return;
  camText('Kamera startet …');
  $('manualText').value = '';
  $('camera').showModal();
  scanner.open(gotCode).then(() => { if ($('camera').open) camText(AIM); }, (e) => camText(CAMERA[e.message] ?? CAMERA.failed));
}
/** true = passt, die Kamera geht aus */
function gotCode(text) {
  const code = parseCode(text);
  if (!code) {
    if (text !== lastWrong) sound.deny();
    lastWrong = text;
    camText('Das ist keine Hitster-Karte und kein Spotify-Song.');
    clearTimeout(wrongTimer);
    wrongTimer = setTimeout(() => { lastWrong = ''; if ($('camera').open) camText(AIM); }, 2500);
    return false;
  }
  sound.scan();
  navigator.vibrate?.(30);
  $('camera').close();
  take(code);
  return true;
}
async function take(code) {
  let song;
  try { song = await lookup(code); } catch { song = { failed: code }; }
  if (!table) return;
  table.scan(song);
  music.start();
}
$('camera').onclose = () => { clearTimeout(wrongTimer); scanner.close(); };
$('camClose').onclick = () => $('camera').close();
$('manual').onsubmit = (e) => { e.preventDefault(); gotCode($('manualText').value); };

// ---------- Bedienung der Runde ----------
function begin() {
  table.start();
  if (table.options.mode === 'classic') music.resume();
}
function reveal() {
  table.reveal();
  if (table.options.stopOnReveal) music.pause();
}
function togglePause() {
  if (table.running) { table.pause(); music.pause(); } else { table.resume(); music.resume(); }
}
$('main').onclick = () => {
  if (ui.spinning) return;
  if (table.phase === 'ready') begin();
  else if (table.phase === 'round') reveal();
  else scan();
};
$('stage').onclick = () => {
  if (!table || ui.spinning) return;
  if (table.phase === 'idle') scan();
  else if (table.phase === 'ready') begin();
  else if (table.phase === 'round' && !table.timer.done) togglePause();
};
$('pause').onclick = togglePause;
$('more').onclick = () => { sound.tap(); table.addTime(); };
$('rescan').onclick = scan;
$('mine').onclick = () => $('own').showModal();

// ---------- Tisch ----------
function openTable(saved) {
  const save = (data) => {
    prefs = { options: data.options, board: !!data.hostBoard };
    store.set(tab, SAVED, { at: Date.now(), code: roomCode, data });
    store.set(local, PREFS, prefs);
  };
  state = null;
  roomCode = saved?.code ?? '';
  table = new Table({
    options: prefs.options, restore: saved?.data, save,
    send: (id, view) => (id === HOST ? receive(view) : room?.send(id, view)),
  });
  if (!saved && prefs.board) table.setHostBoard(true);
  table.publish();
  if (saved?.data.song) {
    if (table.phase === 'solution') music.show({ state: 'none' });
    else if (spotify.loggedIn()) music.show({ state: 'paused', text: 'Die App wurde neu geladen', button: 'Song starten', do: () => music.start() });
    else music.start();
  }
  if (roomCode) openRoom(roomCode);
  paintPeople();
  stayAwake();
}

function openRoom(code) {
  roomCode = '';
  room = createHost({
    game: GAME, prefix: PREFIX, code: code || undefined,
    maxGuests: MAX_PLAYERS * 2, // das echte Limit zieht der Tisch
    accept: (id, hello) => table.accept(id, hello),
    emit(type, id, data) {
      if (type === 'code') {
        roomCode = id;
        ui.room(roomLink(digits(id)), digits(id));
        $('openRoom').textContent = 'Raum öffnen';
        table.save();
        paintPeople();
      } else if (type === 'join') {
        const old = table.join(id, data);
        if (old) room.kick(old, false);
      } else if (type === 'msg') table.action(id, data);
      else if (type === 'down') table.setOnline(id, false);
      else if (type === 'up') table.setOnline(id, true);
      else if (type === 'leave') table.leave(id);
      else if (type === 'error') {
        closeRoom();
        $('roomIntro').textContent = id === 'unsupported' ? 'Dieser Browser kann keine Räume öffnen.' : REFUSED.network;
      }
    },
  });
  $('openRoom').textContent = 'Raum wird geöffnet …';
  $('openRoom').disabled = true;
}
function closeRoom() {
  const old = room;
  room = null;
  roomCode = '';
  old?.close();
  ui.room('');
  $('openRoom').textContent = 'Raum öffnen';
  $('openRoom').disabled = false;
  if (table) { table.players = []; table.buzz.holder = null; table.publish(); }
}
function paintPeople() {
  const n = table?.players.length ?? 0;
  $('people').textContent = roomCode ? `${n} dabei` : '+ Spieler';
  $('roomIntro').textContent = roomCode ? 'Handykamera auf den Code halten, Namen eintragen, fertig.' : ROOM_INTRO[table?.options.mode ?? 'bingo'];
}
const ROOM_INTRO = {
  bingo: 'Mitspieler bekommen eine digitale Bingo-Tafel aufs Handy. Habt ihr echte Tafeln und Stifte vor euch, braucht ihr das nicht.',
  classic: 'Mitspieler bekommen einen Buzzer aufs Handy. Wer zuerst drückt, darf Titel und Interpret nennen.',
};
$('people').onclick = () => { paintPeople(); $('room').showModal(); };
$('openRoom').onclick = () => openRoom();
$('closeRoom').onclick = closeRoom;
$('copy').onclick = async () => {
  const url = roomLink(digits(roomCode));
  try {
    await navigator.clipboard.writeText(url);
    flash($('copy'), 'Kopiert');
  } catch { prompt('Link zum Kopieren:', url); }
};
function flash(button, s) {
  const old = button.dataset.label ??= button.textContent;
  button.textContent = s;
  setTimeout(() => { button.textContent = old; }, 1800);
}

// ---------- Mitspielen ----------
const REFUSED = {
  full: 'Der Raum ist voll, mehr als zwölf passen nicht rein.',
  kicked: 'Die Spielleitung hat dich aus dem Raum entfernt.',
  replaced: 'Du spielst in einem anderen Tab weiter.',
  network: 'Keine Verbindung zum Netz. Prüf dein Internet und versuch es noch einmal.',
  unsupported: 'Dieser Browser kann keinem Raum beitreten.',
};
function enter(code) {
  notice('');
  state = null;
  ui.waiting('Verbinde …', `Raum ${digits(code)}`);
  history.replaceState(null, '', roomLink(digits(code))); // Neuladen führt so zurück in den Raum
  room = joinHost({
    game: GAME, prefix: PREFIX, code, hello: { name: cleanName($('name').value), device: device() },
    emit(type, data) {
      if (type === 'msg') receive(data);
      else if (type === 'join' || type === 'up') banner('');
      else if (type === 'down') banner('Verbindung wird wiederhergestellt …');
      else if (type === 'searching' && !state) ui.waiting('Noch keine Antwort', `Stimmt der Code ${digits(code)}, und ist der Raum noch offen?`);
      else if (type === 'left') { quit(); notice('Der Raum wurde geschlossen.'); }
      else if (type === 'error') { quit(); notice(REFUSED[data] ?? 'Beitritt nicht möglich.'); }
    },
  });
  stayAwake();
}

function quit() {
  if (table) music.stop();
  const old = room;
  room = null;
  old?.close();
  table?.close();
  table = null;
  roomCode = '';
  state = null;
  lock?.release().catch(() => {});
  lock = null;
  store.drop(tab, SAVED);
  if (location.search) history.replaceState(null, '', location.pathname);
  banner('');
  ui.reset();
  ui.room('');
  $('openRoom').textContent = 'Raum öffnen';
  $('openRoom').disabled = false;
  entry('');
}
{
  // Beenden fragt einmal nach
  const b = $('home');
  let timer;
  const calmDown = () => { clearTimeout(timer); b.classList.remove('sure'); b.textContent = 'Beenden'; };
  b.onclick = () => {
    if (b.classList.contains('sure') || !state) { calmDown(); return quit(); }
    b.classList.add('sure');
    b.textContent = 'Wirklich?';
    timer = setTimeout(calmDown, 2500);
  };
}

// ---------- Startbildschirm ----------
let invited = '';
const MODES = [['bingo', 'Bingo', 'Mit Discokugel'], ['classic', 'Klassisch', 'Zeitleiste und Buzzer']];
const chosenMode = () => prefs.options?.mode ?? 'bingo';
/** guest: true = nur Name und Code zeigen. code: aus dem Einladungslink */
function entry(code, guest = !!code) {
  invited = code;
  $('hostEntry').hidden = guest;
  $('guestEntry').hidden = !guest;
  $('codeField').hidden = !!code;
  $('pitch').textContent = code ? `Du bist in Raum ${digits(code)} eingeladen.` : 'Karte scannen, Musik an, Kugel drehen.';
  ui.screen('menu');
  paintMenu();
}
function paintMenu() {
  $('modes').replaceChildren(...MODES.map(([key, name, info]) => {
    const b = el('button', 'glass', [el('b', '', name), el('span', '', info)]);
    b.type = 'button';
    b.setAttribute('aria-pressed', chosenMode() === key);
    b.onclick = () => { sound.tap(); setOption('mode', key); };
    return b;
  }));
  const on = spotify.loggedIn();
  $('spotifyRow').dataset.on = on;
  $('spotifyText').textContent = on ? 'Spotify ist verbunden' : 'Spotify nicht verbunden';
  $('spotifyDo').textContent = on ? 'Gerät' : 'Einrichten';
}
$('go').onclick = () => { notice(''); openTable(); };
$('spotifyRow').onclick = () => openSettings(true);
$('toJoin').onclick = () => { notice(''); entry('', true); };
$('toHost').onclick = () => { notice(''); history.replaceState(null, '', location.pathname); entry(''); };
$('guestEntry').onsubmit = (e) => {
  e.preventDefault();
  if (!cleanName($('name').value)) { notice('Trag zuerst deinen Namen ein.'); return $('name').focus(); }
  const code = invited || cleanCode($('code').value, PREFIX);
  if (!code) { notice('Der Raumcode hat vier Ziffern.'); return $('code').focus(); }
  store.set(local, NAME, cleanName($('name').value));
  enter(code);
};

// ---------- Einstellungen ----------
const OPTIONS = [
  { key: 'mode', label: 'Spielmodus', choices: [['bingo', 'Bingo'], ['classic', 'Klassisch']] },
  { key: 'seconds', label: 'Zeit pro Runde', choices: [[30, '30 s'], [45, '45 s'], [60, '60 s'], [0, 'Unbegrenzt']] },
  { key: 'wheel', label: 'Kategorien der Kugel', only: 'bingo', choices: [['mix', 'Mix'], ['a', 'Seite A'], ['b', 'Seite B']], note: (o) => `${WHEELS[o.wheel].map((k) => category(k, o.pivot).short).join(', ')}. ${{ mix: 'Genaues Jahr ist der Joker.', a: 'Passt zur leichten Seite der gedruckten Tafeln.', b: 'Passt zur schweren Seite der gedruckten Tafeln.' }[o.wheel]}` },
  { key: 'pivot', label: 'Vor oder nach', only: 'bingo', choices: [[2000, '2000'], [2010, '2010']] },
  { key: 'size', label: 'Digitale Tafel', only: 'bingo', choices: [[5, '5 × 5'], [4, '4 × 4']], note: () => 'Eine andere Größe oder andere Kategorien teilen neue Tafeln aus.' },
  { key: 'board', label: 'Eigene Tafel auf diesem Handy', only: 'bingo', toggle: 'Für dich, wenn du leitest und mitspielst.' },
  { key: 'stopOnReveal', label: 'Musik beim Auflösen stoppen', toggle: 'Sonst läuft der Song bis zur nächsten Karte weiter.' },
  { key: 'stopOnBuzz', label: 'Musik beim Buzzern stoppen', only: 'classic', toggle: 'Zeit und Song halten an, bis geklärt ist, ob es stimmt.' },
];
// Vor dem Spielstart gibt es noch keinen Tisch, dann prüft ein leerer die Werte.
const options = () => table?.options ?? new Table({ send() {}, options: prefs.options }).options;
function setOption(key, value) {
  if (key === 'mode' && table) music.stop();
  if (key === 'board') { if (table) table.setHostBoard(value); else prefs = { ...prefs, board: value }; }
  else if (table) table.setOption(key, value);
  else prefs = { ...prefs, options: { ...options(), [key]: value } };
  store.set(local, PREFS, prefs);
  paintMenu();
  paintOptions();
  paintPeople();
}
function paintOptions() {
  const o = options(), focus = document.activeElement?.dataset?.opt;
  $('options').replaceChildren(...OPTIONS.filter((x) => !x.only || x.only === o.mode).map((x) => {
    const f = el('fieldset', x.toggle ? 'switch' : '', [el('legend', '', x.label)]);
    if (x.toggle) {
      const input = el('input');
      input.type = 'checkbox';
      input.dataset.opt = x.key;
      input.checked = x.key === 'board' ? !!(table ? table.hostBoard : prefs.board) : o[x.key];
      input.setAttribute('aria-label', x.label);
      input.onchange = () => setOption(x.key, input.checked);
      f.append(el('label', '', [el('span', '', x.toggle), input, el('i')]));
    } else {
      f.append(el('div', 'seg', x.choices.map(([value, label]) => {
        const b = el('button', '', label);
        b.type = 'button';
        b.dataset.opt = `${x.key}:${value}`;
        b.setAttribute('aria-pressed', o[x.key] === value);
        b.onclick = () => setOption(x.key, value);
        return b;
      })));
      if (x.note) f.append(el('p', 'note', x.note(o)));
    }
    return f;
  }));
  if (focus) document.querySelector(`[data-opt="${focus}"]`)?.focus();
}

// Nur das Blatt blättern, scrollIntoView verschöbe auch die Titelzeile.
function toSpotify() {
  const box = $('spotify').parentNode;
  box.scrollTop += $('spotify').getBoundingClientRect().top - box.getBoundingClientRect().top - 4;
}
/** spot: gleich zum Spotify-Teil blättern */
function openSettings(spot) {
  paintOptions();
  const loading = paintSpotify();
  $('newGame').hidden = !table;
  if (!$('settings').open) $('settings').showModal();
  if (spot) { toSpotify(); loading.then(toSpotify); }
}
$('gear').onclick = () => openSettings();
$('newGame').onclick = () => { music.stop(); table.newGame(); $('settings').close(); };

async function paintSpotify(message) {
  const on = spotify.loggedIn();
  $('spSetup').hidden = on;
  $('logout').hidden = !on;
  $('clientId').value ||= spotify.clientId.get();
  $('uri').textContent = spotify.redirectUri();
  $('spState').textContent = message ?? (on ? 'Verbunden. Geräte werden gesucht …' : 'Mit Spotify Premium startet jeder Song automatisch auf deiner Box. Ohne geht alles andere trotzdem, den Song öffnest du dann selbst.');
  $('spDevices').replaceChildren();
  if (!on) return;
  try {
    const list = await spotify.devices(), want = spotify.chosenDevice();
    if (!spotify.loggedIn()) return;
    $('spState').textContent = list.length ? 'Verbunden. Hier soll die Musik laufen:' : 'Verbunden, aber kein Gerät gefunden. Öffne Spotify kurz auf dem Handy oder der Box.';
    const picked = list.find((d) => d.id === want?.id) ?? list.find((d) => d.name === want?.name) ?? list.find((d) => d.is_active) ?? (list.length === 1 ? list[0] : null);
    $('spDevices').replaceChildren(...list.map((d) => {
      const b = el('button', '', d.name);
      b.type = 'button';
      b.setAttribute('aria-pressed', d === picked);
      b.onclick = () => {
        spotify.chooseDevice(d);
        for (const x of $('spDevices').children) x.setAttribute('aria-pressed', x === b);
        if (table?.song && ['ready', 'round'].includes(table.phase)) music.start();
      };
      return b;
    }));
    const again = el('button', 'more', 'Neu suchen');
    again.type = 'button';
    again.onclick = () => paintSpotify();
    $('spDevices').append(again);
  } catch (e) {
    if (e.kind === 'auth') { paintMenu(); return paintSpotify('Der Login ist abgelaufen. Bitte neu verbinden.'); }
    $('spState').textContent = TROUBLE[e.kind]?.[0] ?? TROUBLE.server[0];
  }
}
$('login').onclick = () => {
  const id = $('clientId').value.trim();
  if (!spotify.clientId.valid(id)) { $('spState').textContent = 'Die Client-ID hat 32 Zeichen, nur Ziffern und a bis f. Kopier sie aus dem Dashboard.'; return $('clientId').focus(); }
  spotify.clientId.set(id);
  spotify.login();
};
$('logout').onclick = () => { music.stop(); spotify.logout(); paintSpotify(); paintMenu(); };
$('copyUri').onclick = async () => {
  try { await navigator.clipboard.writeText(spotify.redirectUri()); flash($('copyUri').querySelector('b'), 'Kopiert'); } catch { prompt('Redirect URI:', spotify.redirectUri()); }
};

// ---------- Regeln, Ton, Bingo ----------
function openRules(mode) {
  for (const b of $('rulesTabs').children) b.setAttribute('aria-pressed', b.dataset.tab === mode);
  for (const d of document.querySelectorAll('[data-rules]')) d.hidden = d.dataset.rules !== mode;
  const o = state?.options ?? options();
  $('legend').replaceChildren(...WHEELS[o.wheel].flatMap((k) => {
    const c = category(k, o.pivot), dt = el('dt', '', c.name);
    dt.style.setProperty('--c', c.color);
    return [dt, el('dd', '', c.ask + (o.wheel === 'mix' && k === 'year' ? ' Joker: Wer richtig liegt, kreuzt ein beliebiges Feld an.' : ''))];
  }));
  if (!$('rules').open) $('rules').showModal();
}
$('help').onclick = () => openRules(state?.options.mode ?? chosenMode());
for (const b of $('rulesTabs').children) b.onclick = () => openRules(b.dataset.tab);

const ICON = (on) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3.500v-11L6 8z" fill="currentColor"/>${on ? '<path d="M13 7.500a3.600 3.600 0 0 1 0 5M15.300 5.200a6.800 6.800 0 0 1 0 9.600"/>' : '<path d="m13.200 8 4 4m0-4-4 4"/>'}</svg>`;
function paintMute() {
  $('mute').innerHTML = ICON(!sound.muted);
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
}
$('mute').onclick = () => { sound.toggle(); paintMute(); };
paintMute();

$('winClose').onclick = () => $('win').close();
$('again').onclick = () => { music.stop(); table.newGame(); };

// ---------- Start ----------
const profile = store.get(local, 'om_profile_session');
$('name').value = cleanName(store.get(local, NAME) || profile?.displayName || profile?.name);

const LOGIN = { ok: '', denied: 'Spotify wurde nicht verbunden, du hast abgebrochen.', failed: 'Der Spotify-Login hat nicht geklappt. Prüf Client-ID und Redirect URI und versuch es nochmal.' };
const login = await spotify.finishLogin();
const code = cleanCode(new URLSearchParams(location.search).get('join'), PREFIX);
const saved = store.get(tab, SAVED);
if (saved?.data && Date.now() - saved.at < KEEP && !(code && code !== saved.code)) openTable(saved);
else if (code && wasGuest(GAME, code)) enter(code);
else entry(code);
if (login) {
  if (LOGIN[login]) { if (body.dataset.screen === 'menu') notice(LOGIN[login]); }
  openSettings(true);
  if (LOGIN[login]) paintSpotify(LOGIN[login]);
}
