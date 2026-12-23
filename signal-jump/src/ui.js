// Oberfläche: Startbildschirm, HUD, Pause, Ergebnis. Kennt keine Spielregeln.
import { medalFor, MEDALS } from './levels.js';

const $ = (id) => document.getElementById(id);
const ICON = {
  on: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',
  off: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></svg>',
};
export function formatTime(t) {
  const ms = Math.round(t * 1000);
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}
const seconds = (t) => t.toFixed(3).replace('.', ',');
const formatDelta = (d) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(3)}`;
const tone = (d) => (d < 0 ? 'fast' : 'slow');

/** Medaille als geschliffener Stein. 0 zeigt nur den Umriss. */
const gem = (n) => `<svg class="gem m${n}" viewBox="0 0 24 24" aria-hidden="true"><path class="a" d="M7 2.500h10l5 7L12 22 2 9.500z"/><path class="b" d="M7 2.500l1.500 7L12 22l3.500-12.500 1.500-7M2 9.500h20"/></svg>`;

/** Höhenprofil des Kurses als Signalkurve, Tore als Punkte */
function trace(course) {
  const ys = course.route.map((p) => p.y), lo = Math.min(...ys), hi = Math.max(...ys), w = 132, h = 30, span = Math.max(9, hi - lo);
  const pt = (p) => [(p.sum / course.length) * w, h - 3 - ((p.y - lo) / span) * (h - 6)];
  let d = '';
  course.route.forEach((p, i) => { const [x, y] = pt(p); d += i ? `H${(x - 2.5).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}` : `M${x} ${y.toFixed(1)}`; });
  const dots = course.gates.map((g) => { const [x, y] = pt(course.route.find((p) => p.block === g.block)); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.600"/>`; }).join('');
  return `<svg class="trace" viewBox="-3 0 138 30" aria-hidden="true"><path d="${d}"/>${dots}</svg>`;
}

export class UI {
  constructor(actions) {
    this.actions = actions; this.cache = new Map();
    const on = (id, name) => $(id).addEventListener('click', () => actions[name]());
    on('go', 'start'); on('resume', 'resume'); on('pauseBtn', 'pause'); on('restartBtn', 'restart'); on('muteBtn', 'mute');
    on('follow', 'follow'); on('mouse', 'mouse'); on('quality', 'quality'); on('nextBtn', 'next');
    for (const el of document.querySelectorAll('[data-do]')) el.addEventListener('click', () => actions[el.dataset.do]());
    for (const id of ['pauseBtn', 'restartBtn', 'muteBtn']) $(id).addEventListener('click', (e) => { if (e.detail) $(id).blur(); });
    this.touch = matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('touch', this.touch);
    this.view = $('view'); this.stick = $('stick'); this.jumpBtn = $('jumpBtn'); this.dashBtn = $('dashBtn');
  }

  screen(name) {
    document.body.dataset.screen = name;
    clearTimeout(this.focus);
    $('pause').hidden = name !== 'pause'; $('result').hidden = name !== 'result';
    if (name === 'menu') $('go').focus({ preventScroll: true });
    if (name === 'pause') $('resume').focus({ preventScroll: true });
    // Wer beim Zieleinlauf noch auf die Leertaste hämmert, soll nicht gleich den Knopf drücken
    if (name === 'result') this.focus = setTimeout(() => $('result').querySelector('.primary').focus({ preventScroll: true }), 900);
    if (name === 'run') document.activeElement?.blur?.();
  }
  broken() { document.body.dataset.screen = 'broken'; $('broken').hidden = false; }
  dim(on) { $('shade').classList.toggle('on', on); }

  // ---------- Startbildschirm ----------
  courses(list, bests, open, selected) {
    $('courses').innerHTML = list.map((c, i) => {
      const locked = i >= open, best = bests[i], m = best ? medalFor(c, best.time) : 0;
      return `<li><button type="button" class="course" data-i="${i}" ${locked ? 'disabled' : ''} style="--c:${c.sky.wave}">
        <span class="no">${i + 1}</span><span class="name">${c.name}</span>${trace(c)}
        <span class="best">${locked ? 'gesperrt' : best ? formatTime(best.time) : 'offen'}</span>${locked ? '<svg class="gem lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v9H5zM8 11V7.500a4 4 0 0 1 8 0V11"/></svg>' : gem(m)}
        ${m ? `<span class="sr">Medaille ${MEDALS[m - 1]}</span>` : ''}</button></li>`;
    }).join('');
    for (const el of $('courses').querySelectorAll('button')) {
      el.addEventListener('click', () => this.actions.select(+el.dataset.i));
      el.addEventListener('dblclick', () => this.actions.start());
    }
    this.select(selected, list[selected], bests[selected], open < list.length ? list[open - 1] : null);
  }
  select(i, course, best, gatekeeper) {
    for (const el of $('courses').querySelectorAll('button')) el.setAttribute('aria-pressed', +el.dataset.i === i);
    document.documentElement.style.setProperty('--wave', course.sky.wave);
    $('courseText').textContent = course.text;
    $('goals').innerHTML = this.#goals(course, best?.time);
    if (gatekeeper !== undefined) { $('lockNote').hidden = !gatekeeper; if (gatekeeper) $('lockNote').textContent = `Ein Zieleinlauf in ${gatekeeper.name} schaltet den nächsten Kurs frei.`; }
  }
  #goals(course, time) {
    return course.medals.map((limit, i) => `<li class="${time !== undefined && time <= limit ? 'got' : ''}">${gem(i + 1)}<span>${MEDALS[i]}</span><b>${formatTime(limit).slice(0, -2)}</b></li>`).reverse().join('');
  }
  options({ follow, mouse, quality, muted }) {
    $('follow').lastElementChild.textContent = follow ? 'folgt' : 'frei';
    $('mouse').lastElementChild.textContent = mouse;
    $('quality').lastElementChild.textContent = quality;
    $('muteBtn').innerHTML = muted ? ICON.off : ICON.on;
    $('muteBtn').setAttribute('aria-label', muted ? 'Ton an' : 'Ton aus');
  }

  // ---------- HUD ----------
  #text(id, value) { if (this.cache.get(id) !== value) { this.cache.set(id, value); $(id).textContent = value; } }
  #flag(id, name, on) { const k = id + name; if (this.cache.get(k) !== on) { this.cache.set(k, on); $(id).classList.toggle(name, on); } }
  begin(course, best) {
    this.course = course;
    this.#text('courseName', course.name);
    $('targets').innerHTML = this.#goals(course);
    this.#text('record', best ? formatTime(best.time) : '–');
    $('split').classList.remove('on'); this.hint(null);
    this.targets = [...$('targets').children].reverse();
  }
  hud({ time, gate, gates, dash, double, ready }) {
    this.#text('time', formatTime(time));
    this.#text('gate', `${gate}/${gates}`);
    this.#flag('pipDash', 'full', dash); this.#flag('pipJump', 'full', double);
    this.#flag('dashBtn', 'empty', !dash);
    this.#flag('hud', 'ready', ready);
    // Verpasste Medaillen erlöschen
    this.course.medals.forEach((limit, i) => { const k = `t${i}`, out = time > limit; if (this.cache.get(k) !== out) { this.cache.set(k, out); this.targets[i].classList.toggle('out', out); } });
  }
  newTargets() { for (let i = 0; i < 4; i++) this.cache.delete(`t${i}`); }
  split(index, time, delta) {
    const el = $('split');
    el.innerHTML = `<small>Tor ${index + 1}</small>${delta === null ? formatTime(time) : `<span class="${tone(delta)}">${formatDelta(delta)}</span>`}`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  hint(h) {
    const el = $('hint'), text = h ? (this.touch ? h.touch : h.keys) : '';
    if (text) el.innerHTML = text;
    el.classList.toggle('on', !!text);
  }

  result({ course, time, before, record, deaths, next, unlocked }) {
    const m = medalFor(course, time), had = before ? medalFor(course, before.time) : 0;
    $('resultTitle').textContent = !before ? 'Im Ziel' : record ? 'Neue Bestzeit' : 'Im Ziel';
    $('medal').innerHTML = `${gem(m)}<span>${m ? MEDALS[m - 1] : 'Keine Medaille'}${m > had && before ? ', neu' : ''}</span>`;
    $('finalTime').textContent = formatTime(time);
    const d = before ? time - before.time : null;
    $('finalDelta').textContent = d === null ? '' : formatDelta(d); $('finalDelta').className = d === null ? '' : tone(d);
    const goal = course.medals[m];
    $('gap').textContent = [goal ? `Noch ${seconds(time - goal)} s bis ${MEDALS[m]}.` : 'Schneller geht nur noch gegen deinen eigenen Ghost.', deaths ? `${deaths} ${deaths === 1 ? 'Absturz' : 'Abstürze'} unterwegs.` : ''].join(' ');
    $('unlock').hidden = !unlocked; if (unlocked) $('unlock').textContent = `${unlocked.name} ist jetzt frei.`;
    $('nextBtn').hidden = !next; if (next) $('nextName').textContent = next.name;
    const go = next && !before; // beim ersten Zieleinlauf geht es weiter, danach wird optimiert
    $('nextBtn').classList.toggle('primary', !!go); $('again').classList.toggle('primary', !go);
  }
}
