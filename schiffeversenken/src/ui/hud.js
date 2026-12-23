import { FLEET } from '../game/board.js';

export const $ = (id) => document.getElementById(id);

const ICON = {
  on: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/></svg>',
  off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.5z"/><path d="m16 9.500 5 5M21 9.500l-5 5"/></svg>',
};

export const hud = {
  screen(name) { document.body.dataset.screen = name; },
  get current() { return document.body.dataset.screen; },

  status(text, turn = '') {
    $('status').hidden = !text;
    $('status').dataset.turn = turn;
    $('statusText').textContent = text ?? '';
  },
  notice(text) {
    $('notice').hidden = !text;
    $('notice').textContent = text ?? '';
  },
  banner(text) {
    $('banner').hidden = !text;
    $('banner').textContent = text ?? '';
  },
  mute(muted) {
    $('mute').innerHTML = muted ? ICON.off : ICON.on;
    $('mute').setAttribute('aria-label', muted ? 'Ton einschalten' : 'Ton ausschalten');
  },
  /** row: Zeile des Geschehens, die Schrift weicht auf die andere Hälfte aus. */
  callout(kind, title, sub = '', row = 9) {
    const el = $('callout');
    el.className = `callout ${kind} ${row < 5 ? 'low' : ''}`;
    el.textContent = title;
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      el.append(s);
    }
    void el.offsetWidth; // Animation neu starten
    el.classList.add('go');
  },
  fleets() {
    for (const id of ['ownFleet', 'enemyFleet'])
      $(id).querySelector('ul').innerHTML = FLEET.map((s) =>
        `<li data-ship="${s.id}" aria-label="${s.name}, ${s.size} Felder"><span>${s.name}</span><div class="hull">${'<b></b>'.repeat(s.size)}</div></li>`).join('');
  },
  shipHit(id, part) {
    $('ownFleet').querySelectorAll(`[data-ship="${id}"] b`)[part]?.classList.add('hit');
  },
  shipSunk(panel, id) {
    const li = $(panel).querySelector(`[data-ship="${id}"]`);
    li.classList.add('sunk');
    li.setAttribute('aria-label', `${li.textContent}, versenkt`);
  },
  view(v) {
    const r = document.querySelector(`input[name=view][value=${v}]`);
    if (r) r.checked = true;
  },

  /** Freier Bereich für die Kamera, abhängig von den sichtbaren Flächen. */
  insets(view) {
    const w = innerWidth, h = innerHeight;
    if (view === 'menu') {
      const p = $(hud.current === 'lobby' ? 'lobby' : 'menu').getBoundingClientRect();
      return w / h < 0.9
        ? { left: 0, right: 0, top: 56, bottom: Math.min(h * 0.72, p.height + 14) }
        : { left: p.left + p.width, right: 0, top: 0, bottom: 0 };
    }
    const top = 66;
    if (hud.current === 'battle') {
      const f = $('ownFleet').getBoundingClientRect(), c = document.querySelector('.controls').getBoundingClientRect();
      const below = f.top > h * 0.45 && f.width > w * 0.3;
      return below
        ? { left: 6, right: 6, top, bottom: h - f.top + 8 }
        : { left: f.right + 10, right: f.right + 10, top, bottom: h - c.top + 8 };
    }
    const dock = $(hud.current === 'over' ? 'over' : 'place').getBoundingClientRect();
    return { left: 8, right: 8, top, bottom: dock.height + 28 };
  },
};
