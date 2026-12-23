import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import '@fontsource/ibm-plex-mono/latin-500';
import './style.css';
import { World, WAVE, MAX_ENEMIES, isBossWave, fragments } from './entities.js';
import { Loop, Renderer } from './engine.js';
import { bake } from './sprites.js';
import { Arena } from './arena.js';
import { createEffects } from './particles.js';
import { createSound } from './audio.js';
import { createInput } from './input.js';
import { createSave } from './save.js';
import { icon } from './icons.js';
import { draw, META, TALENTS, buyTier, buyTalent, talentOpen, emptyMeta } from './upgrades.js';

const $ = (id) => document.getElementById(id);
const { body } = document;
const AIM = 'schwarmkern:aimMode'; // wie im alten Spiel
const NUMBER = new Intl.NumberFormat('de-DE');
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
const TINTS = { gun: '#ff8a4f', rate: '#ff8a4f', multi: '#ff8a4f', pierce: '#ff8a4f', saw: '#ffb46b', laser: '#ff7a5c', chain: '#8fe6ff', nova: '#bd92ff', shield: '#7fe9ff', emp: '#7fe9ff', gravity: '#ffa45e', crush: '#ffa45e', hp: '#ff8b9d', speed: '#9fb8ff', pickup: '#5fe6d6', repair: '#9be3a6' };

const sound = createSound();
const save = createSave();
const renderer = new Renderer($('game'));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const setCalm = () => { renderer.fx.calm = calm.matches; };
calm.addEventListener('change', setCalm);
setCalm();

/** 'demo' hinter dem Menü, 'run' im Spiel, 'halt' bei offenem Fenster, 'end' nach dem Aus */
let mode = 'demo';
let endIn = 0;
let choices = [];

// ---------- Meldungen aus der Spielwelt ----------
function replay(el, name) {
  el.classList.remove(name);
  void el.offsetWidth;
  el.classList.add(name);
}
const toast = (text) => { if (mode === 'demo') return; $('toast').textContent = text; replay($('toast'), 'on'); };
const ui = {
  toast,
  flash(kind) { if (mode === 'demo') return; const el = $('flash'); el.className = 'flash'; replay(el, kind); },
  alarm() { replay($('alarm'), 'on'); },
  boss(e) { $('bossName').textContent = e.name; $('bossbar').classList.add('on'); },
  bossDown(e, gain, queen) {
    $('bossbar').classList.remove('on');
    toast(`${e.name} besiegt: +${gain} ${queen ? 'Kernkristall' + (gain > 1 ? 'e' : '') : 'Bruchstücke'}`);
  },
  wave(n) { toast(`Welle ${n}`); },
};
const quiet = new Proxy({}, { get: () => () => {} });
const effects = createEffects(renderer.fx, sound, ui);
const demoEffects = createEffects(renderer.fx, quiet, quiet);
const world = new World(effects);

const input = createInput({
  surface: $('game'),
  sticks: { move: $('stickMove'), aim: $('stickAim') },
  active: () => mode === 'run',
  onKey(e) {
    if (e.code === 'KeyM') return toggleMute();
    if (choices.length && /^(Digit|Numpad)[1-4]$/.test(e.code)) return choices[+e.code.slice(-1) - 1]?.();
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (mode === 'run') pause();
      else if (escape) escape();
      return;
    }
    if (e.code === 'Space' && mode === 'run') { input.state.emp = true; e.preventDefault(); }
  },
});

// ---------- Fenster ----------
/** Was Esc im offenen Fenster tut */
let escape = null;
function openSheet(kind, title, text, { stats = [], cards = [], actions = [], esc = null } = {}) {
  const sheet = $('sheet');
  sheet.dataset.kind = kind;
  $('sheetTitle').textContent = title;
  $('sheetText').innerHTML = text;
  $('sheetStats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('cards').replaceChildren(...cards);
  $('actions').replaceChildren(...actions.map(({ label, go, href, primary, wide }) => {
    const el = document.createElement(href ? 'a' : 'button');
    el.className = `btn${primary ? ' primary' : ''}${wide ? ' wide' : ''}`;
    el.textContent = label;
    if (href) el.href = href; else { el.type = 'button'; el.onclick = go; }
    return el;
  }));
  escape = esc;
  choices = [];
  $('veil').hidden = false;
  sheet.scrollTop = 0;
  sheet.focus({ preventScroll: true });
}
function closeSheet() {
  $('veil').hidden = true;
  escape = null;
  choices = [];
  document.activeElement?.blur();
}
function card({ icon: name, name: title, group, text }, index) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'card';
  el.style.setProperty('--tint', TINTS[name]);
  el.innerHTML = `${icon(name)}${group ? `<em>${group}</em>` : ''}<strong>${title}</strong><p>${text}</p>${index ? `<kbd>${index}</kbd>` : ''}`;
  return el;
}

function levelUp() {
  mode = 'halt';
  drawHud(1);
  input.release();
  sound.levelUp();
  sound.music(true, true);
  world.levelUps--;
  const { p } = world, level = p.level - world.levelUps;
  // Der Finger liegt oft noch auf dem Bildschirm: kurz nichts annehmen.
  const openAt = performance.now();
  const list = draw(p, world.taken, level % 5 === 0 ? 4 : 3);
  const pick = (c) => () => {
    if (performance.now() - openAt < 350) return;
    c.apply(p);
    world.taken[c.key] = (world.taken[c.key] || 0) + 1;
    sound.choose();
    closeSheet();
    if (world.levelUps > 0) levelUp(); else resume();
  };
  const cards = list.map((c, i) => { const el = card(c, i + 1); el.onclick = pick(c); return el; });
  openSheet('level', `Stufe ${level}`, 'Wähle eine Verstärkung.', { cards });
  choices = list.map(pick);
}
function pause() {
  if (mode !== 'run') return;
  mode = 'halt';
  input.release();
  sound.music(true, true);
  openSheet('pause', 'Pause', '', {
    stats: [['Zeit', clock(world.time)], ['Stufe', world.p.level], ['Abgewehrt', NUMBER.format(world.kills)]],
    actions: [{ label: 'Weiter', primary: true, go: () => { closeSheet(); resume(); } }, { label: 'Lauf beenden', go: () => { closeSheet(); finish(); } }],
    esc: () => { closeSheet(); resume(); },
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
  sound.music(false);
  const { time, kills, p } = world;
  const loot = { fragments: fragments(time, kills, p.level), bruchstuecke: world.shards, kernkristalle: world.crystals };
  const top = save.record({ time, level: p.level, kills });
  save.gain(loot).then(refreshMenu);
  const extra = [[loot.bruchstuecke, 'Bruchstücke'], [loot.kernkristalle, loot.kernkristalle === 1 ? 'Kernkristall' : 'Kernkristalle']].filter(([n]) => n).map(([n, t]) => `, <b>${n}</b> ${t}`).join('');
  lastRun = {
    text: `${top ? '<b>Neuer Rekord!</b> ' : `Dein Rekord: ${clock(save.best.time)}. `}Beute: <b>${loot.fragments}</b> Kernfragmente${extra}.`,
    stats: [['Überlebt', clock(time)], ['Welle', world.wave], ['Stufe', p.level], ['Abgewehrt', NUMBER.format(kills)], ['Eingesogen', NUMBER.format(p.absorbed)]],
  };
  showResult();
}
function showResult() {
  openSheet('over', 'Kern erloschen', lastRun.text, {
    stats: lastRun.stats,
    actions: [
      { label: 'Nochmal spielen', primary: true, wide: true, go: start },
      { label: 'Zurück zum Gaming-Hub', wide: true, href: '../gaming.html' },
      { label: 'Ausbau', go: () => openForge(showResult) },
      { label: 'Talente', go: () => openTalents(showResult) },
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
  world.reset(save.ready ? save.meta : emptyMeta());
  world.aimMode = aim;
  renderer.fx.clear();
  renderer.follow(world.p, 0, true);
  input.release();
  $('bossbar').classList.remove('on');
  $('alarm').classList.remove('on');
  hud.clear();
  resume();
  sound.choose();
}
function toMenu() {
  closeSheet();
  body.dataset.screen = 'menu';
  mode = 'demo';
  startDemo();
  refreshMenu();
}

// ---------- Ausbau und Talente ----------
const offline = 'Dein gespeicherter Stand ist gerade nicht erreichbar. Kaufen geht wieder, sobald die Verbindung steht. Deine Beute geht nicht verloren.';
function shopCard(item, { owned, open, price, pips, buy }) {
  const el = card(item);
  el.classList.toggle('owned', owned);
  el.disabled = !open;
  el.insertAdjacentHTML('beforeend', `${pips ? `<div class="pips" role="img" aria-label="${pips[0]} von ${pips[1]}">${Array.from({ length: pips[1] }, (_, i) => `<i${i < pips[0] ? ' class="on"' : ''}></i>`).join('')}</div>` : ''}<span class="price">${price}</span>`);
  el.onclick = buy;
  return el;
}
function openForge(back) {
  const { meta } = save;
  openSheet('forge', 'Ausbau', save.ready ? `Gilt für jeden neuen Lauf. Du hast <b>${NUMBER.format(meta.fragments)}</b> Kernfragmente.` : offline, {
    cards: META.map((u) => {
      const tier = meta.tiers[u.key] || 0, full = tier >= u.max, cost = full ? 0 : u.cost(tier);
      return shopCard(u, {
        owned: full, open: save.ready && !full && meta.fragments >= cost, price: full ? 'Voll ausgebaut' : `${cost} Fragmente`, pips: u.max > 1 ? [tier, u.max] : null,
        buy() { if (buyTier(meta, u.key)) bought(() => openForge(back)); },
      });
    }),
    actions: [{ label: 'Zurück', go: back, primary: true }],
    esc: back,
  });
}
function openTalents(back) {
  const { meta } = save, cards = [];
  for (const [branch, unit, from] of [['bruchstuecke', 'Bruchstücke', 'von Minibossen, alle 5 Wellen'], ['kernkristalle', 'Kernkristalle', 'von Königinnen, alle 10 Wellen']]) {
    const h = document.createElement('h3');
    h.innerHTML = `${unit}: ${NUMBER.format(meta[branch])} <span>${from}</span>`;
    cards.push(h, ...TALENTS[branch].map((t, i) => {
      const owned = meta.talentTiers[t.key] > 0, open = talentOpen(meta, branch, i);
      return shopCard(t, {
        owned, open: save.ready && !owned && open && meta[branch] >= t.cost,
        price: owned ? 'Freigeschaltet' : open ? `${t.cost} ${unit}` : `Erst „${TALENTS[branch][i - 1].name}“ freischalten`,
        buy() { if (buyTalent(meta, branch, i)) bought(() => openTalents(back)); },
      });
    }));
  }
  openSheet('talents', 'Talente', save.ready ? 'Bosse lassen eigene Währungen fallen. Talente bleiben für immer.' : offline, { cards, actions: [{ label: 'Zurück', go: back, primary: true }], esc: back });
}
function bought(again) {
  sound.choose();
  save.store();
  const { scrollTop } = $('sheet');
  again();
  $('sheet').scrollTop = scrollTop;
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
  const { best } = save;
  $('best').hidden = !best.time;
  $('best').innerHTML = `Rekord: <b>${clock(best.time)}</b>, Stufe ${best.level}, ${NUMBER.format(best.kills)} abgewehrt`;
  $('saved').textContent = !save.name ? 'Ausbau und Talente werden nur in diesem Browser gespeichert.'
    : save.ready ? `Angemeldet als ${save.name}. Ausbau und Talente liegen in deinem Profil.` : 'Dein Profil ist gerade nicht erreichbar.';
}
const closeToMenu = () => closeSheet();
document.querySelector('[data-open=forge]').onclick = () => openForge(closeToMenu);
document.querySelector('[data-open=talents]').onclick = () => openTalents(closeToMenu);
$('start').onclick = start;
$('pause').onclick = pause;
$('empIcon').innerHTML = icon('emp');
$('emp').addEventListener('pointerdown', (e) => { e.preventDefault(); if (mode === 'run') input.state.emp = true; });

function showMute() {
  $('mute').innerHTML = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.6v4.8h3l4 3.3V4.3l-4 3.3z" fill="currentColor"/>${sound.muted ? '<path d="m13.5 8 4 4m0-4-4 4"/>' : '<path d="M13 7.3a4 4 0 0 1 0 5.4M15.4 5a7.2 7.2 0 0 1 0 10"/>'}</svg>`;
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
}
function toggleMute() { sound.toggle(); showMute(); }
$('mute').onclick = (e) => { toggleMute(); e.currentTarget.blur(); };
showMute();

// ---------- HUD: Es wird nur angefasst, was sich geändert hat ----------
const hud = new Map();
function text(id, value) { if (hud.get(id) !== value) { hud.set(id, value); $(id).textContent = value; } }
function fill(id, value, axis = 'X') {
  const v = Math.round(Math.max(0, Math.min(1, value)) * 400) / 400;
  if (hud.get(id) !== v) { hud.set(id, v); $(id).style.transform = `scale${axis}(${v})`; }
}
function toggle(id, name, on) { const k = `${id}.${name}`; if (hud.get(k) !== on) { hud.set(k, on); $(id).classList.toggle(name, on); } }
let hudIn = 0;
function drawHud(dt) {
  const { p, boss } = world, pain = Math.round(Math.max(p.hurt * 0.9, p.hp < p.maxHp * 0.3 && !world.over ? 0.45 + Math.sin(world.time * 5) * 0.2 : 0) * 20) / 20;
  if (hud.get('pain') !== pain) { hud.set('pain', pain); $('pain').style.opacity = pain; $('pain').style.visibility = pain ? 'visible' : 'hidden'; }
  if ((hudIn -= dt) > 0) return;
  hudIn = 0.08;
  const bossWave = isBossWave(world.wave);
  text('time', clock(world.time));
  text('wave', bossWave ? `Welle ${world.wave}: Boss` : `Welle ${world.wave}`);
  toggle('clock', 'boss', bossWave);
  fill('waveBar', bossWave ? 1 : world.waveLeft / WAVE);
  fill('xpBar', p.xp / world.need);
  text('level', p.level);
  text('hp', Math.ceil(p.hp));
  fill('hpBar', p.hp / p.maxHp);
  fill('shieldBar', p.shield.max ? p.shield.hp / p.shield.max : 0);
  text('kills', NUMBER.format(world.kills));
  if (boss) fill('bossHp', boss.hp / boss.maxHp);
  if ($('emp').hidden === p.emp.owned) $('emp').hidden = !p.emp.owned;
  if (p.emp.owned) { fill('empFill', p.emp.charge / p.emp.need, 'Y'); toggle('emp', 'full', p.emp.charge >= p.emp.need); }
  sound.heat(boss ? 1 : Math.min(0.9, world.wave * 0.075 + (world.enemies.n / 1000) * 0.4));
}

// ---------- Vorführung hinter dem Menü ----------
const pilot = { x: 0, y: 0, aimX: 0, aimY: 0, emp: false };
function startDemo() {
  world.fx = demoEffects;
  world.reset(emptyMeta());
  world.aimMode = 'auto';
  renderer.fx.clear();
  const { p } = world;
  world.wave = 6;
  p.hp = p.maxHp = 1e9;
  p.level = 4;
  p.saw.count = 3; p.saw.dmg = 26; p.chain.jumps = 7; p.gun.dmg = 40; p.gun.shots = 3;
  for (let i = 0; i < 90; i++) { world.edge(-60); world.add(world.pick(), world.ex, world.ey); }
  renderer.follow(p, 0, true);
}
function stepDemo(dt) {
  const t = world.time;
  pilot.x = Math.cos(t * 0.5) * 0.45;
  pilot.y = Math.sin(t * 0.37) * 0.45;
  world.waveLeft = WAVE;
  world.levelUps = 0;
  world.update(dt, pilot);
  world.p.level = 4;
}

// ---------- Ablauf ----------
const loop = new Loop((dt) => {
  if (!renderer.art || !$('veil').hidden) return; // Bei offenem Fenster steht das Bild
  world.viewW = renderer.viewW;
  world.viewH = renderer.viewH;
  if (mode === 'run') {
    // Lange Schritte teilen, damit schnelle Schüsse nichts überspringen
    const n = dt > 1 / 40 ? 2 : 1;
    for (let i = 0; i < n && !world.over; i++) { world.update(dt / n, input.state); input.state.emp = false; }
    drawHud(dt);
  } else if (mode === 'demo') stepDemo(dt);
  renderer.follow(world.p, dt);
  if (!world.over) renderer.thrust(world.p, dt);
  renderer.fx.update(dt);
  renderer.draw(world, dt, true);
  if (mode === 'run') {
    if (world.over) { mode = 'dying'; endIn = 1.5; sound.music(false); drawHud(1); input.release(); }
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
save.load().then(refreshMenu);
prepare().then(() => {
  renderer.arena = new Arena(renderer.s);
  startDemo();
  $('start').disabled = false;
  $('start').textContent = 'Lauf starten';
  loop.start();
});

if (import.meta.env.DEV) window.dev = { world, renderer, loop, save, MAX_ENEMIES, get mode() { return mode; }, set mode(m) { mode = m; } };
