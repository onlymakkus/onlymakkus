// Oberfläche: Startbildschirm, HUD, Pause, Ergebnis. Kennt keine Spielregeln.
import { KMH, LAPS } from './physics.js';

const $ = (id) => document.getElementById(id);
const ICON = {
  on: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',
  off: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></svg>',
};

export function formatTime(t) {
  const c = Math.round(t * 100), m = Math.floor(c / 6000);
  return `${m}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}
export const formatDelta = (d) => `${d <= -0.005 ? '−' : d < 0.005 ? '±' : '+'}${Math.abs(d).toFixed(2)}`;
const tone = (d) => (d <= -0.005 ? 'fast' : d >= 0.005 ? 'slow' : '');

/** Grundriss der echten Strecke. Höhere Teile liegen über tieferen. */
function outline(track) {
  const xs = track.p.map((p) => p.x), zs = track.p.map((p) => p.z);
  const x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0;
  const s = Math.min(108 / w, 92 / h), ox = (108 - w * s) / 2, oy = (92 - h * s) / 2, parts = [], size = 12;
  for (let i = 0; i < track.count; i += size) {
    const pts = [], n = size + 2;
    let y = 0;
    for (let j = 0; j <= n; j += 2) { const p = track.p[(i + j) % track.count]; pts.push(`${(ox + (p.x - x0) * s).toFixed(1)} ${(oy + (p.z - z0) * s).toFixed(1)}`); y += p.y; }
    parts.push({ d: `M${pts.join('L')}`, y });
  }
  // Zwei Lagen je Stück, damit an Kreuzungen die untere Bahn unterbrochen wirkt
  const cross = Math.max(...track.p.map((p) => p.y)) > 40;
  parts.sort((a, b) => a.y - b.y);
  return `<svg viewBox="0 0 108 92" aria-hidden="true">${parts.map(({ d }) => (cross ? `<path class="under" d="${d}"/>` : '') + `<path d="${d}"/>`).join('')}</svg>`;
}

export class UI {
  constructor(actions) {
    this.cache = new Map();
    const on = (id, fn) => $(id).addEventListener('click', fn);
    on('go', actions.start); on('resume', actions.resume);
    on('pauseBtn', actions.pause); on('restartBtn', actions.restart); on('muteBtn', actions.mute);
    on('autoGas', actions.autoGas); on('quality', actions.quality);
    for (const el of document.querySelectorAll('[data-do]')) el.addEventListener('click', () => actions[el.dataset.do]());
    // Nach einem Klick den Fokus lösen, sonst drückt die Leertaste im Rennen den Knopf nochmal
    for (const id of ['pauseBtn', 'restartBtn', 'muteBtn']) $(id).addEventListener('click', (e) => { if (e.detail) $(id).blur(); });
    this.actions = actions;
    this.steer = $('steer'); this.touchButtons = { drift: $('driftBtn'), gas: $('gasBtn') };
    this.lamps = [...document.querySelectorAll('.lamps i')];
    this.energyFill = $('energy').firstElementChild;
  }

  screen(name) {
    document.body.dataset.screen = name;
    $('pause').hidden = name !== 'pause';
    $('result').hidden = name !== 'result';
    if (name === 'menu') $('go').focus({ preventScroll: true });
    if (name === 'pause') $('resume').focus({ preventScroll: true });
    if (name === 'result') $('again').focus({ preventScroll: true });
    if (name === 'race') { document.activeElement?.blur?.(); $('split').classList.remove('on'); }
  }
  broken() { document.body.dataset.screen = 'broken'; $('broken').hidden = false; }
  dim(on) { $('shade').classList.toggle('on', on); }

  courses(tracks, bests, selected) {
    $('courses').innerHTML = tracks.map((t, i) => `
      <button class="course shard" type="button" data-i="${i}" style="--c:${t.course.accent}">
        <h2>${t.course.name}</h2>${outline(t)}<p>${t.course.text}</p>
        <dl><div><dt>Länge</dt> <dd>${(t.length / 1000).toFixed(1).replace('.', ',')} km</dd></div><div><dt>Rekord</dt> <dd class="best"></dd></div></dl>
      </button>`).join('');
    for (const el of $('courses').children) el.addEventListener('click', () => this.actions.select(+el.dataset.i));
    this.records(bests); this.select(selected, tracks[selected].course);
  }
  records(bests) { [...$('courses').children].forEach((el, i) => { el.querySelector('.best').textContent = bests[i] ? formatTime(bests[i].time) : '–'; }); }
  select(i, course) {
    [...$('courses').children].forEach((el, n) => el.setAttribute('aria-pressed', n === i));
    document.documentElement.style.setProperty('--accent', course.accent);
    document.documentElement.style.setProperty('--second', course.second);
  }
  options({ autoGas, quality, muted }) {
    $('autoGas').setAttribute('aria-pressed', autoGas);
    $('autoGas').lastElementChild.textContent = autoGas ? 'an' : 'aus';
    $('quality').lastElementChild.textContent = quality;
    $('gasHint').hidden = autoGas;
    document.body.classList.toggle('auto', autoGas);
    $('muteBtn').innerHTML = muted ? ICON.off : ICON.on;
    $('muteBtn').setAttribute('aria-label', muted ? 'Ton an' : 'Ton aus');
  }

  /** Schreibt nur, was sich geändert hat. */
  #text(id, value) { if (this.cache.get(id) !== value) { this.cache.set(id, value); $(id).textContent = value; } }
  #class(id, value) { if (this.cache.get(`${id}.c`) !== value) { this.cache.set(`${id}.c`, value); $(id).className = value; } }

  hud(racer, delta) {
    this.#text('lap', `${Math.min(LAPS, racer.lap + 1)}/${LAPS}`);
    this.#text('time', formatTime(racer.time));
    this.#text('delta', delta === null ? '' : formatDelta(delta));
    this.#class('delta', `delta ${delta === null ? '' : tone(delta)}`);
    this.#text('speed', String(Math.round(racer.speed * KMH)));
    const boost = racer.boost > 0 && !racer.drifting;
    this.#class('energy', `energy${boost ? ' boost' : racer.energy >= 0.99 ? ' full' : ''}`);
    const fill = (boost ? Math.min(1, racer.boost / 1.3) : racer.energy).toFixed(3);
    if (fill !== this.fill) { this.fill = fill; this.energyFill.style.transform = `scaleX(${fill})`; }
  }

  split(title, delta) {
    const el = $('split');
    el.innerHTML = '';
    const small = document.createElement('small'), big = document.createElement('span');
    small.textContent = title;
    if (delta !== null) { big.textContent = formatDelta(delta); big.className = tone(delta); }
    el.append(small, big);
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }

  /** n: 3, 2, 1, 0 = GO, null = weg */
  count(n) {
    const el = $('start'), text = $('count');
    el.classList.toggle('on', n !== null);
    if (n === null) return;
    el.classList.toggle('go', n === 0);
    this.lamps.forEach((l, i) => l.classList.toggle('lit', n > 0 && i < 4 - n));
    text.textContent = n || 'GO!';
    text.classList.remove('pop'); void text.offsetWidth; text.classList.add('pop');
  }

  result(racer, best, record) {
    $('resultTitle').textContent = !best ? 'Erste Bestzeit' : record ? 'Neuer Rekord' : 'Im Ziel';
    $('finalTime').textContent = formatTime(racer.time);
    const d = best ? racer.time - best.time : null;
    $('finalDelta').textContent = d === null ? '' : formatDelta(d);
    $('finalDelta').className = d === null ? '' : tone(d);
    $('laps').innerHTML = racer.laps.map((t, i) => {
      const x = best ? t - best.laps[i] : null;
      return `<tr><td>${i + 1}</td><td>${formatTime(t)}</td><td class="${x === null ? '' : tone(x)}">${x === null ? '' : formatDelta(x)}</td></tr>`;
    }).join('');
  }
}
