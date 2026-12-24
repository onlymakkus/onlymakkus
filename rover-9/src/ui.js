// Glas-Oberfläche: Akku, Aufgaben, Dialogkarte, Werkbank, Meldungen und Menüs.
import { UPGRADES, PARTS, maxHp, offer, cooldown } from './combat.js';
import { CAST, LOGS } from './story.js';
import { SECTORS } from './sectors/index.js';
import { Minimap } from './minimap.js';
import { INK } from './sprites.js';
import { portrait } from './renderer.js';
import { clear, flash, pop } from './juice.js';

const $ = (id) => document.getElementById(id);
const CPS = 46; // Buchstaben pro Sekunde
const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export class Ui {
  constructor(sound) {
    this.sound = sound;
    this.typed = null;
    this.notes = [];
    this.noteT = 0;
    this.last = {};
    this.map = new Minimap($('map'));
  }

  // ---------- HUD ----------
  hud(game, dt) {
    const s = game.save, l = this.last, max = maxHp(s), hp = Math.max(0, s.hp);
    if (l.hp !== hp || l.max !== max) {
      const cells = $('cells');
      cells.replaceChildren(...Array.from({ length: max / 2 }, (_, i) => make('i', hp >= i * 2 + 2 ? 'full' : hp === i * 2 + 1 ? 'half' : '')));
      cells.setAttribute('aria-label', `Akku: ${(hp / 2).toLocaleString('de-DE')} von ${max / 2} Zellen`);
      $('hud').classList.toggle('low', hp <= 2);
      if (l.hp > hp) { $('cells').classList.remove('hit'); void $('cells').offsetWidth; $('cells').classList.add('hit'); flash('#ff5d4a', 0.7); }
      else if (l.hp !== undefined && hp > l.hp && l.max === max) flash('#6df5b8', 0.35);
      Object.assign(l, { hp, max });
    }
    // Neu dazugekommener Schrott steigt neben dem Zähler auf
    if (l.scrap !== undefined && s.scrap > l.scrap) {
      const at = $('scrap').closest('.status').getBoundingClientRect();
      pop(`+${s.scrap - l.scrap}`, '#ffbe6e', (at.right + 30) / innerWidth, (at.top + at.height / 2) / innerHeight, 30);
      $('scrap').animate([{ transform: 'scale(1.5)', color: '#ffbe6e' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    }
    l.scrap = s.scrap;
    set($('scrap'), String(s.scrap));
    if ((this.goalT = (this.goalT ?? 0) - dt) <= 0) {
      this.goalT = 0.25;
      const { main, side } = game.goals();
      set($('goal'), main);
      const key = side.join('|');
      if (l.side !== key) { l.side = key; $('side').replaceChildren(...side.map((t) => make('li', '', t))); }
      const { text, on } = game.def.status(game), lit = `${game.def.id}${on.map(Number).join('')}`;
      const count = on.filter(Boolean).length;
      // Ein neues Licht geht an: warmer Schein am Rand
      if (l.sector === game.def.id && count > l.count) { flash('#ffbe6e', 0.65, 1200); pop(`${text} ${count}/${on.length}`, '#ffd9a0', 0.5, 0.3, 36); }
      Object.assign(l, { sector: game.def.id, count });
      if (l.lit !== lit) { l.lit = lit; $('relays').replaceChildren(...on.map((v) => make('i', v ? 'on' : ''))); $('relays').setAttribute('aria-label', `${text}: ${on.filter(Boolean).length} von ${on.length}`); $('relays').title = text; }
      const label = game.mode === 'play' ? game.spot()?.label || '' : '';
      if (l.label !== label) { l.label = label; set($('act').lastElementChild, label); $('act').hidden = !label; }
      for (const id of ['emp', 'frost', 'hammer']) if (l[id] !== s.tools[id]) { l[id] = s.tools[id]; for (const e of document.querySelectorAll(`[data-act="${id}"], #skill${id[0].toUpperCase()}${id.slice(1)}`)) e.hidden = !s.tools[id]; }
      this.map.draw(game);
    }
    // Abklingzeiten als Füllstand
    const p = game.player;
    for (const [id, v] of [['skillDash', p.dashWait / cooldown(s, 'dash')], ['skillEmp', p.empWait / cooldown(s, 'emp')], ['skillFrost', p.frostWait / cooldown(s, 'frost')], ['skillHammer', p.hammerWait / cooldown(s, 'hammer')]]) {
      const n = Math.round(v * 20) / 20;
      if (l[id] !== n) { l[id] = n; $(id).style.setProperty('--wait', n); document.querySelector(`[data-act="${id.slice(5).toLowerCase()}"]`).style.setProperty('--wait', n); }
    }
    const b = game.boss, fight = !b.calm;
    if (l.fight !== fight) { l.fight = fight; $('boss').hidden = !fight; set($('bossName'), CAST[b.kind].name); }
    if (fight) {
      const key = `${b.hp}/${b.shield}/${b.phase}/${b.mode === 'broken'}`;
      if (l.boss !== key) {
        l.boss = key;
        $('bossBar').style.transform = `scaleX(${Math.max(0, b.hp / b.max)})`;
        $('bossShield').replaceChildren(...Array.from({ length: b.full }, (_, i) => make('i', i < b.shield ? 'on' : '')));
        $('bossShield').style.setProperty('--shield', b.phase ? [INK.violet, INK.ice, INK.magma][b.phase - 1] : INK[b.glow]);
        set($('bossText'), `${b.phase ? `Phase ${b.phase} von 3. ` : ''}${b.shield ? 'Schild aktiv' : b.mode === 'broken' ? 'Schild gebrochen. Jetzt!' : 'Ohne Schild'}`);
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
    set($('talkRole'), talk.title || who.role);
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
    $('parts').replaceChildren(...Object.entries(PARTS).map(([id, name]) => { const e = make('span', '', `${name}: `); e.append(make('b', '', String(s.parts[id]))); return e; }));
    $('upgrades').replaceChildren(...UPGRADES.map((u) => {
      const o = offer(s, u), li = make('li'), info = make('div'), head = make('h3', '', u.name), pips = make('span', 'pips');
      pips.append(...u.costs.map((_, i) => make('i', i < o.tier ? 'on' : '')));
      pips.setAttribute('aria-label', `Stufe ${o.tier} von ${u.costs.length}`);
      pips.setAttribute('role', 'img');
      const slot = () => { const e = make('div', 'slot'); e.innerHTML = LOCK; return e; };
      if (o.locked) { li.className = 'locked'; info.append(head, make('p', '', o.locked)); li.append(info, slot()); return li; }
      head.append(pips);
      const text = make('p', '', o.full ? 'Voll ausgebaut' : u.text[o.tier]);
      if (o.part) text.append(make('span', 'need', o.missing || `Verbraucht: 1× ${PARTS[o.part]}`));
      info.append(head, text);
      if (o.missing) { li.className = 'locked'; li.append(info, slot()); return li; }
      const b = make('button', 'btn', o.full ? 'Fertig' : `${o.cost} Teile`);
      b.type = 'button';
      b.dataset.id = u.id;
      b.disabled = !o.ok;
      b.setAttribute('aria-label', o.full ? `${u.name}: fertig` : `${u.name} für ${o.cost} Schrottteile ausbauen`);
      if (o.ok) b.classList.add('primary');
      b.addEventListener('click', () => onBuy(u.id));
      li.append(info, b);
      return li;
    }));
  }

  // ---------- Raumschiff und Kodex ----------
  ship(game, onFly) {
    const s = game.save, tones = ['#8d7cff', '#4fc4ff', '#ff7a3c', '#ffd27a'];
    $('sectors').replaceChildren(...SECTORS.map((d) => {
      const open = d.id <= s.unlockedSectors, here = d.id === game.def.id, done = s.flags[`lit${d.id}`] > 0, li = make('li'), b = make('button', open ? '' : 'shut');
      b.type = 'button';
      b.style.setProperty('--tone', tones[d.id - 1]);
      b.disabled = !open || here;
      const found = d.logs.filter((l) => s.logs.includes(l.id)).length;
      b.append(
        make('span', 'state', !open ? 'Kein Signal' : here ? 'Du bist hier' : done ? 'Leuchtturm brennt' : s.flags[`seen${d.id}`] ? 'Leuchtturm dunkel' : 'Neues Signal'),
        make('b', '', open ? d.name : `Sektor ${d.id}`),
        make('small', '', open ? `${d.teaser} Logs ${found}/${d.logs.length}` : `Gesperrt – Entzünde erst den Leuchtturm in Sektor ${d.id - 1}`),
      );
      b.addEventListener('click', () => onFly(d.id));
      li.append(b);
      return li;
    }));
  }
  codex(save) {
    const all = Object.entries(LOGS);
    set($('codexSum'), `${save.logs.length} von ${all.length} Logs gefunden`);
    $('logs').replaceChildren(...SECTORS.flatMap((d) => {
      const known = d.id <= save.unlockedSectors, dl = make('dl');
      for (const [id, log] of all) if (log.sector === d.id) { const has = save.logs.includes(id); dl.append(make('dt', has ? '' : 'miss', has ? log.title : '??? Noch nicht gefunden')); if (has) dl.append(make('dd', '', log.text)); }
      return [make('h3', '', known ? d.name : `Sektor ${d.id}`), dl];
    }));
  }

  // ---------- Fenster ----------
  /** Zeigt genau ein Fenster: menu, pause, bench, ship, codex, end oder keines */
  open(name) {
    if (name === 'menu') clear();
    for (const el of document.querySelectorAll('.sheet')) el.hidden = el.id !== name;
    $('veil').hidden = !name;
    document.body.dataset.sheet = name || '';
    if (name) { const first = $(name).querySelector('[data-first]:not([hidden])') || $(name); first.focus({ preventScroll: true }); $(name).scrollTop = 0; } else document.activeElement?.blur();
  }
  stats(save) {
    const min = Math.floor(save.time / 60), sec = String(Math.floor(save.time) % 60).padStart(2, '0'), tiers = Object.values(save.upgradeTiers).reduce((a, b) => a + b, 0), most = UPGRADES.reduce((a, u) => a + u.costs.length, 0);
    const rows = [['Spielzeit', `${min}:${sec} min`], ['Gefundene Logs', `${save.logs.length} von ${Object.keys(LOGS).length}`], ['Besiegte Gegner', save.kills], ['Upgrades', `${tiers} von ${most}`], ['Zurückgebeamt', save.beams]];
    $('stats').replaceChildren(...rows.map(([a, b]) => { const d = make('div'); d.append(make('dt', '', a), make('dd', '', String(b))); return d; }));
  }
}
