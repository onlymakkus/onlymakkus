// Oberfläche: Startbildschirm, HUD, Pause, Ergebnis. Kennt keine Kampfregeln.
import { TUNING } from './combat.js';

const $ = (id) => document.getElementById(id);
const ICON = {
  on: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>',
  off: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/></svg>',
};
export const formatTime = (t) => { const c = Math.floor(t * 10 + 1e-6); return `${Math.floor(c / 600)}:${String(Math.floor(c / 10) % 60).padStart(2, '0')}.${c % 10}`; };

export class UI {
  constructor(bosses, actions) {
    this.bosses = bosses; this.cache = new Map(); this.trail = 1;
    const on = (id, fn) => $(id).addEventListener('click', fn);
    on('go', actions.start); on('rush', actions.rush); on('resume', actions.resume); on('nextBoss', actions.next);
    on('pauseBtn', actions.pause); on('restartBtn', actions.restart); on('muteBtn', actions.mute); on('quality', actions.quality); on('lockBtn', actions.lock);
    for (const el of document.querySelectorAll('[data-do]')) el.addEventListener('click', () => actions[el.dataset.do]());
    // Nach einem Klick den Fokus lösen, sonst drückt die Leertaste im Kampf den Knopf nochmal
    for (const id of ['pauseBtn', 'restartBtn', 'muteBtn', 'lockBtn']) $(id).addEventListener('click', (e) => { if (e.detail) $(id).blur(); });
    this.stick = $('stick'); this.touchButtons = { slash: $('slashBtn'), dash: $('dashBtn'), parry: $('parryBtn'), lance: $('lanceBtn') };

    $('picks').innerHTML = bosses.map((b, i) => `<button type="button" class="pick" data-i="${i}" style="--c:${b.accent}"><span class="no">${i + 1}</span><span class="nm">${b.name}</span><span class="tt">${b.title}</span><span class="bt" data-best></span><span class="ds">${b.text} ${b.phases.length === 2 ? 'Zwei' : 'Drei'} Phasen.</span></button>`).join('');
    this.picks = [...$('picks').children];
    this.picks.forEach((el, i) => { el.addEventListener('click', () => actions.select(i)); el.addEventListener('dblclick', actions.start); });
  }

  #put(id, value) { if (this.cache.get(id) !== value) { this.cache.set(id, value); $(id).textContent = value; } }
  #scale(id, value) { const v = Math.max(0, value).toFixed(3); if (this.cache.get(id) !== v) { this.cache.set(id, v); $(id).lastElementChild.style.transform = `scaleX(${v})`; } }

  screen(name) {
    document.body.dataset.screen = name;
    $('pause').hidden = name !== 'pause'; $('result').hidden = name !== 'result';
    if (name === 'menu') $('go').focus({ preventScroll: true });
    if (name === 'pause') $('resume').focus({ preventScroll: true });
    if (name === 'fight') document.activeElement?.blur?.();
  }
  broken() { document.body.dataset.screen = 'broken'; $('broken').hidden = false; }
  dim(on) { $('shade').classList.toggle('on', on); }
  options({ quality, muted, lock }) {
    $('quality').querySelector('b').textContent = quality;
    $('muteBtn').innerHTML = muted ? ICON.off : ICON.on; $('muteBtn').setAttribute('aria-label', muted ? 'Ton einschalten' : 'Ton ausschalten');
    $('lockBtn').setAttribute('aria-pressed', lock);
  }

  select(i, bests, rushBest) {
    document.documentElement.style.setProperty('--boss', this.bosses[i].accent);
    this.picks.forEach((el, k) => { el.setAttribute('aria-pressed', k === i); el.querySelector('[data-best]').textContent = bests[k] ? formatTime(bests[k]) : ''; });
    $('rushBest').textContent = rushBest ? formatTime(rushBest) : '';
  }

  /** Neuer Kampf: Balken für jede Phase, so breit wie ihre Lebenspunkte */
  begin(def) {
    document.documentElement.style.setProperty('--boss', def.accent);
    this.cache.clear(); this.trail = 1;
    $('bossName').textContent = def.name; $('bossTitle').textContent = def.title;
    // Die erste Phase steht rechts, der Balken leert sich nach links
    $('bars').innerHTML = def.phases.map((p) => `<div style="flex:${p.hp}"><s></s><i></i></div>`).reverse().join('');
    this.bars = [...$('bars').children].reverse(); this.ghost = def.phases.map(() => 1);
    $('entry').children[0].textContent = def.name; $('entry').children[1].textContent = def.title;
    this.call('');
  }
  entry(on) { $('entry').classList.toggle('on', on); $('hud').classList.toggle('quiet', on); }

  hud(fight, time, dt) {
    const p = fight.player, b = fight.boss;
    const hp = p.hp / TUNING.hp; this.trail = hp > this.trail ? hp : this.trail + (hp - this.trail) * Math.min(1, dt * 2.6);
    this.#scale('hp', hp); $('hp').firstElementChild.style.transform = `scaleX(${this.trail.toFixed(3)})`;
    this.#flag('hp', 'low', hp <= 0.3);
    this.#scale('energy', p.energy / TUNING.energy); this.#flag('energy', 'dry', p.energy < TUNING.lanceCost);
    const key = `${p.dashes}|${Math.floor((p.refill / TUNING.dashRefill) * 12)}`;
    if (this.cache.get('dashes') !== key) { this.cache.set('dashes', key); [...$('dashes').children].forEach((el, i) => el.style.setProperty('--f', i < p.dashes ? 1 : i === p.dashes ? p.refill / TUNING.dashRefill : 0)); }
    this.#put('clock', formatTime(time)); this.#put('parries', String(fight.count.parry));
    b.def.phases.forEach((ph, i) => {
      const v = i < b.phase ? 0 : i > b.phase ? 1 : b.hp / ph.hp; this.ghost[i] += (v - this.ghost[i]) * Math.min(1, dt * 3.2);
      const el = this.bars[i], k = `${v.toFixed(3)}|${this.ghost[i].toFixed(3)}`;
      if (this.cache.get(`bar${i}`) !== k) { this.cache.set(`bar${i}`, k); el.lastElementChild.style.transform = `scaleX(${v})`; el.firstElementChild.style.transform = `scaleX(${this.ghost[i]})`; }
    });
    this.#scale('poise', b.state === 'stagger' ? 1 - b.t / TUNING.staggerTime : b.poise / 100); this.#flag('poise', 'open', b.state === 'stagger');
    this.#flag('boss', 'ward', b.state === 'shift');
  }
  #flag(id, name, on) { const k = `${id}.${name}`; if (this.cache.get(k) !== on) { this.cache.set(k, on); $(id).classList.toggle(name, on); } }

  /** Kurzer Ruf in der Bildmitte */
  call(text, tone = '') { const el = $('call'); el.textContent = text; el.className = 'call'; if (text) { void el.offsetWidth; el.className = `call on ${tone}`; } }
  flash(id) { const el = $(id); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }

  result({ title, text, stats, next, again }) {
    $('resultTitle').textContent = title; $('resultText').textContent = text;
    $('stats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('nextBoss').hidden = !next; if (next) $('nextBoss').textContent = next;
    $('again').textContent = again; $('again').classList.toggle('primary', !next);
    this.screen('result'); $('result').focus({ preventScroll: true });
    // Erst nach einem Moment: wer noch auf die Leertaste hämmert, soll nichts auslösen
    clearTimeout(this.wait); this.wait = setTimeout(() => { if (document.body.dataset.screen === 'result') $(next ? 'nextBoss' : 'again').focus({ preventScroll: true }); }, 700);
  }
}
