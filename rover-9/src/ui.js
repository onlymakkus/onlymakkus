// Glas-Oberfläche: Akku, Aufgaben, Dialogkarte, Werkbank, Meldungen und Menüs.
import { UPGRADES, maxHp } from './combat.js';
import { CAST } from './story.js';
import { portrait } from './renderer.js';

const $ = (id) => document.getElementById(id);
const CPS = 46; // Buchstaben pro Sekunde
const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export class Ui {
  constructor(sound) {
    this.sound = sound;
    this.typed = null;
    this.notes = [];
    this.noteT = 0;
    this.last = {};
  }

  // ---------- HUD ----------
  hud(game, dt) {
    const s = game.save, l = this.last, max = maxHp(s), hp = Math.max(0, s.hp);
    if (l.hp !== hp || l.max !== max) {
      const cells = $('cells');
      cells.replaceChildren(...Array.from({ length: max / 2 }, (_, i) => make('i', hp >= i * 2 + 2 ? 'full' : hp === i * 2 + 1 ? 'half' : '')));
      cells.setAttribute('aria-label', `Akku: ${(hp / 2).toLocaleString('de-DE')} von ${max / 2} Zellen`);
      $('hud').classList.toggle('low', hp <= 2);
      if (l.hp > hp) { $('cells').classList.remove('hit'); void $('cells').offsetWidth; $('cells').classList.add('hit'); }
      Object.assign(l, { hp, max });
    }
    set($('scrap'), String(s.scrap));
    if ((this.goalT = (this.goalT ?? 0) - dt) <= 0) {
      this.goalT = 0.25;
      const { main, side } = game.goals();
      set($('goal'), main);
      const key = side.join('|');
      if (l.side !== key) { l.side = key; $('side').replaceChildren(...side.map((t) => make('li', '', t))); }
      const lit = s.relays.map(Number).join('');
      if (l.lit !== lit) { l.lit = lit; $('relays').replaceChildren(...s.relays.map((on) => make('i', on ? 'on' : ''))); $('relays').setAttribute('aria-label', `${game.power} von 3 Relais laufen`); }
      const label = game.mode === 'play' ? game.spot()?.label || '' : '';
      if (l.label !== label) { l.label = label; set($('act').lastElementChild, label); $('act').hidden = !label; }
      if (l.emp !== s.up.emp) { l.emp = s.up.emp; for (const e of document.querySelectorAll('[data-act="emp"], #skillEmp')) e.hidden = !s.up.emp; }
    }
    // Abklingzeiten als Füllstand
    const p = game.player;
    for (const [id, v] of [['skillDash', p.dashWait / 0.75], ['skillEmp', p.empWait / 0.7]]) {
      const n = Math.round(v * 20) / 20;
      if (l[id] !== n) { l[id] = n; $(id).style.setProperty('--wait', n); }
    }
    const b = game.boss, fight = !b.calm && !s.boss;
    if (l.fight !== fight) { l.fight = fight; $('boss').hidden = !fight; }
    if (fight) {
      const key = `${b.hp}/${b.shield}`;
      if (l.boss !== key) {
        l.boss = key;
        $('bossBar').style.transform = `scaleX(${Math.max(0, b.hp / b.max)})`;
        $('bossShield').replaceChildren(...Array.from({ length: b.full }, (_, i) => make('i', i < b.shield ? 'on' : '')));
        set($('bossText'), b.shield ? 'Schild aktiv' : 'Schild gebrochen. Jetzt!');
      }
    }
    this.flow(dt);
  }

  // ---------- Meldungen ----------
  note(text) { if (this.notes.at(-1) !== text) this.notes.push(text); if (this.notes.length > 4) this.notes.shift(); }
  flow(dt) {
    this.noteT -= dt;
    if (this.noteT > 0) return;
    const el = $('note');
    if (el.classList.contains('on')) { el.classList.remove('on'); this.noteT = 0.22; return; }
    const next = this.notes.shift();
    if (next) { el.textContent = next; el.classList.add('on'); this.noteT = this.notes.length ? 1.7 : 2.8; }
  }
  place(name) { const el = $('place'); el.textContent = name; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
  caption(text) { const el = $('caption'); el.textContent = text || ''; el.classList.toggle('on', !!text); }

  // ---------- Dialog ----------
  talk(talk) {
    $('talk').hidden = !talk;
    if (!talk) { this.typed = null; return; }
    const who = CAST[talk.who], text = talk.pages[talk.i];
    this.typed = { text, n: 0, shown: -1, who: talk.who, pitch: who.pitch, t: 0 };
    set($('talkName'), who.name);
    set($('talkRole'), who.role);
    $('talkNext').textContent = talk.i < talk.pages.length - 1 ? 'Weiter' : 'Schließen';
    $('talkRest').textContent = text;
    $('talkText').textContent = '';
  }
  /** Erst den Text zu Ende tippen, dann weiterblättern */
  next(game) {
    const t = this.typed;
    if (t && t.n < t.text.length) t.n = t.text.length;
    else game.advance();
  }
  type(dt) {
    const t = this.typed;
    if (!t) return;
    t.t += dt;
    const done = t.n >= t.text.length;
    if (!done) {
      const c = t.text[Math.floor(t.n)];
      t.n = Math.min(t.text.length, t.n + dt * CPS * ('.!?…'.includes(c) ? 0.16 : c === ',' ? 0.35 : 1));
    }
    const n = Math.floor(t.n);
    if (n !== t.shown) {
      if (n % 3 === 0 && /\p{L}/u.test(t.text[n - 1] || '')) this.sound.babble(t.pitch);
      t.shown = n;
      // Der Rest steht unsichtbar dahinter, dadurch springt der Umbruch nicht.
      $('talkText').textContent = t.text.slice(0, n);
      $('talkRest').textContent = t.text.slice(n);
    }
    $('talk').classList.toggle('done', done);
    portrait($('face'), t.who, t.t, !done);
  }

  // ---------- Werkbank ----------
  bench(game, onBuy) {
    const s = game.save;
    set($('benchScrap'), String(s.scrap));
    $('upgrades').replaceChildren(...UPGRADES.map((u) => {
      const level = s.up[u.id], cost = u.costs[level], full = cost === undefined, li = make('li'), info = make('div'), b = make('button', 'btn', full ? 'Fertig' : `${cost} Teile`);
      const head = make('h3', '', u.name), pips = make('span', 'pips');
      pips.append(...u.costs.map((_, i) => make('i', i < level ? 'on' : '')));
      head.append(pips);
      info.append(head, make('p', '', full ? 'Voll ausgebaut' : u.text[level]));
      b.type = 'button';
      b.dataset.id = u.id;
      b.disabled = full || s.scrap < cost;
      b.setAttribute('aria-label', full ? `${u.name}: fertig` : `${u.name} für ${cost} Schrottteile bauen`);
      if (!b.disabled) b.classList.add('primary');
      b.addEventListener('click', () => onBuy(u.id));
      li.append(info, b);
      return li;
    }));
  }

  // ---------- Fenster ----------
  /** Zeigt genau ein Fenster: menu, pause, bench, end oder keines */
  open(name) {
    for (const el of document.querySelectorAll('.sheet')) el.hidden = el.id !== name;
    $('veil').hidden = !name;
    document.body.dataset.sheet = name || '';
    if (name) { const first = $(name).querySelector('[data-first]:not([hidden])') || $(name); first.focus({ preventScroll: true }); $(name).scrollTop = 0; } else document.activeElement?.blur();
  }
  stats(save) {
    const min = Math.floor(save.time / 60), sec = String(Math.floor(save.time) % 60).padStart(2, '0');
    const rows = [['Spielzeit', `${min}:${sec} min`], ['Gegner besiegt', save.kills], ['Zurückgebeamt', save.beams], ['Fundstücke gescannt', `${save.scans.length} von 6`]];
    $('stats').replaceChildren(...rows.map(([a, b]) => { const d = make('div'); d.append(make('dt', '', a), make('dd', '', String(b))); return d; }));
  }
}
