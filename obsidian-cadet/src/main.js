import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import './style.css';
import { Game, OVERDRIVE } from './game.js';
import { Renderer } from './renderer.js';
import { AMBER, BUMPER_COLORS, CYAN, MAGENTA, RED, WHITE } from './palette.js';
import { Dmd } from './dmd.js';
import { createSound } from './audio.js';
import { createInput } from './input.js';
import { BUMPERS, CORE, H, RUBBERS, SATELLITES, W } from './table.js';
import { RANKS } from './missions.js';
import * as scores from './scores.js';

const $ = (id) => document.getElementById(id);
const { body } = document;
const sound = createSound(), renderer = new Renderer($('view')), dmd = new Dmd($('dmd')), { fx } = renderer;
const dots = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');

let game, sheet = 'menu', still = 2, last = 0, seen = '';

// ---------- Was das Spiel meldet ----------
const on = {
  flip: () => sound.play('flip'),
  unflip: () => sound.play('unflip'),
  launch: (d) => { sound.play('launch', d); renderer.jolt(2 + 3 * d.power); },
  enter: () => { renderer.flap[1] = 1; },
  wall: (d) => { sound.play('wall', d); if (d.v > 700) fx.burst(d.x, d.y, CYAN, 4, 170, 0.3); },
  tap: (d) => { sound.play('tap', d); if (d.v > 900) fx.burst(d.x, d.y + 8, MAGENTA, 7, 240, 0.35); },
  bumper: (d) => {
    const c = BUMPER_COLORS[d.i], b = BUMPERS[d.i];
    sound.play('bumper', d);
    renderer.pop[d.i] = 1;
    fx.burst(d.x, d.y, c, 16, 400);
    fx.burst(d.x, d.y, WHITE, 5, 260, 0.3);
    fx.ring(b.x, b.y - 8, c, b.r, b.r + 34);
    fx.flash(b.x, b.y, c, 'big');
    renderer.jolt(Math.min(7, 1.5 + d.combo * 0.7));
    if (d.combo >= 5 && d.combo % 5 === 0) dmd.say(`Kombo ×${d.combo}`, { strong: true, time: 1, scene: 'burst' });
  },
  sling: (d) => { sound.play('sling'); renderer.slap[d.i] = 1; fx.burst(d.x, d.y, MAGENTA, 9, 290, 0.4); fx.flash(d.x, d.y, MAGENTA, 'mid'); },
  target: (d) => { sound.play('target', d); renderer.hitGlow[d.n] = 1; fx.burst(d.x, d.y, AMBER, 13, 300); fx.flash(d.x, d.y, AMBER, 'mid', 0.4); fx.ring(d.t.x, d.t.y, AMBER, 6, 34); },
  bank: (side) => { sound.play('bank'); renderer.jolt(6); for (const y of [528, 560, 592]) fx.burst(side ? 438 : 60, y, AMBER, 14, 380, 0.7); if (game.multi) dmd.say('Bank abgeräumt!'); },
  raise: () => sound.play('raise'),
  satellite: (d) => { const c = SATELLITES[d.i]; sound.play('satellite'); renderer.zap[d.i] = 1; fx.burst(d.x, d.y, MAGENTA, 9, 300, 0.4); fx.ring(c.x, c.y - 8, MAGENTA, c.r, 36); },
  rubber: (d) => { sound.play('rubber'); renderer.squash[d.i] = 1; fx.burst(d.x, d.y, WHITE, 3, 160, 0.25); },
  core: (d) => { sound.play('core'); fx.ring(d.x, d.y, RED, 90, 20, 0.6); dmd.say('Gravity Lock', { strong: !game.multi, time: 0.9 }); },
  eject: (d) => {
    sound.play('eject');
    renderer.jolt(7);
    fx.ring(CORE.x, CORE.y, d.jackpot ? AMBER : RED, 20, 120, 0.5);
    fx.flash(CORE.x, CORE.y, AMBER, 'big', 0.4);
    fx.burst(CORE.x, CORE.y, AMBER, 24, 480, 0.6);
    dmd.say(d.jackpot ? 'Core-Jackpot!' : `Core ${game.cores}/3`, { strong: true, time: 1.2 });
  },
  overdrive: (yes) => {
    if (!yes) { dmd.say('Overdrive vorbei'); return; }
    sound.play('overdrive');
    renderer.blaze(RED, 0.5); renderer.jolt(6); renderer.announce('OVERDRIVE!', RED);
    dmd.say('Overdrive', { strong: !game.multi, time: 1.2, scene: 'burst' });
    live('Overdrive, alles zählt doppelt');
  },
  roll: (d) => { sound.play('roll', d); fx.flash(222 + 48 * d.i, 110, CYAN, 'mid'); },
  multiplier: (d) => { sound.play('multiplier', d); fx.text(270, 170, d.full ? 'x5 MAX!' : `x${d.n}!`, true); for (const x of [222, 270, 318]) fx.burst(x, 110, CYAN, 9, 280, 0.6); renderer.celebrate(0.4); dmd.say(`Punkte ×${d.n}`, { time: 1.2 }); live(`Punkte mal ${d.n}`); },
  spin: (v) => { sound.play('spin', v); if (v > 14) fx.burst(41, 330, CYAN, 1, 200, 0.25); },
  lane: (d) => sound.play('lane', d),
  rail: (what) => { if (what === 'enter') sound.play('rail'); },
  loop: (d) => {
    if (d.kind === 'orbit') renderer.flap[0] = 1;
    sound.play('loop', d);
    fx.ring(d.x, d.y, d.jackpot ? AMBER : CYAN, 10, 130, 0.6);
    fx.burst(d.x, d.y, d.jackpot ? AMBER : CYAN, 26, 460, 0.7);
    if (d.jackpot) { renderer.jolt(6); renderer.blaze(AMBER, 0.35); }
    dmd.say(d.jackpot ? 'Jackpot!' : d.kind === 'orbit' ? 'Hyperspace' : 'Rampe', { strong: true, scene: d.jackpot ? 'burst' : 'warp' });
  },
  points: (d) => fx.text(d.x, d.y, `+${dots(d.p)}`, d.p >= 10000, d.p < 500),
  progress: () => sound.play('progress'),
  mission: (d) => {
    sound.play('fanfare');
    renderer.blaze(CYAN, 0.28);
    fx.ring(249, 552, CYAN, 70, 260, 0.9);
    fx.burst(249, 552, AMBER, 40, 520, 1);
    renderer.celebrate(0.6);
    // Startet der Auftrag gerade den Multiball, kommt der Rang danach.
    dmd.say(d.up ? d.rank : 'Erfüllt!', { strong: !game.multi, time: 2, scene: 'rise', head: d.up ? 'Neuer Rang' : 'Auftrag' });
    if (d.extra) dmd.say('Extrakugel!', { time: 2 });
    live(d.up ? `Neuer Rang: ${d.rank}` : 'Auftrag erfüllt');
  },
  multiball: () => { sound.play('multiball'); renderer.blaze(MAGENTA, 0.8); renderer.celebrate(1.3); renderer.jolt(9); fx.ring(249, 480, MAGENTA, 20, 420, 0.9); renderer.announce('MULTIBALL!', MAGENTA, 1.7); dmd.say('Multiball', { strong: true, time: 1.4, scene: 'balls' }); live('Multiball'); },
  multiEnd: () => dmd.say('Multiball vorbei'),
  nudge: () => { sound.play('nudge'); renderer.jolt(6); },
  warn: () => { sound.play('warn'); dmd.say('Achtung, Tilt!', { strong: true, time: 1.2, blink: true }); },
  tilt: () => { sound.play('tilt'); renderer.blaze(MAGENTA, 0.6); dmd.say('Tilt', { strong: true, time: 2.4, blink: true }); live('Tilt'); },
  drain: (d) => { sound.play('drain', d); if (d.saved && !game.multi) { dmd.say('Kugel gerettet!', { strong: true }); renderer.announce('BALL SAVE', AMBER, 1.1); fx.flash(249, 916, AMBER, 'big', 0.5); } },
  serve: (n) => { if (n < 2) return; dmd.say(`Kugel ${n}`, { strong: true, time: 1, scene: 'lost', head: 'Kugel verloren' }); live(`Kugel verloren, jetzt Kugel ${n}`); },
  over: () => { sound.play('over'); dmd.say('Game Over', { strong: true, time: 1e9, scene: 'lost', head: 'Kugel verloren' }); finish(); },
};
const emit = (type, data) => on[type]?.(data);
const live = (text) => { $('live').textContent = text; };

// ---------- Fenster ----------
function show(name) {
  sheet = name;
  still = 2;
  $('veil').hidden = !name;
  for (const id of ['menu', 'pause', 'end']) $(id).hidden = id !== name;
  body.dataset.sheet = name || '';
  input.clear();
  sound.pull(null);
  if (name) $(name).querySelector('[data-first]').focus({ preventScroll: true, focusVisible: name !== 'menu' }); else document.activeElement?.blur();
}
function start() {
  game = new Game(emit);
  renderer.reset();
  dmd.clear();
  show(null);
}
const pause = () => { if (!sheet) show('pause'); else if (sheet === 'pause') show(null); };

async function loadBest() {
  const mine = scores.record();
  $('own').hidden = !mine;
  $('own').textContent = `Dein Rekord: ${dots(mine)}`;
  try {
    const rows = await scores.top(5);
    $('best').replaceChildren(...rows.map((r, i) => {
      const li = document.createElement('li'), name = document.createElement('span'), score = document.createElement('b');
      name.textContent = r.name; score.textContent = dots(r.score);
      li.append(`${i + 1}.`, name, score);
      return li;
    }));
    $('bestInfo').hidden = rows.length > 0;
    $('bestInfo').textContent = 'Noch niemand eingetragen. Sei die Nummer eins.';
  } catch { $('bestInfo').hidden = false; $('bestInfo').textContent = 'Die Bestenliste ist gerade nicht erreichbar.'; }
}

function finish() {
  const best = scores.keep(game.score), p = scores.profile();
  $('endScore').textContent = dots(game.score);
  $('endInfo').textContent = best ? 'Neuer eigener Rekord!' : `Dein Rekord: ${dots(scores.record())}`;
  const { stats } = game;
  $('endStats').replaceChildren(...[['Rang', RANKS[game.rank]], ['Aufträge', game.done], ['Bumper-Treffer', stats.bumper], ['Orbit und Rampe', stats.loop], ['Core-Treffer', stats.core], ['Multibälle', stats.multi]].map(([k, v]) => {
    const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v;
    row.append(dt, dd);
    return row;
  }));
  $('saveForm').hidden = !game.score;
  $('saveName').hidden = !!p;
  $('saveName').value = scores.lastName();
  $('save').disabled = false;
  $('save').textContent = p ? `Als ${p.name} eintragen` : 'Eintragen';
  $('saveInfo').hidden = true;
  show('end');
}
$('saveForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('saveName').value.trim(), info = $('saveInfo'), { score } = game;
  if (!name && !scores.profile()) { $('saveName').focus(); return; }
  $('save').disabled = true;
  info.hidden = false;
  info.textContent = 'Wird eingetragen …';
  try {
    await scores.save(name, score);
    $('saveForm').hidden = true;
    info.textContent = 'Steht in der Bestenliste.';
    loadBest();
  } catch { $('save').disabled = false; info.textContent = 'Das hat nicht geklappt. Versuch es nochmal.'; }
});

for (const id of ['start', 'again', 'restart']) $(id).addEventListener('click', start);
$('resume').addEventListener('click', pause);
$('pauseBtn').addEventListener('click', pause);

function drawMute() {
  $('mute').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5z" fill="currentColor"/>${sound.muted ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'}</svg>`;
  $('mute').setAttribute('aria-label', sound.muted ? 'Ton einschalten' : 'Ton ausschalten');
}
$('mute').addEventListener('click', () => { sound.toggle(); drawMute(); $('mute').blur(); });
drawMute();

const input = createInput({
  active: () => !sheet,
  flip: (side, down) => game.flip(side, down),
  pull: (down) => game.pull(down),
  nudge: () => game.nudge(),
  pause,
  onTouch: () => body.classList.add('touch'),
  plunger: $('shoot'),
  nudgeButton: $('nudge'),
});
$('nudge').addEventListener('click', () => $('nudge').blur());
if (matchMedia('(pointer: coarse)').matches) body.classList.add('touch');

// ---------- Anzeige neben dem Tisch ----------
$('ranks').append(...RANKS.map((r, i) => { const li = document.createElement('li'), f = document.createElement('span'); f.textContent = i ? `Prämie ${dots(5000 * i)}` : ''; li.append(r, f); return li; }));
$('lamps').append(...Array.from({ length: 9 }, () => document.createElement('i')));
$('letters').append(...[...'OMX'].map((c) => Object.assign(document.createElement('i'), { textContent: c })));

function hud() {
  const m = game.mission, waiting = !!game.waiting, touch = body.classList.contains('touch');
  dmd.state.score = dots(game.score);
  dmd.state.idle = waiting ? (touch ? 'KNOPF HALTEN' : 'LEERTASTE HALTEN') : game.overdrive ? `OVERDRIVE ${Math.ceil(game.overdrive)}` : game.multi ? 'ORBIT/RAMPE = JACKPOT' : `${m.short.toUpperCase()} ${game.progress}/${m.goal}`;
  dmd.state.foot = [RANKS[game.rank].toUpperCase(), '', `KUGEL ${game.ball} ×${game.factor}`];
  const heat = Math.ceil(game.overdrive * 5); // Balken in 60 Schritten
  const key = `${game.done}|${game.progress}|${game.lit}|${game.cores}|${game.roll}|${game.factor}|${heat}|${game.multi}|${waiting}`;
  if (key === seen) return; // DOM nur anfassen, wenn sich etwas geändert hat
  seen = key;
  $('mission').textContent = m.text;
  const many = m.goal > 10;
  $('pips').replaceChildren(...Array.from({ length: many ? 1 : m.goal }, (_, i) => { const p = document.createElement('i'); if (many) p.style.setProperty('--full', `${100 * game.progress / m.goal}%`); else p.className = i < game.progress ? 'on' : ''; return p; }));
  [...$('ranks').children].forEach((li, i) => { li.className = i === game.rank ? 'on now' : i < game.rank ? 'on' : ''; });
  // Je drei Felder: linke Bank, Core, rechte Bank
  const on = [...game.lit.slice(0, 3), ...[0, 1, 2].map((i) => i < game.cores), ...game.lit.slice(3)];
  [...$('lamps').children].forEach((l, i) => l.classList.toggle('on', on[i]));
  $('lamps').setAttribute('aria-label', `Linke Bank ${on.slice(0, 3).filter(Boolean).length} von 3, Core ${game.cores} von 3, rechte Bank ${on.slice(6).filter(Boolean).length} von 3`);
  body.classList.toggle('multi', game.multi);
  $('multiText').textContent = game.multi ? 'Läuft! Alles doppelt. Orbit, Rampe und Core geben Jackpot.' : 'Räum eine Bank ab oder triff den Core 3×.';
  $('factor').textContent = `×${game.factor}`;
  [...$('letters').children].forEach((l, i) => l.classList.toggle('on', game.roll[i]));
  body.classList.toggle('hot', game.overdrive > 0);
  $('heat').style.setProperty('--full', `${100 * game.overdrive / OVERDRIVE}%`);
  $('shoot').hidden = !waiting;
}

// ---------- Größe ----------
function layout() {
  const w = innerWidth, h = innerHeight, tall = w < h * 0.95 && w < 900;
  body.classList.toggle('tall', tall);
  let height = h - 40;
  if (tall) {
    // Kopfzeile und Punktmatrix liegen über dem Tisch, deren Breite folgt der Tischbreite.
    const head = document.querySelector('.top').offsetHeight;
    height = Math.min((w - 16) * H / W, h - head - 34 - 40);
    for (let i = 0; i < 3; i++) height = Math.min((w - 16) * H / W, h - head - 34 - (Math.min(w - 16, height * W / H) - 12) / 4);
  } else height = Math.min(height, (w - 420) * H / W);
  const width = Math.floor(Math.max(200, height * W / H));
  $('cabinet').style.width = $('view').style.width = `${width}px`;
  $('cabinet').style.height = $('view').style.height = `${Math.round(width * H / W)}px`;
  body.style.setProperty('--table', `${width}px`);
  renderer.resize(width);
  dmd.resize();
  still = 2;
}
let resizing = 0;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(layout, 80); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !sheet) pause(); });

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const setCalm = () => { renderer.calm = fx.calm = calm.matches; };
calm.addEventListener('change', setCalm);
setCalm();

// ---------- Schleife ----------
const pace = { sum: 0, n: 0, tries: 0, before: 0 };
/** Dauerhaft unter 50 Bildern pro Sekunde? Dann mit weniger Pixeln weiter, höchstens dreimal. */
function watch(ms) {
  if (ms > 250) return;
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
  const dt = Math.max(0, Math.min(ms / 1000, 1 / 30));
  if (sheet && sheet !== 'menu') { // Hinter Pause und Game Over steht das Bild
    if (still > 0) { still--; hud(); renderer.draw(game, 0); }
    dmd.update(sheet === 'end' ? dt : 0);
    return;
  }
  if (!sheet) { game.update(dt); if (sheet) return; }
  sound.pull(game.pulling ? game.charge : null);
  hud();
  renderer.draw(game, dt);
  dmd.update(dt);
  watch(ms);
}

game = new Game(emit);
layout();
show('menu');
loadBest();
if (import.meta.env.DEV) window.cadet = { get game() { return game; }, renderer, dmd, start, show, on };
// Schrift für Rang und Blenden ist erst jetzt sicher da.
Promise.race([document.fonts.load('800 36px "Big Shoulders Display"'), new Promise((r) => setTimeout(r, 1500))]).then(layout);
requestAnimationFrame((now) => { last = now; frame(now); });
