import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import '@fontsource/ibm-plex-mono/latin-500';
import './style.css';
import { LAB } from './balance.js';
import { World } from './world.js';
import { arm, pick } from './waves.js';
import { cast, SKILL_KEYS } from './skills.js';
import { draw, take, loadout, refresh } from './upgrades.js';
import { TRACKS, MILESTONES, buy, nextCost, settle, startWeapons, unlockName, emptyLab } from './meta.js';
import { Loop, Renderer } from './renderer.js';
import { bake } from './sprites.js';
import { Arena } from './arena.js';
import { createEffects } from './particles.js';
import { createSound } from './audio.js';
import { createInput } from './input.js';
import { createSave } from './save.js';
import { createHud } from './hud.js';
import { icon } from './icons.js';
import { $, NUMBER, clock, el, replay, openSheet, closeSheet, sheetOpen, pressEscape, upgradeCard, trackCard, kitList } from './ui.js';

const { body } = document;
const AIM = 'schwarmkern:aimMode'; // wie im alten Spiel

const sound = createSound();
const save = createSave();
const renderer = new Renderer($('game'));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const setCalm = () => { renderer.fx.calm = calm.matches; };
calm.addEventListener('change', setCalm);
setCalm();

/** 'demo' hinter dem Menü, 'run' im Spiel, 'halt' bei offenem Fenster, 'dying' und 'end' nach dem Aus */
let mode = 'demo';
let endIn = 0;
let choices = [];

// ---------- Meldungen aus der Spielwelt ----------
const toast = (text, sub = '') => { $('toast').innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`; replay($('toast'), 'on'); };
const ui = {
  flash(kind) { const e = $('flash'); e.className = 'flash'; replay(e, kind); },
  alarm() { replay($('alarm'), 'on'); },
  boss(e) { $('bossName').textContent = e.name; $('bossbar').classList.add('on'); },
  phase(e) { toast(`Phase ${e.phase + 1}`, `${e.name} ruft den Schwarm`); },
  bossDown(e, gain) { $('bossbar').classList.remove('on'); toast(`${e.name} besiegt`, `+${gain} Kern-Splitter`); },
  wave(n, overload) { if (n % 5) toast(`Welle ${n}`, overload ? 'Überladen: Gegner +30\u00a0%, Splitter +60\u00a0%' : ''); },
  cleared(n) { if (n % 5) toast('Welle überstanden', 'Sammle ein, was liegt'); },
  pay(n) { $('gain').textContent = `Welle ${n} erreicht: +${n} Kern-Splitter`; replay($('gain'), 'on'); },
  arm() {},
};
const quiet = new Proxy({}, { get: () => () => {} });
const effects = createEffects(renderer.fx, sound, ui);
const demoEffects = createEffects(renderer.fx, quiet, quiet);
const world = new World(effects);

function useSkill(key) {
  if (mode !== 'run') return;
  if (!cast(world, key)) hud.deny(key);
}
const armNext = () => { if (mode === 'run') arm(world); };
const hud = createHud({ onSkill: useSkill, onArm: armNext });
const KEYS = { Digit1: 'emp', Numpad1: 'emp', KeyQ: 'emp', Digit2: 'over', Numpad2: 'over', KeyE: 'over', Digit3: 'stasis', Numpad3: 'stasis', Space: 'stasis' };

const input = createInput({
  surface: $('game'),
  sticks: { move: $('stickMove'), aim: $('stickAim') },
  active: () => mode === 'run',
  onKey(e) {
    if (e.code === 'KeyM') return toggleMute();
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (mode === 'run') pause(); else pressEscape();
      return;
    }
    if (choices.length) { if (/^(Digit|Numpad)[1-3]$/.test(e.code)) choices[+e.code.slice(-1) - 1]?.(); return; }
    if (mode !== 'run') return;
    if (KEYS[e.code]) { useSkill(KEYS[e.code]); e.preventDefault(); } else if (e.code === 'KeyR') armNext();
  },
});

// ---------- Ablauf eines Laufs ----------
function levelUp() {
  mode = 'halt';
  hud.draw(world, 1);
  input.release();
  sound.levelUp();
  sound.music(true, true);
  world.levelUps--;
  const { p } = world, first = p.level === 1;
  // Der Finger liegt oft noch auf dem Bildschirm: kurz nichts annehmen.
  const openAt = performance.now(), list = draw(p, 3);
  const pickCard = (c) => () => {
    if (performance.now() - openAt < 350) return;
    take(world, c);
    p.safe = 0.6;
    sound.choose();
    choices = [];
    closeSheet();
    if (world.levelUps > 0) levelUp(); else resume();
  };
  const cards = list.map((c, i) => { const b = upgradeCard(c, i + 1); b.onclick = pickCard(c); return b; });
  openSheet('level', first ? 'Startkapital' : `Stufe ${p.level - world.levelUps}`, list[0].kind === 'evo' ? 'Eine Waffe ist bereit für ihre Evolution.' : 'Wähle eine Verstärkung.', { cards });
  choices = list.map(pickCard);
}
function pause() {
  if (mode !== 'run') return;
  mode = 'halt';
  input.release();
  sound.music(true, true);
  const on = () => { closeSheet(); resume(); };
  const kit = el('ul', 'gear');
  kit.append(...kitList(loadout(world.p)));
  openSheet('pause', 'Pause', '', {
    stats: [['Zeit', clock(world.time)], ['Welle', world.wave], ['Splitter', NUMBER.format(world.splinters)]],
    more: [kit],
    actions: [{ label: 'Weiter', primary: true, go: on }, { label: 'Lauf beenden', go: () => { closeSheet(); finish(); } }],
    esc: on,
  });
}
function resume() {
  mode = 'run';
  sound.music(true);
}
let lastRun = null;
function finish() {
  mode = 'end';
  $('bossbar').classList.remove('on');
  $('edge').classList.remove('on');
  $('arm').hidden = true;
  sound.music(false);
  const { time, kills, p, tally, splinters } = world, { record, fresh } = settle(save.lab, world);
  save.store();
  const best = save.lab.best;
  lastRun = {
    text: `${record ? '<b>Neuer Rekord!</b> ' : `Dein Rekord: Welle ${best.wave} in ${clock(best.time)}. `}Du bringst <b>${NUMBER.format(splinters)}</b> Kern-Splitter ins Labor, dort liegen jetzt <b>${NUMBER.format(save.lab.splinters)}</b>.`,
    stats: [['Welle', tally.wave], ['Überlebt', clock(time)], ['Stufe', p.level], ['Kills', NUMBER.format(kills)], ['Elite', tally.elites], ['Splitter', `+${NUMBER.format(splinters)}`]],
    more: fresh.map((m) => el('p', 'unlock', `${icon('check')}<span><b>Meilenstein: ${m.name}</b>${m.reward}</span>`)),
  };
  if (fresh.length) sound.fanfare();
  refreshMenu();
  showResult();
}
function showResult() {
  openSheet('over', 'Kern erloschen', lastRun.text, {
    stats: lastRun.stats,
    more: lastRun.more,
    actions: [
      { label: 'Nochmal spielen', primary: true, wide: true, go: start },
      { label: 'Zurück zum Gaming-Hub', wide: true, href: '../gaming.html' },
      { label: 'Kern-Labor', go: () => openLab(showResult) },
      { label: 'Menü', go: toMenu },
    ],
    esc: toMenu,
  });
}
function start() {
  closeSheet();
  if (!renderer.art) return;
  body.dataset.screen = 'play';
  world.fx = effects;
  world.reset(save.lab);
  world.aimMode = aim;
  renderer.fx.clear();
  renderer.follow(world.p, 0, true);
  input.release();
  for (const id of ['bossbar', 'alarm', 'toast', 'gain']) $(id).classList.remove('on');
  hud.clear();
  resume();
  hud.draw(world, 1);
  sound.choose();
}
function toMenu() {
  closeSheet();
  body.dataset.screen = 'menu';
  mode = 'demo';
  startDemo();
  refreshMenu();
}

// ---------- Kern-Labor ----------
function openLab(back) {
  const { lab } = save, again = () => { const { scrollTop } = $('sheet'); openLab(back); $('sheet').scrollTop = scrollTop; };
  const cards = TRACKS.map((t) => trackCard(t, lab.tracks[t.key] || 0, LAB[t.key].costs.length, nextCost(lab, t.key), lab.splinters, () => {
    if (!buy(lab, t.key)) return;
    save.store();
    sound.coin();
    sound.choose();
    refreshMenu();
    again();
  }));
  const open = startWeapons(lab), arms = el('div', 'starts');
  arms.setAttribute('role', 'radiogroup');
  arms.setAttribute('aria-label', 'Startwaffe');
  for (const key of ['plasma', ...MILESTONES.filter((m) => m.weapon).map((m) => m.weapon)]) {
    const { weapon, by } = unlockName(key), free = open.includes(key);
    const b = el('button', '', `<b>${weapon}</b>${free ? '' : `<small>${by}</small>`}`);
    b.type = 'button';
    b.disabled = !free;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', lab.start === key);
    b.onclick = () => { lab.start = key; save.store(); sound.choose(); again(); };
    arms.append(b);
  }
  const goals = el('ul', 'goals');
  goals.append(...MILESTONES.map((m) => {
    const got = lab.milestones[m.key], share = m.goal ? Math.min(1, m.now(lab) / m.goal) : 0;
    return el('li', got ? 'got' : '', `${icon(got ? 'check' : 'aim')}<span><b>${m.name}</b>${m.reward}</span>${!got && m.goal ? `<i class="bar"><b style="transform:scaleX(${share})"></b></i><small>${NUMBER.format(m.now(lab))} von ${NUMBER.format(m.goal)}</small>` : ''}`);
  }));
  openSheet('lab', 'Kern-Labor', `Du hast <b class="funds">${icon('splinter')}${NUMBER.format(lab.splinters)}</b> Kern-Splitter. Alles hier gilt für jeden neuen Lauf.`, {
    cards,
    more: [el('h3', '', 'Startwaffe'), arms, el('h3', '', `Meilensteine <span>${Object.keys(lab.milestones).length} von ${MILESTONES.length}</span>`), goals],
    actions: [{ label: 'Zurück', go: back, primary: true }],
    esc: back,
  });
}

// ---------- Menü ----------
let aim = 'auto';
try { aim = localStorage.getItem(AIM) === 'manual' ? 'manual' : 'auto'; } catch { /* privater Modus */ }
function setAim(m) {
  aim = m;
  input.state.manual = m === 'manual';
  for (const b of document.querySelectorAll('[data-aim]')) b.setAttribute('aria-checked', b.dataset.aim === m);
  try { localStorage.setItem(AIM, m); } catch { /* privater Modus */ }
}
setAim(aim);
for (const b of document.querySelectorAll('[data-aim]')) b.onclick = () => setAim(b.dataset.aim);

function refreshMenu() {
  const { lab } = save, { best } = lab;
  $('best').hidden = !best.wave;
  $('best').innerHTML = `Rekord: <b>Welle ${best.wave}</b> in ${clock(best.time)}, höchstens ${NUMBER.format(best.kills)} Kills`;
  $('purse').innerHTML = `${icon('splinter')}${NUMBER.format(lab.splinters)}`;
  // Leuchtet, sobald sich etwas kaufen lässt
  $('openLab').classList.toggle('glow', TRACKS.some((t) => { const c = nextCost(lab, t.key); return c !== null && c <= lab.splinters; }));
  $('saved').textContent = save.blocked ? 'Dieser Browser erlaubt kein Speichern. Dein Fortschritt geht beim Schließen verloren.' : 'Dein Fortschritt liegt in diesem Browser.';
}
$('openLab').onclick = () => openLab(closeSheet);
$('start').onclick = start;
$('pause').onclick = pause;

function showMute() {
  $('mute').innerHTML = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.6v4.8h3l4 3.3V4.3l-4 3.3z" fill="currentColor"/>${sound.muted ? '<path d="m13.5 8 4 4m0-4-4 4"/>' : '<path d="M13 7.3a4 4 0 0 1 0 5.4M15.4 5a7.2 7.2 0 0 1 0 10"/>'}</svg>`;
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
}
function toggleMute() { sound.toggle(); showMute(); }
$('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
showMute();

// ---------- Vorführung hinter dem Menü ----------
const pilot = { x: 0, y: 0, aimX: 0, aimY: 0 };
function startDemo() {
  world.fx = demoEffects;
  world.reset(emptyLab());
  world.aimMode = 'auto';
  renderer.fx.clear();
  const { p } = world;
  world.wave = 6;
  world.flow.phase = 'demo';
  Object.assign(p.weapons, { plasma: 5, saw: 4, chain: 5 });
  p.modules.aim = 3;
  refresh(p);
  for (let i = 0; i < 70; i++) { world.edge(-60 - Math.random() * 200); world.add(pick(world), world.ex, world.ey, i < 2); }
  renderer.follow(p, 0, true);
}
function stepDemo(dt) {
  const t = world.time, { p } = world;
  pilot.x = Math.cos(t * 0.5) * 0.45;
  pilot.y = Math.sin(t * 0.37) * 0.45;
  p.hp = p.maxHp;
  p.xp = world.levelUps = 0;
  if (world.enemies.n < 70) { world.edge(60); world.add(pick(world), world.ex, world.ey); }
  world.update(dt, pilot);
}

// ---------- Ablauf ----------
const loop = new Loop((dt) => {
  if (!renderer.art || sheetOpen()) return; // Bei offenem Fenster steht das Bild
  world.viewW = renderer.viewW;
  world.viewH = renderer.viewH;
  // Hit-Stop: Bei schweren Treffern hält die Welt kurz inne, Funken und Kamera laufen weiter.
  const { fx } = renderer, held = fx.freeze > 0;
  fx.freeze = Math.max(0, fx.freeze - dt);
  if (mode === 'run') {
    // Lange Schritte teilen, damit schnelle Schüsse nichts überspringen
    const n = dt > 1 / 40 ? 2 : 1, step = (held ? dt * 0.06 : dt) / n;
    for (let i = 0; i < n && !world.over; i++) world.update(step, input.state);
    hud.draw(world, dt);
    sound.heat(world.boss ? 1 : Math.min(0.9, world.wave * 0.08 + (world.enemies.n / 500) * 0.4 - (world.flow.phase === 'rest' ? 0.2 : 0)));
  } else if (mode === 'demo') stepDemo(dt);
  renderer.follow(world.p, dt);
  if (!world.over) renderer.thrust(world.p, dt);
  fx.update(held ? dt * 0.35 : dt);
  renderer.draw(world, dt, true);
  if (mode === 'run') {
    if (world.over) { mode = 'dying'; endIn = 1.5; sound.music(false); hud.draw(world, 1); input.release(); }
    else if (world.levelUps > 0) levelUp();
  } else if (mode === 'dying' && (endIn -= dt) <= 0) finish();
  loop.watching = mode === 'run' || mode === 'demo';
}, (fps) => { if (renderer.judge(fps)) loop.reset(); });

let baking = 0;
async function prepare() {
  const job = ++baking, scale = renderer.bakeScale;
  const art = await bake(scale, (k) => { if (!renderer.art) $('start').textContent = `Lädt … ${Math.round(k * 100)} %`; });
  if (job !== baking) return;
  renderer.art = art;
  loop.reset();
}
let resizing = 0;
function resized() {
  renderer.resize();
  if (!renderer.art) return;
  renderer.arena = new Arena(renderer.s);
  if (mode === 'halt' || mode === 'end') renderer.draw(world, 0, false);
  clearTimeout(resizing);
  // Bei deutlich anderer Größe werden die Figuren passend neu gemalt.
  resizing = setTimeout(() => { if (Math.abs(renderer.bakeScale / renderer.art.scale - 1) > 0.02) prepare(); }, 500);
}
addEventListener('resize', resized);
const setQuality = renderer.setQuality.bind(renderer);
renderer.setQuality = (n) => { const { s } = renderer; setQuality(n); if (renderer.s !== s) resized(); };

const away = () => { if (mode === 'run') pause(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
addEventListener('blur', away);
const touch = matchMedia('(pointer: coarse)');
const setTouch = () => body.classList.toggle('touch', touch.matches);
touch.addEventListener('change', setTouch);
setTouch();
if (touch.matches) renderer.fx.quality = 0.6;
document.addEventListener('contextmenu', (e) => e.preventDefault());

refreshMenu();
prepare().then(() => {
  renderer.arena = new Arena(renderer.s);
  startDemo();
  $('start').disabled = false;
  $('start').textContent = 'Lauf starten';
  loop.start();
});

if (import.meta.env.DEV) window.dev = { world, renderer, loop, save, take, hud, get mode() { return mode; }, set mode(m) { mode = m; } };
