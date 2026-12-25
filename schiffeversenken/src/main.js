import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/ibm-plex-mono/latin-500';
import '@fontsource/ibm-plex-mono/latin-600';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import './style.css';
import { CELL, SIZE, cellsOf, coord, fits, randomFleet, rotated, shipType } from './game/board.js';
import { AiOpponent } from './game/ai.js';
import { Match } from './game/match.js';
import { CODE_LENGTH, Room, cleanCode } from './net/room.js';
import { createSound } from './audio.js';
import { ENEMY, OWN, World } from './scene/world.js';
import { $, hud } from './ui/hud.js';
import { atmosphere, burst, confetti, flash, ring, shake, tapGlow } from './polish.js';

const sound = createSound();
const canvas = $('sea');
let world;
try {
  world = new World({ canvas, insets: hud.insets, sound });
} catch (err) {
  console.error(err);
  hud.notice('Dein Browser stellt gerade kein WebGL bereit. Schalte die Hardwarebeschleunigung ein oder nimm einen anderen Browser.');
  for (const b of document.querySelectorAll('#menu button')) b.disabled = true;
  throw err;
}

let match = null; // laufende Partie
let room = null; // Mehrspieler-Raum
let ai = null; // KI-Gegner
let fleet = [];
let aim = null; // anvisiertes Feld
let flight = null; // eigene Rakete in der Luft
let stats = null;
let foe = 'Gegner';

// ---------- Bühne: Ereignisse nacheinander vorführen ----------
// Die Spiellogik läuft sofort weiter, nur die Darstellung reiht sich hier ein.
let scene = Promise.resolve();
let act = 0;
let waiting = 0;
const pause = (s) => world.run(s);

function show(fn) {
  const mine = act;
  waiting++;
  scene = scene.then(async () => {
    if (mine !== act) return;
    world.speed = waiting > 3 ? 2.2 : 1; // nach einer Pause im Hintergrund aufholen
    await fn(() => mine !== act);
  }).catch((e) => console.error(e)).finally(() => {
    if (mine !== act) return;
    waiting--;
    refreshAim();
  });
}
function newAct() {
  act++;
  waiting = 0;
  world.speed = 1;
  flight = null;
  setAim(null);
}

// ---------- Menü und Räume ----------
function toMenu(notice) {
  newAct();
  ai?.close();
  room?.close();
  ai = room = match = null;
  if (location.search) history.replaceState(null, '', location.pathname);
  hud.screen('menu');
  hud.notice(notice);
  hud.banner();
  hud.status();
  $('leave').hidden = true;
  $('back').hidden = false;
  world.showBoards(0, 0);
  world.showMenu();
  world.goTo('menu');
}

function newMatch(host, send) {
  match = new Match({ host, send, emit: (type, d) => on[type]?.(d) });
  return match;
}
const rules = () => ({ hostStarts: Math.random() < 0.5, again: $('again').checked });

try { $('aiName').value = localStorage.getItem('om_schiffe_kiname') ?? ''; } catch { /* privater Modus */ }
$('aiName').onchange = () => { try { localStorage.setItem('om_schiffe_kiname', $('aiName').value.trim()); } catch { /* privater Modus */ } };

function playSolo() {
  foe = $('aiName').value.trim() || 'KI';
  $('enemyName').textContent = foe === 'KI' ? 'Gegner' : foe;
  const level = document.querySelector('input[name=level]:checked').value;
  ai = new AiOpponent({ level, toPlayer: (m) => match?.handle(m) });
  const { receive } = ai;
  newMatch(true, receive.bind(ai)).openRound(rules());
}

function lobby(title, text, sharing) {
  $('lobbyTitle').textContent = title;
  $('lobbyText').textContent = text;
  $('roomCode').textContent = room.code;
  $('shareRow').hidden = !sharing;
  $('leave').hidden = true;
  hud.status();
  hud.screen('lobby');
  world.goTo('menu');
}

function openRoom(code) {
  hud.notice();
  foe = 'Gegner';
  $('enemyName').textContent = foe;
  const joining = !!code;
  room = new Room({
    code,
    emit(type, d) {
      if (type === 'code') {
        $('roomCode').textContent = d;
        if (!match) $('lobbyText').textContent = 'Schick den Link weiter. Sobald dein Gegner da ist, geht es los.';
        $('copy').disabled = $('share').disabled = false;
      } else if (type === 'join') {
        hud.banner();
        newMatch(room.host, (m) => room?.send(m));
        if (room.host) match.openRound(rules());
      } else if (type === 'msg') match?.handle(d);
      else if (type === 'down') hud.banner('Verbindung wird wiederhergestellt …');
      else if (type === 'up') hud.banner();
      else if (type === 'searching') $('lobbyText').textContent = 'Raum noch nicht erreichbar. Stimmt der Code, und hat dein Gegner das Spiel offen? Ich versuche es weiter.';
      else if (type === 'left') partnerLeft();
      else if (type === 'error') roomError(d);
    },
  });
  if (joining) lobby('Trete Raum bei', 'Verbinde …', false);
  else {
    lobby('Dein Raumcode', 'Raum wird angemeldet …', true);
    $('copy').disabled = $('share').disabled = true;
  }
}

function roomError(kind) {
  if (kind === 'full') return toMenu('In diesem Raum wird schon gespielt.');
  if (kind === 'unsupported') return toMenu('Dein Browser unterstützt keine Direktverbindungen (WebRTC).');
  if (hud.current === 'lobby') $('lobbyText').textContent = 'Der Vermittlungsserver antwortet nicht. Prüfe deine Internetverbindung, ich versuche es weiter.';
}

function partnerLeft() {
  hud.banner();
  const { host } = room;
  if (match?.phase === 'over') {
    $('overText').textContent = 'Dein Gegner hat den Raum verlassen.';
    $('rematch').disabled = true;
    if (!host) room = null;
    return;
  }
  if (!host) return toMenu('Dein Gegner hat den Raum verlassen.');
  newAct();
  match = null;
  world.showBoards(0, 0);
  world.showMenu();
  lobby('Dein Raumcode', 'Dein Gegner hat den Raum verlassen. Der Code gilt weiter.', true);
}

// ---------- Ereignisse der Partie ----------
const on = {
  round() {
    newAct();
    stats = { shots: 0, hits: 0 };
    fleet = randomFleet();
    hud.fleets();
    hud.notice();
    hud.screen('place');
    hud.status('Stell deine Flotte auf');
    $('leave').hidden = false;
    $('back').hidden = true;
    $('ready').disabled = $('shuffle').disabled = false;
    $('ready').textContent = 'Flotte bereit';
    $('placeHint').textContent = world.touch ? 'Schiffe ziehen zum Verschieben, antippen zum Drehen' : 'Schiffe ziehen zum Verschieben, klicken zum Drehen';
    $('rematch').disabled = false;
    $('rematch').textContent = 'Revanche';
    world.resetRound();
    world.setFleet(fleet);
    world.showBoards(1, 0);
    world.goTo('own');
  },

  oppReady() {
    if (match.phase === 'placing' && room) hud.status('Dein Gegner ist bereit');
  },

  start({ turn }) {
    world.highlight(null);
    hud.screen('battle');
    world.showBoards(1, 1);
    show(async () => {
      sound.ping();
      hud.callout('miss', turn === 'me' ? 'Du beginnst' : `${foe} beginnt`);
      await handOver(turn, 0.3);
    });
  },

  shotOut({ x, y, hit, sunk, turn, over }) {
    stats.shots++;
    if (hit) stats.hits++;
    show(async (stale) => {
      await flight;
      flight = null;
      if (stale()) return;
      await impact(ENEMY, { x, y, hit, sunk, over });
      if (!over && !stale()) await handOver(turn, turn === 'opp' ? 0.9 : 0);
    });
  },

  shotIn({ x, y, hit, sunk, turn, over }) {
    show(async (stale) => {
      await look('own');
      await pause(0.35);
      if (stale()) return;
      await world.launch(OWN, x, y);
      if (stale()) return;
      const ship = fleet.find((s) => cellsOf(s).some((c) => c.x === x && c.y === y));
      if (hit) hud.shipHit(ship.id, x - ship.x + y - ship.y);
      await impact(OWN, { x, y, hit, sunk, over });
      if (!over && !stale()) await handOver(turn, 0.8);
    });
  },

  over({ won }) {
    show(async (stale) => {
      await pause(2.4);
      if (stale()) return;
      hud.screen('over');
      hud.status();
      $('leave').hidden = true;
      $('over').dataset.won = won ? 1 : 0;
      if (won) confetti({ colors: ['#2ff0a0', '#ffb347', '#fff', '#8fe9ff'], count: 140 });
      $('overTitle').textContent = won ? 'Sieg' : 'Untergegangen';
      $('overText').textContent = won
        ? 'Die gegnerische Flotte liegt auf Grund.'
        : 'Deine Flotte ist versenkt. So standen die Schiffe des Gegners.';
      const rate = stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0;
      $('stats').innerHTML = [['Schüsse', stats.shots], ['Treffer', stats.hits], ['Quote', `${rate} %`]]
        .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
      await world.goTo('enemy');
    });
  },

  revealed({ fleet: theirs, honest }) {
    show(async () => {
      if (theirs.length) world.reveal(theirs);
      if (!honest) $('overText').textContent = 'Achtung: Die Aufstellung deines Gegners passt nicht zu seinen Antworten. Da wurde geschummelt.';
    });
  },

  oppRematch() {
    if (room && !match.wantRematch) show(async () => { $('overText').textContent = 'Dein Gegner will eine Revanche.'; });
  },
};

async function look(view) {
  hud.view(view);
  await world.goTo(view);
}

async function handOver(turn, wait) {
  if (wait) await pause(wait);
  const mine = turn === 'me';
  hud.status(mine ? 'Du bist dran' : `${foe} zielt`, turn);
  await look(mine ? 'enemy' : 'own');
}

/** Feld auf dem Wasser → Punkt auf dem Bildschirm, nur für die Effekte. */
function onScreen(board, x, y) {
  const p = world.cellPos(board, x, y).project(world.camera);
  return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
}
function sparks(board, x, y, kind) {
  const p = onScreen(board, x, y);
  if (kind === 'miss') {
    ring(p.x, p.y, { color: '#8fe9ff', radius: 70 });
    ring(p.x, p.y, { color: '#8fe9ff', radius: 45, delay: 0.16 });
    return;
  }
  const big = kind === 'sunk';
  burst(p.x, p.y, { colors: ['#ffb347', '#ff5a3c', '#fff3c4'], count: big ? 70 : 34, speed: big ? 560 : 380 });
  ring(p.x, p.y, { color: '#ffb347', radius: big ? 170 : 90, width: big ? 6 : 4 });
  flash(board === OWN ? '#ff453a' : '#ffb347', big ? 0.55 : 0.3);
  if (board === OWN || big) shake($(board === OWN ? 'ownFleet' : 'enemyFleet'), big ? 12 : 8);
}

async function impact(board, { x, y, hit, sunk, over }) {
  if (!hit) {
    world.splash(board, x, y);
    sparks(board, x, y, 'miss');
    hud.callout('miss', 'Wasser', coord(x, y), y);
    return pause(0.75);
  }
  world.hit(board, x, y);
  sparks(board, x, y, sunk ? 'sunk' : 'hit');
  if (!sunk) {
    hud.callout('hit', 'Treffer', coord(x, y), y);
    return pause(1);
  }
  const { name } = shipType(sunk.id);
  hud.callout('hit', 'Versenkt', name, y);
  hud.shipSunk(board === OWN ? 'ownFleet' : 'enemyFleet', sunk.id);
  await pause(0.5);
  const sinking = world.sink(board, sunk);
  // Das Schiff sinkt weiter, während das Spiel schon weiterläuft.
  await (over ? sinking : pause(3.6));
}

// ---------- Zielen und Feuern ----------
const canAim = () =>
  hud.current === 'battle' && match?.phase === 'battle' && match.turn === 'me' && !match.pending && !flight && waiting === 0 && world.view === 'enemy';

function setAim(cell) {
  aim = cell && match?.canFire(cell.x, cell.y) ? cell : null;
  refreshAim();
}

function refreshAim() {
  const ok = canAim();
  document.body.dataset.aim = ok ? 1 : 0;
  if (ok && aim) {
    const p = world.cellPos(ENEMY, aim.x, aim.y);
    world.reticle.show(p.x, p.z);
  } else if (!flight) world.reticle.hide();
  $('fire').hidden = !(ok && aim && world.touch);
  if (aim) $('fire').textContent = `Feuer auf ${coord(aim.x, aim.y)}`;
}

function fire() {
  if (!aim || !canAim()) return;
  const { x, y } = aim;
  if (!match.fire(x, y)) return;
  const p = world.cellPos(ENEMY, x, y);
  flight = world.launch(ENEMY, x, y).then(() => world.reticle.hide());
  world.reticle.show(p.x, p.z, true);
  hud.status(`Schuss auf ${coord(x, y)}`, 'me');
  aim = null;
  refreshAim();
}

// ---------- Aufstellen ----------
let drag = null;
let lastShip = null;
const shipAt = (c) => fleet.find((s) => cellsOf(s).some((o) => o.x === c.x && o.y === c.y));
const others = (s) => fleet.filter((o) => o.id !== s.id);
const placing = () => hud.current === 'place' && match?.phase === 'placing';

function putShip(ship) {
  fleet = fleet.map((s) => (s.id === ship.id ? ship : s));
  world.setFleet(fleet);
}

function turnShip(ship, grab = 0) {
  const next = rotated(ship, grab, others(ship));
  if (!next) return;
  putShip(next);
  sound.tick();
  world.highlight(cellsOf(next), true);
  setTimeout(() => !drag && world.highlight(null), 350);
}

canvas.addEventListener('pointerdown', (e) => {
  if (placing()) {
    const c = world.pick(e.clientX, e.clientY, OWN);
    const ship = c && shipAt(c);
    if (!ship) return;
    lastShip = ship.id;
    const grab = c.x - ship.x + c.y - ship.y;
    if (e.button === 2) return turnShip(ship, grab);
    canvas.setPointerCapture(e.pointerId);
    drag = { ship, grab, from: c, next: ship, ok: true, moved: false };
    world.highlight(cellsOf(ship), true);
  } else if (canAim()) {
    const c = world.pick(e.clientX, e.clientY, ENEMY);
    setAim(c);
    if (e.pointerType !== 'mouse') { drag = { aiming: true }; canvas.setPointerCapture(e.pointerId); }
    else if (e.button === 0) fire();
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (drag?.ship) {
    const c = world.pick(e.clientX, e.clientY, OWN, true);
    if (!c) return;
    if (c.x !== drag.from.x || c.y !== drag.from.y) drag.moved = true;
    if (!drag.moved) return;
    const { ship, grab } = drag;
    const { size } = shipType(ship.id);
    const clamp = (v, max) => Math.max(0, Math.min(max, v));
    const x = clamp(c.x - (ship.dir ? 0 : grab), SIZE - (ship.dir ? 1 : size));
    const y = clamp(c.y - (ship.dir ? grab : 0), SIZE - (ship.dir ? size : 1));
    if (x === drag.next.x && y === drag.next.y) return;
    drag.next = { ...ship, x, y };
    drag.ok = fits(drag.next, others(ship));
    world.setFleet([drag.next]);
    world.highlight(cellsOf(drag.next), drag.ok);
  } else if (placing()) {
    const c = world.pick(e.clientX, e.clientY, OWN);
    const s = c && shipAt(c);
    canvas.style.cursor = s ? 'grab' : '';
    if (s) lastShip = s.id;
  } else if (canAim() && (e.pointerType === 'mouse' || drag?.aiming)) {
    const c = world.pick(e.clientX, e.clientY, ENEMY);
    if (c?.x !== aim?.x || c?.y !== aim?.y) setAim(c);
  }
});

function drop(cancelled) {
  const d = drag;
  drag = null;
  if (!d?.ship) return;
  world.highlight(null);
  if (!placing()) return;
  if (cancelled || (d.moved && !d.ok)) return world.setFleet(fleet);
  if (!d.moved) return turnShip(d.ship, d.grab);
  putShip(d.next);
  sound.tick();
}
canvas.addEventListener('pointerup', () => drop(false));
canvas.addEventListener('pointercancel', () => drop(true));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

addEventListener('keydown', (e) => {
  if (e.target.closest?.('input[type=radio], #code') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (placing() && e.key.toLowerCase() === 'r' && !drag) {
    const s = fleet.find((o) => o.id === lastShip);
    if (s) turnShip(s);
  }
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!canAim()) return;
  if (step) {
    e.preventDefault();
    // Bereits beschossene Felder überspringen
    const c = aim ? { x: aim.x + step[0], y: aim.y + step[1] } : { x: 4, y: 4 };
    for (let i = 0; i < SIZE; i++, c.x += step[0], c.y += step[1]) {
      c.x = (c.x + SIZE) % SIZE;
      c.y = (c.y + SIZE) % SIZE;
      if (match.canFire(c.x, c.y)) return setAim({ ...c });
    }
  } else if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest?.('button, a')) {
    e.preventDefault();
    fire();
  }
});

// ---------- Knöpfe ----------
$('solo').onclick = playSolo;
$('create').onclick = () => openRoom();
$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  const code = cleanCode($('code').value);
  if (code.length !== CODE_LENGTH) return hud.notice(`Ein Raumcode hat ${CODE_LENGTH} Zeichen.`);
  $('code').blur();
  openRoom(code);
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(room.link);
    $('copy').textContent = 'Kopiert';
  } catch {
    // Ohne Zwischenablage-Recht den Link sichtbar machen
    $('lobbyText').textContent = room.link;
    return;
  }
  setTimeout(() => { $('copy').textContent = 'Link kopieren'; }, 1800);
};
$('share').hidden = !navigator.share;
$('share').onclick = () => navigator.share({ title: 'Schiffe versenken', text: 'Seegefecht, 1 gegen 1:', url: room.link }).catch(() => {});
$('cancel').onclick = $('home').onclick = () => toMenu();

$('shuffle').onclick = () => {
  if (!placing()) return;
  fleet = randomFleet();
  world.setFleet(fleet);
  world.highlight(null);
  sound.tick();
};
$('ready').onclick = () => {
  if (!placing()) return;
  drop(true);
  $('ready').disabled = $('shuffle').disabled = true;
  $('ready').textContent = 'Bereit';
  $('placeHint').textContent = 'Warte, bis dein Gegner fertig ist';
  hud.status('Warte auf Gegner');
  match.ready(fleet);
};
$('fire').onclick = fire;
$('rematch').onclick = () => {
  $('rematch').disabled = true;
  $('rematch').textContent = 'Warte …';
  match.rematch();
};
for (const r of document.querySelectorAll('input[name=view]'))
  r.onchange = () => { world.goTo(r.value, 0.9).then(refreshAim); refreshAim(); };

hud.mute(sound.muted);
$('mute').onclick = () => hud.mute(sound.toggle());

// Verlassen erst beim zweiten Tippen
let sure = 0;
$('leave').onclick = () => {
  const b = $('leave');
  if (sure) { clearTimeout(sure); sure = 0; b.classList.remove('sure'); b.textContent = 'Verlassen'; return toMenu(); }
  b.classList.add('sure');
  b.textContent = 'Aufgeben?';
  sure = setTimeout(() => { sure = 0; b.classList.remove('sure'); b.textContent = 'Verlassen'; }, 2500);
};

// ---------- Start ----------
if (import.meta.env.DEV) window.__sv = { world, hud, get match() { return match; }, get room() { return room; }, get ai() { return ai; }, get fleet() { return fleet; }, get waiting() { return waiting; }, setAim, fire, CELL };
world.showMenu();
world.start();
const invited = cleanCode(new URLSearchParams(location.search).get('join'));
if (invited) {
  if (invited.length === CODE_LENGTH) openRoom(invited);
  else hud.notice('Der Einladungslink ist unvollständig.');
}

// Vignette über dem Wasser, Ring unter dem Finger auf den Knöpfen.
atmosphere({ after: $('sea'), grid: false, motes: 0 });
tapGlow('.btn');
