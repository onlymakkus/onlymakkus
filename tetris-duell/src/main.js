import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import '@fontsource/ibm-plex-mono/latin-500';
import '@fontsource/ibm-plex-mono/latin-600';
import './style.css';
import { Game, newSeed } from './tetris.js';
import { COLS, ROWS, TOP, COLORS, TYPES } from './constants.js';
import { Renderer, BoardView } from './renderer.js';
import { Background } from './background.js';
import { createSound } from './audio.js';
import { bindInput } from './input.js';
import * as scores from './scores.js';
import { atmosphere, burst, confetti, flash, popup, ring, tapGlow } from './polish.js';
import { Room, cleanCode, CODE_LENGTH } from './network.js';

const $ = (id) => document.getElementById(id);
const { body } = document;
const sound = createSound();
const sky = new Background($('fog'), $('sky'));
const renderer = new Renderer($('view'));
const mine = new BoardView(), theirs = new BoardView();

const RECORDS = 'om_tetris_rekorde';
const GIVE_UP = 30000; // so lange warten wir auf einen verlorenen Gegner
const NUMBER = new Intl.NumberFormat('de-DE');
const fmt = (n) => NUMBER.format(Math.round(n));
const dec = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

let screen = 'menu';
let room = null;
/** Laufende Partie: { duel, game, wait, paused, frozen, result, again, foeAgain, foeStats, … } */
let match = null;
let wins = { me: 0, foe: 0 };

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const setCalm = () => { sky.calm = renderer.calm = renderer.fx.calm = calm.matches; };
calm.addEventListener('change', setCalm);
setCalm();

// ---------- Rekorde ----------
function records() {
  try {
    const list = JSON.parse(localStorage.getItem(RECORDS) || '[]');
    return Array.isArray(list) ? list.filter((r) => Number.isFinite(r?.score)) : [];
  } catch { return []; }
}
function addRecord({ score, lines, level }) {
  const entry = { score, lines, level, date: new Date().toISOString().slice(0, 10) };
  const list = [...records(), entry].sort((a, b) => b.score - a.score).slice(0, 5);
  try { localStorage.setItem(RECORDS, JSON.stringify(list)); } catch { /* privater Modus */ }
  return list.indexOf(entry) + 1;
}
async function showRecords() {
  const own = records()[0];
  $('own').hidden = !own;
  if (own) $('own').textContent = `Dein Rekord: ${fmt(own.score)} Punkte, Level ${own.level}`;
  const info = $('bestInfo');
  try {
    const list = await scores.top(5);
    $('best').replaceChildren(...list.map((r, i) => {
      const li = document.createElement('li'), name = document.createElement('span'), score = document.createElement('b');
      name.textContent = r.name;
      score.textContent = fmt(r.score);
      li.append(`${i + 1}.`, name, score);
      return li;
    }));
    info.textContent = 'Noch leer. Hol dir Platz 1.';
    info.hidden = list.length > 0;
  } catch {
    info.textContent = 'Die Bestenliste ist gerade nicht erreichbar.';
    info.hidden = false;
  }
}

/** Formular nach einer Solo-Runde; mit Profil reicht ein Tipp. */
function offerSave() {
  const p = scores.profile();
  $('saveForm').hidden = match.game.score <= 0;
  $('saveName').hidden = Boolean(p);
  $('saveName').value = scores.lastName();
  $('save').textContent = p ? `Als ${p.name} eintragen` : 'Eintragen';
  $('save').disabled = false;
}
$('saveForm').onsubmit = async (e) => {
  e.preventDefault();
  const m = match, name = $('saveName').value.trim(), info = $('saveInfo');
  info.hidden = false;
  if (!name && !scores.profile()) {
    info.textContent = 'Gib noch einen Namen ein.';
    $('saveName').focus();
    return;
  }
  $('save').disabled = true;
  info.textContent = 'Wird eingetragen …';
  let text;
  try {
    await scores.save(name, m.game.score);
    text = 'Eingetragen in der Bestenliste.';
  } catch { text = 'Das Eintragen hat nicht geklappt. Versuch es gleich nochmal.'; }
  if (match !== m) return; // inzwischen läuft schon die nächste Runde
  info.textContent = text;
  if (text.startsWith('Eingetragen')) $('saveForm').hidden = true;
  else $('save').disabled = false;
};

// ---------- Ansicht ----------
function show(name) {
  screen = body.dataset.screen = name;
  layout();
}

let slots = {};
function layout() {
  const w = innerWidth, h = innerHeight, duel = Boolean(match?.duel);
  const touch = matchMedia('(pointer: coarse)').matches || w < 760;
  const tall = touch && h > w, flat = !tall && h < 520;
  body.classList.toggle('tall', tall);
  body.classList.toggle('flat', flat);
  body.classList.toggle('touch', touch);
  if (duel || match) body.dataset.mode = duel ? 'duel' : 'solo';

  let cell, foe, side, mini;
  if (tall) {
    side = Math.max(64, Math.min(150, w * 0.19));
    cell = Math.min((h - 62 - 148 - 10) / 20, (w - side - 8 - 20) / 10);
    mini = Math.min(side / 5.4, (cell * 20) / 38);
    foe = (side - 2) / 10;
  } else if (flat) {
    cell = (h - 14) / 20;
    side = Math.max(62, cell * 4.6);
    mini = Math.min(side / 6, cell * 0.8);
    foe = Math.min(cell * 0.72, (w - (touch ? 310 : 40) - side * 2 - cell * 10 - 30) / 10);
  } else {
    const units = duel ? 10 + 9.2 + 7 : 10 + 9.2;
    cell = Math.min(42, (h - 78) / 20, (w - (duel ? 100 : 70) - (touch ? 290 : 0)) / units);
    side = cell * 4.6;
    mini = cell * 0.72;
    foe = cell * 0.7;
  }
  // Ganze Gerätepixel, damit die Kanten scharf bleiben
  const snap = (v) => Math.max(1, Math.floor(v * renderer.dpr)) / renderer.dpr;
  cell = snap(cell);
  foe = snap(Math.max(3, foe));
  const st = document.documentElement.style;
  st.setProperty('--cell', `${cell}px`);
  st.setProperty('--foe', `${foe}px`);
  st.setProperty('--side', `${side}px`);
  st.setProperty('--mini', `${mini}px`);
  if (screen !== 'play') return;

  const stage = $('stage'), old = stage.style.transform;
  stage.style.transform = '';
  const inner = (el) => { const r = el.getBoundingClientRect(); return { left: r.left + 1, top: r.top + 1, width: r.width - 2, height: r.height - 2 }; };
  mine.place(inner($('board')), cell);
  if (duel) theirs.place(inner($('foeBoard')), foe);
  slots = { hold: $('hold').querySelector('.well').getBoundingClientRect(), next: $('next').querySelector('.well').getBoundingClientRect(), mini };
  $('count').style.left = `${mine.x + mine.w / 2}px`;
  $('count').style.top = `${mine.y + mine.h * 0.42}px`;
  stage.style.transform = old;
  renderer.prepare(duel ? [foe, mini, cell] : [mini, cell]);
}
addEventListener('resize', () => { sky.resize(); renderer.resize(); layout(); });

const STATS = {
  solo: [['Punkte', (g) => fmt(g.score)], ['Level', (g) => g.level], ['Reihen', (g) => g.lines], ['Rekord', (g) => fmt(Math.max(match.best, g.score))]],
  duel: [['Punkte', (g) => fmt(g.score)], ['Reihen', (g) => g.lines], ['Angriff', (g) => g.attack], ['Zeit', (g) => clock(g.time)]],
};
let statCells = [];
function buildStats() {
  statCells = STATS[match.duel ? 'duel' : 'solo'].map(([label, value]) => {
    const div = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label;
    div.append(dt, dd);
    return { div, dd, value };
  });
  $('stats').replaceChildren(...statCells.map((c) => c.div));
}
function paintStats() {
  for (const c of statCells) {
    const text = String(c.value(match.game));
    if (c.dd.textContent !== text) c.dd.textContent = text;
  }
}

// ---------- Partie ----------
function begin({ duel, seed }) {
  mine.reset();
  theirs.reset();
  renderer.fx.clear();
  sky.level(1);
  $('veil').hidden = true;
  $('banner').hidden = true;
  match = { duel, shown: 0, wait: 3200, best: records()[0]?.score ?? 0, warnAt: 0, castAt: 0, foePiece: 0 };
  match.game = new Game({ seed, duel, emit: onGame });
  mine.cells = match.game.cells;
  input.reset();
  buildStats();
  $('tally').textContent = `${wins.me} : ${wins.foe}`;
  document.activeElement?.blur();
  show('play');
}

const NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'];
function feedback(view, e, own) {
  const x = view.x + view.w / 2, size = Math.max(13, view.cell * 1.7);
  const y = view.y + view.h * 0.3;
  const color = COLORS[(e.placed[0][2]) & 15];
  const extra = [e.b2b && 'Back-to-back', e.combo > 0 && `Combo x${e.combo + 1}`].filter(Boolean).join(' · ');
  let text = '';
  if (e.perfect) text = 'PERFECT CLEAR';
  else if (e.spin !== 'none') text = `${e.spin === 'mini' ? 'MINI ' : ''}T-SPIN${e.rows.length ? ` ${NAMES[e.rows.length]}` : ''}`;
  else if (e.rows.length > 1) text = NAMES[e.rows.length];
  else if (e.combo > 0) text = `COMBO x${e.combo + 1}`;
  if (!text) return;
  // Lange Meldungen passen sich der Feldbreite an
  const fit = Math.min(size, (view.w / text.length) * 1.95);
  renderer.fx.word(text, x, y, fit, color, text.startsWith('COMBO') ? '' : extra);
  if (own && e.levelUp) renderer.fx.word(`LEVEL ${match.game.level}`, x, y + size * 1.6, size * 0.8, '#dbe6ff');
}

function onGame(type, e) {
  const { game } = match;
  switch (type) {
    case 'move': sound.move(e.x); break;
    case 'rotate': sound.rotate(e.tspin); break;
    case 'hold': sound.hold(); break;
    case 'land': sound.land(); break;
    case 'garbage':
      renderer.garbage(mine, e.n, true);
      sound.garbage();
      sky.pulse(0.3);
      match.dirty = true;
      break;
    case 'lock': {
      const n = e.rows.length;
      e.big = n === 4 || (e.spin !== 'none' && n > 0) || e.perfect;
      if (e.dropped || e.from !== null) sound.drop(); else sound.lock();
      renderer.lock(mine, e, true);
      feedback(mine, e, true);
      // Zuwachs seit dem letzten Stein nur zum Anzeigen
      const gained = game.score - match.shown;
      match.shown = game.score;
      if (n) {
        const px = mine.x + mine.w / 2, py = mine.cy((e.rows[0] + e.rows.at(-1) + 1) / 2);
        popup(`+${fmt(gained)}`, px, py - mine.cell * 1.6, { color: COLORS[e.placed[0][2] & 15], size: Math.max(20, mine.cell * (e.big ? 1.6 : 1.15)) });
        if (e.big || e.perfect) {
          burst(px, py, { colors: ['#8b5cff', '#ff3d8b', '#fff'], count: 60, speed: 620 });
          ring(px, py, { color: '#ff3d8b', radius: mine.w, width: 6 });
          flash('#8b5cff', 0.45);
        }
        sound.clear(n, e.combo, e.big);
        sky.pulse(0.18 + n * 0.12 + Math.min(e.combo, 8) * 0.07 + (e.big ? 0.4 : 0), e.big ? 0.2 : 0);
      }
      if (e.perfect) sound.perfect();
      if (e.levelUp) {
        sound.level();
        sky.level(game.level);
        ring(mine.x + mine.w / 2, mine.y + mine.h / 2, { color: '#8b5cff', radius: mine.h * 0.6, width: 5, life: 0.8 });
        sky.pulse(0.9, 0.12);
        if (n < 2 && e.combo < 1) renderer.fx.word(`LEVEL ${game.level}`, mine.x + mine.w / 2, mine.y + mine.h * 0.3, mine.cell * 1.7, '#dbe6ff');
      }
      if (match.duel) {
        if (e.attack) {
          room.send({ t: 'atk', n: e.attack });
          throwEnergy(mine, theirs, e, e.attack);
          sound.attack();
        }
        match.last = { p: e.placed.flatMap(([x, y, v]) => [x, y, v]), r: e.rows, d: e.dropped, s: e.spin, b: e.b2b, c: e.combo, f: e.perfect };
        match.dirty = true;
      }
      break;
    }
    case 'over': over(); break;
  }
}

function throwEnergy(from, to, e, n, arrive) {
  const row = e.rows.length ? (e.rows[0] + e.rows.at(-1) + 1) / 2 : TOP + 10;
  renderer.fx.flight(
    { x: from.x + from.w / 2, y: from.cy(row), w: from.w }, { x: to.x + 3, y: to.y + to.h - to.cell * n * 0.5 },
    n, Math.max(8, Math.min(from.cell, to.cell * 1.6)), from === mine ? '#8fd0ff' : '#ff6a76', () => { to.meterHit = 1; arrive?.(); },
  );
}

function over() {
  if (match.duel) {
    room.send({ t: 'ko', s: match.game.stats });
    finish('lose');
  } else {
    match.rank = match.game.score > 0 ? addRecord(match.game) : 0;
    match.newBest = match.rank === 1;
    if (match.newBest) setTimeout(confetti, 1300);
    finish('solo');
  }
}

/** Ergebnis festhalten und nach dem Erlöschen des Feldes anzeigen. */
function finish(result) {
  if (match.result === result) return;
  const m = match;
  // Fielen beide gleichzeitig, wird aus Niederlage nachträglich ein Unentschieden.
  if (m.result === 'lose') wins.foe--;
  m.result = result;
  if (result === 'win') wins.me++;
  if (result === 'lose') wins.foe++;
  input.reset();
  m.game.over = true;
  if (result !== 'win') mine.fade = Math.max(0, mine.fade);
  if (result === 'win' || result === 'draw') theirs.fade = Math.max(0, theirs.fade);
  if (result === 'win') { sound.win(); sky.pulse(1.2, 0.2); confetti(); } else if (!m.sheetAt) sound.lose();
  $('tally').textContent = `${wins.me} : ${wins.foe}`;
  m.sheetAt ??= performance.now() + 1300;
  if (m.sheet) resultSheet();
}

function sheet(kind, title, text, rows, { head, again, home = 'Zum Menü' }) {
  const opening = $('veil').hidden;
  $('saveForm').hidden = $('saveInfo').hidden = true;
  $('sheet').dataset.result = kind;
  $('sheetTitle').textContent = title;
  $('sheetText').textContent = text;
  $('sheetText').hidden = !text;
  const line = (cells, tag) => {
    const tr = document.createElement('tr');
    tr.append(...cells.map((c, i) => {
      const td = document.createElement(i === 0 || tag === 'th' ? 'th' : 'td');
      td.textContent = c;
      return td;
    }));
    return tr;
  };
  const table = $('sheetStats');
  table.replaceChildren();
  if (head) table.createTHead().append(line(head, 'th'));
  if (rows.length) table.createTBody().append(...rows.map((r) => line(r)));
  table.hidden = !rows.length;
  $('again').textContent = again ?? '';
  $('again').hidden = !again;
  $('again').disabled = false;
  $('home').textContent = home;
  $('hub').hidden = kind === 'pause';
  $('veil').hidden = false;
  // Fokus auf das Fenster, nicht auf den Knopf: Eine noch gedrückte Leertaste
  // soll nichts wegklicken.
  if (opening) $('sheet').focus({ preventScroll: true });
}

function resultSheet() {
  const m = match, s = m.game.stats, f = m.foeStats;
  m.sheet = true;
  if (!m.duel) {
    const text = m.newBest ? 'Neuer persönlicher Rekord!' : m.rank ? `Dein ${m.rank}.-bestes Spiel auf diesem Gerät.` : '';
    sheet('solo', 'Game Over', text, [
      ['Punkte', fmt(s.score)], ['Reihen', s.lines], ['Level', s.level], ['Steine pro Sekunde', dec(s.pps)], ['Zeit', clock(s.time)],
    ], { again: 'Nochmal spielen' });
    return offerSave();
  }
  const title = { win: 'Gewonnen', lose: 'Verloren', draw: 'Unentschieden' }[m.result];
  const text = m.gone ? 'Dein Gegner hat das Match verlassen.' : m.foeAgain ? 'Dein Gegner will nochmal.' : `Stand ${wins.me} : ${wins.foe}`;
  const row = (label, fn) => [label, fn(s), f ? fn(f) : '–'];
  sheet(m.result, title, text, [
    row('Punkte', (x) => fmt(x.score)), row('Reihen', (x) => x.lines), row('Angriff pro Minute', (x) => dec(x.apm)), row('Steine pro Sekunde', (x) => dec(x.pps)),
  ], { head: ['', 'Du', 'Gegner'], again: m.gone ? null : 'Nochmal spielen' });
  if (m.again && !m.gone) {
    $('again').textContent = 'Warte auf Gegner …';
    $('again').disabled = true;
  }
}

function pause(on) {
  if (!match || match.duel || match.result || screen !== 'play' || Boolean(match.paused) === on) return;
  match.paused = on;
  input.reset();
  if (on) sheet('pause', 'Pause', '', [], { again: 'Weiter' });
  else {
    $('veil').hidden = true;
    document.activeElement?.blur();
    match.wait = 1600;
  }
}

function leave() {
  room?.close();
  room = null;
  match = null;
  $('veil').hidden = true;
  $('banner').hidden = true;
  $('count').textContent = '';
  history.replaceState(null, '', location.pathname);
  $('create').hidden = $('soloGroup').hidden = false;
  $('duelHead').textContent = 'Gegen Freunde';
  $('join').classList.remove('primary');
  showRecords();
  sky.level(1);
  show('menu');
}

// ---------- 1 gegen 1 ----------
function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}

function openRoom(code) {
  notice('');
  wins = { me: 0, foe: 0 };
  $('lobbyTitle').textContent = code ? 'Du trittst bei' : 'Dein Raumcode';
  $('roomCode').textContent = code || '·····';
  $('shareRow').hidden = true;
  $('lobbyText').textContent = code ? 'Verbinde mit deinem Gegner …' : 'Raum wird vorbereitet …';
  show('lobby');
  room = new Room({ code, emit: onRoom });
}

function deal() {
  const seed = newSeed();
  room.send({ t: 'start', seed });
  begin({ duel: true, seed });
}

const ERRORS = {
  full: 'In diesem Raum wird schon gespielt.',
  network: 'Der Vermittlungsserver ist gerade nicht erreichbar. Prüf deine Internetverbindung und versuch es nochmal.',
  unsupported: 'Dein Browser unterstützt keine Direktverbindung (WebRTC). Nimm am besten eine aktuelle Version von Chrome, Firefox oder Safari.',
};

function onRoom(type, d) {
  switch (type) {
    case 'code':
      $('roomCode').textContent = d;
      $('shareRow').hidden = false;
      $('lobbyText').textContent = 'Schick den Link deinem Gegner. Sobald er da ist, geht es los.';
      break;
    case 'searching':
      if (screen === 'lobby') $('lobbyText').textContent = 'Der Raum ist noch nicht erreichbar. Stimmt der Code? Ich versuche es weiter.';
      break;
    case 'join':
      wins = { me: 0, foe: 0 };
      if (room.host) deal();
      break;
    case 'msg': onMessage(d); break;
    case 'cast': onCast(d); break;
    case 'down':
      if (!match || match.gone) break;
      match.downAt = Date.now();
      $('banner').textContent = 'Verbindung wird wiederhergestellt …';
      $('banner').hidden = false;
      input.reset();
      break;
    case 'up':
      $('banner').hidden = true;
      if (match) {
        match.downAt = 0;
        match.dirty = true;
        if (!match.result) match.wait = Math.max(match.wait, 2200);
      }
      break;
    case 'left': foeGone(); break;
    case 'error': {
      if (type === 'error' && d === 'network' && screen === 'play') break;
      leave();
      notice(ERRORS[d]);
      break;
    }
  }
}

function foeGone() {
  room?.close();
  if (!match) { leave(); notice('Dein Gegner hat den Raum verlassen.'); return; }
  $('banner').hidden = true;
  match.gone = true;
  match.downAt = 0;
  if (match.result) { if (match.sheet) resultSheet(); } else finish('win');
}

function onMessage(d) {
  if (d.t === 'start' && !room.host) return begin({ duel: true, seed: d.seed });
  if (!match) return;
  if (d.t === 'atk') {
    const n = Math.min(40, Math.max(0, d.n | 0));
    if (!n || match.result) return;
    match.game.receive(n);
    throwEnergy(theirs, mine, { rows: match.foeRows ?? [] }, n);
    sound.incoming();
    match.dirty = true;
  } else if (d.t === 'ko' || d.t === 'end') {
    match.foeStats = d.s;
    if (d.t === 'ko') {
      if (match.result) finish('draw');
      else {
        finish('win');
        room.send({ t: 'end', s: match.game.stats });
      }
    }
    if (match.sheet) resultSheet();
  } else if (d.t === 'again') {
    match.foeAgain = true;
    if (match.again && room.host) deal();
    else if (match.sheet) resultSheet();
  }
}

// Zwischenstand: Stein-Position häufig, das ganze Feld nur nach Änderungen.
function castState(now) {
  const g = match.game, p = g.piece;
  const gap = room.direct ? 70 : 450;
  if (!match.dirty && now < match.castAt + gap) return;
  const pos = p ? [TYPES.indexOf(p.type), p.r, p.x, p.y, g.pieces] : null;
  const key = `${pos}|${g.pending}`;
  if (!match.dirty && key === match.castKey) return;
  const msg = { p: pos, g: g.pending };
  if (match.dirty) {
    const top = g.cells.findIndex((v) => v), from = top < 0 ? g.cells.length : top - (top % COLS);
    msg.b = String.fromCharCode(...Array.from(g.cells.subarray(from), (v) => v + 48));
    if (match.last) msg.l = match.last;
    match.last = null;
    match.dirty = false;
  }
  match.castAt = now;
  match.castKey = key;
  room.cast(msg);
}

const within = (v, a, b) => Number.isInteger(v) && v >= a && v < b;
function onCast(d) {
  if (!match || match.result === 'win') return;
  const v = theirs;
  v.pending = Math.min(20, d.g | 0);
  if (typeof d.b === 'string') {
    const before = v.cells;
    const cells = new Uint8Array(COLS * ROWS), from = cells.length - d.b.length;
    for (let i = 0; i < d.b.length && from >= 0; i++) {
      const c = d.b.charCodeAt(i) - 48;
      if (c > 0 && c < 256 && (c & 15) <= 8) cells[from + i] = c;
    }
    const l = d.l;
    if (l && Array.isArray(l.p) && l.p.length === 12 && Array.isArray(l.r)) {
      const placed = [0, 3, 6, 9].map((i) => l.p.slice(i, i + 3)).filter(([x, y, c]) => within(x, 0, COLS) && within(y, 0, ROWS) && within(c, 1, 256) && (c & 15) <= 8);
      const rows = l.r.filter((y) => within(y, 0, ROWS)).slice(0, 4);
      if (placed.length === 4) {
        for (const [x, y, c] of placed) before[y * COLS + x] = c;
        const big = rows.length === 4 || (l.s !== 'none' && rows.length > 0) || Boolean(l.f);
        const e = { placed, rows, before, dropped: Math.min(40, Number(l.d) || 0), big, spin: ['mini', 'full'].includes(l.s) ? l.s : 'none', b2b: Boolean(l.b), combo: Math.min(99, l.c | 0), perfect: Boolean(l.f) };
        renderer.lock(v, e, false);
        feedback(v, e, false);
        match.foeRows = rows;
      }
    } else v.sweep = null;
    v.cells = cells;
  }
  if (Array.isArray(d.p) && within(d.p[0], 0, 7) && within(d.p[1], 0, 4) && within(d.p[2], -3, COLS) && within(d.p[3], 0, ROWS)) {
    const [t, r, x, y, id] = d.p;
    if (!v.piece || match.foePiece !== id || v.piece.type !== TYPES[t]) v.piece = {};
    match.foePiece = id;
    Object.assign(v.piece, { type: TYPES[t], r, x, y });
  } else v.piece = null;
}

// ---------- Eingabe ----------
const playing = () => screen === 'play' && match && !match.paused && !match.result && !match.downAt;
const input = bindInput({
  active: playing,
  press: (a) => {
    // Während des Countdowns darf man schon eine Richtung vorhalten.
    if (match.wait > 0 && !['left', 'right', 'soft'].includes(a)) return;
    match.game.press(a);
    if (a !== 'soft' && navigator.vibrate && a === 'hard' && body.classList.contains('touch')) navigator.vibrate(8);
  },
  release: (a) => match?.game.release(a),
  clear: () => match?.game.releaseAll(),
  menu: (a) => { if (a === 'mute') mute(); else if (match) pause(!match.paused); },
});

const ICON = (on) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3.5v-11L6 8z" fill="currentColor"/>${on ? '<path d="M13 7.5a3.6 3.6 0 0 1 0 5M15.3 5.2a6.8 6.8 0 0 1 0 9.6"/>' : '<path d="m13.2 8 4 4m0-4-4 4"/>'}</svg>`;
function paintMute() {
  $('mute').innerHTML = ICON(!sound.muted);
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
}
function mute() { sound.toggle(); paintMute(); }
paintMute();
$('mute').onclick = (e) => { mute(); e.currentTarget.blur(); };
$('pause').onclick = () => pause(!match?.paused);

let sure;
$('leave').onclick = () => {
  const b = $('leave');
  // Im laufenden Match zweimal tippen, sonst ist es aus Versehen verloren.
  if (match?.duel && !match.result && !b.classList.contains('sure')) {
    b.classList.add('sure');
    b.textContent = 'Wirklich?';
    b.blur();
    sure = setTimeout(calmLeave, 3000);
    return;
  }
  calmLeave();
  leave();
};
function calmLeave() {
  clearTimeout(sure);
  $('leave').classList.remove('sure');
  $('leave').textContent = 'Verlassen';
}

$('solo').onclick = () => { room = null; begin({ duel: false, seed: newSeed() }); };
$('create').onclick = () => openRoom();
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const code = cleanCode($('code').value);
  if (code.length !== CODE_LENGTH) { notice(`Der Raumcode hat ${CODE_LENGTH} Zeichen.`); $('code').focus(); return; }
  $('code').blur();
  openRoom(code);
};
$('cancel').onclick = $('home').onclick = leave;
$('again').onclick = () => {
  if (!match) return;
  if (match.paused) return pause(false);
  if (!match.duel) return begin({ duel: false, seed: newSeed() });
  match.again = true;
  room.send({ t: 'again' });
  if (match.foeAgain && room.host) deal();
  else resultSheet();
};
$('copy').onclick = async () => {
  const b = $('copy');
  try {
    await navigator.clipboard.writeText(room.link);
    b.textContent = 'Kopiert';
    setTimeout(() => { b.textContent = 'Link kopieren'; }, 1800);
  } catch { prompt('Link zum Kopieren:', room.link); }
};
if (navigator.share) {
  $('share').hidden = false;
  $('share').onclick = () => navigator.share({ title: 'Tetris Duell', text: 'Ich fordere dich heraus:', url: room.link }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// ---------- Schleife ----------
let countShown = '';
function step(ms, now) {
  const m = match;
  if (!m) return;
  if (m.downAt && Date.now() - m.downAt > GIVE_UP) return foeGone();
  if (m.sheetAt && !m.sheet && now >= m.sheetAt) resultSheet();
  if (m.paused || m.downAt || m.result) return;

  if (m.wait > 0) {
    m.wait -= ms;
    const n = m.wait <= 0 ? '' : m.wait <= 700 && !m.game.pieces && !m.game.piece ? 'Los' : String(Math.ceil((m.wait - (m.game.piece ? 0 : 700)) / 830));
    if (n !== countShown) {
      const el = $('count');
      countShown = el.textContent = n;
      el.classList.remove('pop');
      void el.offsetWidth;
      if (n) { el.classList.add('pop'); sound.count(n === 'Los'); }
    }
    if (m.wait > 0) return;
    if (!m.game.piece) m.game.start();
  }
  m.game.update(ms);
  if (match !== m) return;

  // Warnung, wenn der Stapel fast oben ist
  const danger = m.game.height + Math.min(8, m.game.pending) >= 16;
  $('board').classList.toggle('danger', danger);
  if (danger && now > m.warnAt) {
    m.warnAt = now + 950;
    sound.warn();
  }
  if (m.duel && room && !m.result) castState(now);
}

// Schafft der Rechner dauerhaft keine 45 Bilder pro Sekunde, werden die Effekte
// in zwei Stufen sparsamer. Das bleibt bis zum Neuladen so.
const speed = { avg: 16, bad: 0, step: 0 };
function watchSpeed(ms) {
  if (screen !== 'play' || match?.paused || ms > 250 || speed.step >= 2) return;
  speed.avg += (ms - speed.avg) * 0.05;
  speed.bad = speed.avg > 22 ? speed.bad + ms : 0;
  if (speed.bad < 2500) return;
  speed.bad = 0;
  speed.avg = 16;
  renderer.relax(++speed.step);
  layout();
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  watchSpeed(now - last);
  const ms = Math.min(now - last, match?.duel ? 5000 : 100);
  last = now;
  if (ms <= 0) return;
  step(ms, now);

  const dt = Math.min(ms, 60) / 1000;
  sky.draw(match?.paused ? 0 : dt);
  const views = [];
  if (match && screen === 'play') {
    const g = match.game;
    if (mine.piece !== g.piece) mine.piece = g.piece;
    mine.cells = g.cells;
    mine.ghostY = g.piece && !match.result ? g.ghostY : null;
    mine.pending = g.pending;
    views.push(mine);
    if (match.duel) views.push(theirs);
    renderer.slots = [
      { rect: slots.hold, type: g.held, cell: slots.mini, dim: g.holdUsed },
      ...g.queue.map((type, i) => ({ rect: { left: slots.next.left, width: slots.next.width, top: slots.next.top + (slots.next.height / 5) * i, height: slots.next.height / 5 }, type, cell: slots.mini })),
    ];
    paintStats();
  }
  // In der Pause bleibt das Feld verdeckt, sonst könnte man in Ruhe planen.
  if (match?.paused) { renderer.slots = []; mine.piece = null; mine.cells = EMPTY; }
  renderer.draw(match?.paused ? 0.0001 : dt, views, screen);
  const [x, y] = renderer.offset, move = x || y ? `translate(${x}px, ${y}px)` : '';
  if ($('view').style.transform !== move) $('view').style.transform = $('stage').style.transform = move;
}
const EMPTY = new Uint8Array(COLS * ROWS);
requestAnimationFrame(frame);
// Im Hintergrund-Tab steht die Bildschleife still, das Duell läuft trotzdem weiter.
setInterval(() => {
  if (!document.hidden || !match?.duel) return;
  const now = performance.now();
  step(Math.min(now - last, 5000), now);
  last = now;
}, 250);

// ---------- Start ----------
showRecords();
layout();
const invite = cleanCode(new URLSearchParams(location.search).get('join'));
if (invite.length === CODE_LENGTH) {
  // Erst ein Tipp, dann verbinden: Der Browser gibt den Ton nur nach einer Eingabe frei.
  $('code').value = invite;
  $('duelHead').textContent = 'Du wurdest herausgefordert';
  $('create').hidden = $('soloGroup').hidden = true;
  $('join').classList.add('primary');
}

atmosphere({ after: $('sky'), motes: 0 });
tapGlow('.btn');
