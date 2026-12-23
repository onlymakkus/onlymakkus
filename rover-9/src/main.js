import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import '@fontsource/ibm-plex-mono/latin-600';
import './style.css';
import { Game } from './game.js';
import { Renderer } from './renderer.js';
import { Ui } from './ui.js';
import { createSound } from './audio.js';
import { createInput } from './input.js';
import { LOGS } from './story.js';
import * as storage from './storage.js';

const $ = (id) => document.getElementById(id);
const { body } = document;
const sound = createSound(), renderer = new Renderer($('view')), ui = new Ui(sound), fx = renderer.fx;

let game, sheet = 'menu', inMenu = true;

// ---------- Ereignisse aus dem Spiel ----------
const on = {
  sound: (name) => sound.play(name),
  burst: (o) => fx.burst(o),
  ring: (o) => fx.ring(o),
  arc: (o) => fx.arc(o),
  ghost: (o) => fx.ghost(o),
  dust: (o) => fx.dust(o),
  hearts: (o) => fx.love(o),
  shake: (n) => { renderer.shake = Math.max(renderer.shake, n); },
  jump: () => renderer.jump(game.player),
  zone: (z) => ui.place(game.def.zones[z].name),
  note: (text) => ui.note(text),
  save: () => storage.store(game.save),
  talk: (t) => { ui.talk(t); body.classList.toggle('talking', !!t); input.clear(); },
  cut: (c) => { body.classList.toggle('cut', !!c); if (!c) ui.caption(''); input.clear(); },
  caption: (text) => ui.caption(text),
  bench: (open) => { if (open) { ui.bench(game, buy); show('bench'); } else show(null); },
  ship: (open) => { if (open) { ui.ship(game, (id) => game.travel(id)); show('ship'); } else if (sheet === 'ship') show(null); },
  sector: () => { if (game) enter(); },
  end: () => { ui.stats(game.save); show('end'); },
};
/** Neuer Sektor: Boden, Karte und Klang wechseln */
function enter() { renderer.enter(game); sound.mood(game.def.id); ui.last = {}; }
const emit = (type, data) => { if (!inMenu || type === 'save') on[type]?.(data); };
function buy(id) {
  if (!game.buy(id)) return;
  ui.bench(game, buy);
  // Tastatur-Nutzer bleiben auf derselben Zeile.
  ($('upgrades').querySelector(`[data-id="${id}"]:not(:disabled)`) || $('benchClose')).focus();
}

// ---------- Fenster ----------
function show(name) {
  sheet = name;
  ui.open(name);
  body.classList.toggle('playing', !name);
  input.clear();
}
function start(save) {
  inMenu = false;
  game = new Game(save, emit);
  enter();
  ui.notes.length = 0;
  ui.talk(null);
  ui.caption('');
  body.classList.remove('talking', 'cut');
  show(null);
  storage.store(save);
}
function menu() {
  if (game && !inMenu) game.keep();
  inMenu = true;
  const save = storage.load();
  game = new Game(save || storage.fresh(), emit);
  enter();
  ui.talk(null);
  body.classList.remove('talking', 'cut');
  $('resume').hidden = !save;
  $('fresh').classList.toggle('primary', !save);
  $('fresh').toggleAttribute('data-first', !save);
  show('menu');
}
/** Neues Spiel löscht den alten Stand, deshalb zweimal drücken. */
function armed(button, action) {
  const label = button.textContent;
  let timer = 0;
  const calm = () => { clearTimeout(timer); timer = 0; button.textContent = label; button.classList.remove('sure'); };
  button.addEventListener('click', () => {
    if (timer || !storage.load()) { calm(); action(); return; }
    button.textContent = 'Alten Spielstand löschen?';
    button.classList.add('sure');
    timer = setTimeout(calm, 3500);
  });
  button.addEventListener('blur', () => timer && calm());
}
const pause = (open) => { if (open && !sheet) { game.keep(); $('codexCount').textContent = `${game.save.logs.length}/${Object.keys(LOGS).length}`; show('pause'); } else if (!open && sheet === 'pause') show(null); };

$('resume').addEventListener('click', () => start(storage.load() || storage.fresh()));
for (const id of ['fresh', 'pauseFresh', 'endFresh']) armed($(id), () => { storage.wipe(); start(storage.fresh()); });
let codexFrom = null;
const codex = (open) => {
  if (open) { codexFrom = sheet; ui.codex(game.save); show('codex'); } else show(codexFrom);
};
$('openCodex').addEventListener('click', () => codex(true));
$('codexClose').addEventListener('click', () => codex(false));
$('shipClose').addEventListener('click', () => game.closeShip());
$('continue').addEventListener('click', () => pause(false));
$('toMenu').addEventListener('click', menu);
$('explore').addEventListener('click', () => show(null));
$('benchClose').addEventListener('click', () => game.closeBench());
$('pauseBtn').addEventListener('click', () => pause(true));
$('talk').addEventListener('click', () => ui.next(game));

function drawMute() {
  $('mute').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5z" fill="currentColor"/>${sound.muted ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'}</svg>`;
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
  $('mute').setAttribute('aria-pressed', String(sound.muted));
}
const mute = () => { sound.toggle(); drawMute(); };
$('mute').addEventListener('click', () => { mute(); $('mute').blur(); });
drawMute();

const input = createInput({
  canvas: $('view'), stick: $('stick'), buttons: [...document.querySelectorAll('[data-act]')],
  active: () => sheet || game.mode,
  onTouch: (yes) => { renderer.touch = yes; body.classList.toggle('touch', yes); },
  onMenu: () => { if (sheet === 'bench') game.closeBench(); else if (sheet === 'ship') game.closeShip(); else if (sheet === 'codex') codex(false); else if (sheet === 'menu') return; else if (sheet === 'end') show(null); else pause(sheet !== 'pause'); },
  onMute: mute,
  onCodex: () => { if (sheet === 'codex') codex(false); else if (!sheet && game.mode === 'play') { game.keep(); codex(true); } },
  onNext: () => ui.next(game),
  spotAt: (px, py) => { const s = game.spot(), at = renderer.toWorld(px, py); return s && Math.hypot(s.x - at.x, s.y - 22 - at.y) < 58; },
});
if (matchMedia('(pointer: coarse)').matches) { renderer.touch = true; body.classList.add('touch'); }

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const setCalm = () => { renderer.calm = fx.calm = calm.matches; };
calm.addEventListener('change', setCalm);
setCalm();

// ---------- Schleife ----------
let resizing = 0;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => { renderer.resize(); still = 2; }, 80); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !inMenu) { game.keep(); if (game.mode === 'play') pause(true); } });
addEventListener('pagehide', () => { if (!inMenu) game.keep(); });

const idle = { mx: 0, my: 0 };
let last = 0, still = 2;
const pace = { sum: 0, n: 0, tries: 0, before: 0 };

/** Dauerhaft unter 50 Bildern pro Sekunde? Dann mit weniger Pixeln weiter, höchstens dreimal. */
function watch(ms) {
  if (ms > 250 || renderer.busy) return; // Vorausgezeichneter Boden zählt nicht als langsamer Rechner
  pace.sum += ms;
  if (++pace.n < 90) return;
  const mean = pace.sum / pace.n;
  pace.sum = pace.n = 0;
  if (mean < 20 || pace.tries >= 3) return;
  // Hat der letzte Schritt nichts gebracht (etwa Energiesparmodus mit 30 Hz), bringt der nächste auch nichts.
  if (pace.tries && mean > pace.before * 0.92) { pace.tries = 3; return; }
  pace.before = mean;
  pace.tries++;
  renderer.relax();
}

function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last;
  last = now;
  // Nach einem Hänger geht es normal weiter, verlorene Zeit wird nicht in einem Sprung nachgeholt.
  const dt = Math.min(ms / 1000, 1 / 24);
  if (inMenu) {
    game.t += dt;
    renderer.draw(game, dt, false);
    watch(ms);
    sound.tick(false);
    return;
  }
  // Hinter Pause, Werkbank und Abspann steht das Bild. So kostet die Glas-Unschärfe nichts.
  if (sheet) { if (still > 0) { still--; renderer.draw(game, 0, false); } sound.tick(false); return; }
  still = 2;
  const state = game.mode === 'play' ? input.read((x, y) => renderer.toWorld(x, y)) : idle;
  // Große Schritte halbieren, damit nichts durch Wände rutscht
  const parts = dt > 1 / 50 ? 2 : 1;
  for (let i = 0; i < parts && !sheet; i++) game.update(dt / parts, i ? { ...state, dash: false, act: false } : state);
  renderer.draw(game, dt);
  ui.hud(game, dt);
  ui.type(dt);
  sound.tick(true);
  watch(ms);
}

menu();
if (import.meta.env.DEV) window.rover = { get game() { return game; }, renderer, ui, start, storage, show };
// Schrift für Landeplattform und Schilder ist erst jetzt sicher da.
Promise.race([document.fonts.load('800 92px "Big Shoulders Display"'), new Promise((r) => setTimeout(r, 1500))]).then(() => { renderer.resize(); still = 2; });
requestAnimationFrame((now) => { last = now; frame(now); });
