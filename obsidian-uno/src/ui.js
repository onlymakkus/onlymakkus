// Darstellung des Tischs: Anordnung, Handfächer, Flüge und Effekte. Zustände
// kommen fertig vom Host, Ereignisse werden nacheinander abgespielt.
import { COLORS, COLOR_NAMES, isWild } from './gameEngine.js';
import { BACK, cardName, face, glyph } from './cards.js';
import { atmosphere, burst, centerOf, flash, ring, tapGlow } from './polish.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const make = (tag, className, html = '') => {
  const el = document.createElement(tag);
  el.className = className;
  el.innerHTML = html;
  return el;
};
const ORDER = { b: 0, g: 1, y: 2, r: 3 };
const VALUES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2', 'wild', '+4'];
const rank = (card) => (card.c ? ORDER[card.c] : 4) * 20 + VALUES.indexOf(card.v);
const NEON = { b: '#35d0ff', g: '#2ff0a0', y: '#ffbf47', r: '#ff4a94' };
const TURN = 15000; // eine Umdrehung des Richtungsrings
const tilt = (id) => ((id * 47) % 27) - 13;

export class TableUI {
  /** @param on { action(a), sound } */
  constructor(on) {
    this.on = on;
    this.queue = [];
    this.hand = new Map(); // Kartennummer → { card, el }
    this.order = [];
    this.foes = [];
    this.root = $('game');
    atmosphere({ after: document.querySelector('.auras') });
    tapGlow('.btn, .call, .orb');
    this.#buildRing();
    $('deck').innerHTML = BACK.repeat(3);
    this.#bindHand();
    $('deck').onclick = () => this.draw();
    $('take').onclick = () => this.draw();
    $('keep').onclick = () => this.#send({ a: 'pass' });
    $('uno').onclick = () => this.#send({ a: 'uno' }, false);
    $('catch').onclick = () => this.#send({ a: 'catch' }, false);
    this.#buildWheel();
    addEventListener('resize', () => this.layout());
    this.layout();
  }

  // ---------- Aufbau ----------
  #buildRing() {
    const R = 92;
    const comets = (dir) => {
      let s = '';
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < 16; i++) {
          const a = ((k * 120 - dir * i * 3.4) * Math.PI) / 180, f = 1 - i / 16;
          s += `<circle cx="${(R * Math.cos(a)).toFixed(2)}" cy="${(R * Math.sin(a)).toFixed(2)}" r="${(0.45 + 1.35 * f).toFixed(2)}" opacity="${(f * f).toFixed(2)}"/>`;
        }
        // Spitze als Pfeil, damit die Richtung auch im Stand lesbar ist
        const a = k * 120;
        s += `<path transform="rotate(${a}) translate(${R} 0) scale(1 ${dir})" d="M-4.200-1 0 5.500 4.200-1 0 .8Z"/>`;
      }
      return `<g class="comets" data-dir="${dir}">${s}</g>`;
    };
    $('ring').innerHTML = `<svg viewBox="-100 -100 200 200"><circle class="track" r="${R}"/><circle class="track soft" r="${R}"/></svg>`
      + `<svg class="spin" viewBox="-100 -100 200 200">${comets(1)}${comets(-1)}</svg>`;
    this.spin = document.querySelector('#ring .spin').animate(
      [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: TURN, iterations: Infinity });
    // Weit in der Mitte beginnen, damit die Drehung auch rückwärts nie am Anfang ankommt.
    this.spin.currentTime = TURN * 4000;
    this.dir = 1;
    this.root.dataset.dir = 1;
  }

  #setDir(dir, animated) {
    if (dir === this.dir) return;
    this.dir = dir;
    this.root.dataset.dir = dir;
    if (calm.matches) return;
    const turn = (this.turning = {});
    const from = this.spin.playbackRate, start = performance.now(), time = animated ? 1300 : 1;
    const frame = (now) => {
      if (this.turning !== turn) return;
      const t = Math.min(1, (now - start) / time), k = t * t * (3 - 2 * t);
      // Beim Umkehren kurz Schwung holen, dann ruhig weiterdrehen
      this.spin.playbackRate = from + (dir - from) * k + dir * Math.sin(Math.PI * t) * (animated ? 5 : 0) * t;
      if (t < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    if (animated) $('ring').animate([{ scale: 1 }, { scale: 1.09, offset: 0.35 }, { scale: 1 }], { duration: 900, easing: 'ease-in-out' });
  }

  #buildWheel() {
    const wheel = document.querySelector('.wheel');
    for (const c of COLORS) {
      const b = make('button', 'orb', `<svg viewBox="-12 -12 24 24">${glyph(c)}</svg><span>${COLOR_NAMES[c]}</span>`);
      b.type = 'button';
      b.dataset.c = c;
      b.onclick = () => this.#closeWheel(c);
      wheel.append(b);
    }
    $('colors').onclick = (e) => { if (e.target === $('colors')) this.#closeWheel(); };
    $('colors').onkeydown = (e) => { if (e.key === 'Escape') this.#closeWheel(); };
  }
  #closeWheel(color) {
    const id = this.choosing;
    this.choosing = null;
    $('colors').hidden = true;
    this.raise(null);
    if (id != null && color) this.#send({ a: 'play', id, color });
  }

  // ---------- Anordnung ----------
  layout() {
    const W = innerWidth, H = innerHeight;
    const flat = H < 520 && W > H, tall = W < 720 && !flat;
    document.body.classList.toggle('flat', flat);
    document.body.classList.toggle('tall', tall);
    const top = flat ? 46 : tall ? 118 : 92;
    let R, cy, cw;
    if (flat) { R = Math.min(H * 0.25, 105); cy = H * 0.49; cw = Math.min(62, H * 0.17); }
    else if (tall) {
      // Zwischen Mitspielern und Hand bleibt Platz für Ansage und Knöpfe.
      cw = Math.min(W * 0.205, H * 0.125, 130);
      const from = top + 58, to = H - cw * 1.5 - 148;
      R = Math.min(W * 0.4, (to - from) / 2);
      cy = (from + to) / 2;
    }
    else { R = Math.min(H * 0.205, 210); cy = H * 0.455; cw = Math.min(H * 0.142, 122); }
    Object.assign(this, { W, H, flat, tall, top, R, cy, cw });
    this.pw = Math.min(cw, R * 0.66); // Karten in der Mitte
    const a = tall ? W * 0.58 : Math.min(W * 0.44, 700), b = tall ? 150 : flat ? H * 0.6 : cy - top + R * 0.35;
    Object.assign(this, { a, b });
    const s = this.root.style;
    s.setProperty('--cw', `${cw}px`);
    s.setProperty('--pw', `${this.pw}px`);
    s.setProperty('--r', `${R}px`);
    s.setProperty('--cy', `${cy}px`);
    s.setProperty('--dome-a', `${a}px`);
    s.setProperty('--dome-b', `${b}px`);
    s.setProperty('--dome-top', `${top}px`);
    this.#placeFoes();
    this.#placeHand();
  }

  #placeFoes() {
    const n = this.foes.length;
    this.foes.forEach((foe, i) => {
      let x;
      if (this.tall) x = n === 1 ? 0 : ((i / (n - 1)) * 2 - 1) * Math.min(this.W / 2 - 40, n === 2 ? this.W * 0.3 : Infinity);
      else {
        const reach = [0, 0, 0.62, 0.86, 0.95, 0.985][n];
        x = n === 1 ? 0 : -this.a * reach * Math.cos((i / (n - 1)) * Math.PI);
      }
      const y = this.top + this.b * (1 - Math.sqrt(Math.max(0, 1 - (x / this.a) ** 2)));
      foe.el.style.transform = `translate(${this.W / 2 + x}px, ${y}px) translate(-50%, -50%)`;
    });
  }

  #placeHand() {
    const n = this.order.length, { cw } = this;
    const room = Math.min(this.flat ? this.W * 0.56 : this.W - 20, 1050);
    const gap = n > 1 ? Math.min(cw * 0.66, (room - cw - 8) / (n - 1)) : 0;
    const step = Math.min(4.2, 34 / Math.max(n, 1)), ch = cw * 1.5;
    const left = this.W / 2 - (gap * (n - 1) + cw) / 2;
    const base = this.H - ch * (this.flat ? 0.86 : 1) - (this.flat ? 0 : this.tall ? 20 : 26);
    this.fan = { left, gap, n, base };
    const box = $('hand').style;
    box.top = `${base - 16}px`;
    this.order.forEach((id, i) => {
      const { el } = this.hand.get(id), k = i - (n - 1) / 2;
      const angle = k * step, sag = Math.abs(k) ** 1.7 * step * (cw / 100) * 0.62;
      const up = id === this.raised ? cw * 0.42 : this.can?.has(id) ? cw * 0.15 : 0;
      const scale = id === this.raised ? 1.1 : 1;
      el.style.zIndex = i;
      el.style.transform = `translate(${left + i * gap}px, ${16 + Math.min(sag, 26) - up}px) rotate(${id === this.raised ? angle * 0.35 : angle}deg) scale(${scale})`;
    });
  }

  // ---------- Eigene Hand ----------
  #bindHand() {
    const box = $('hand');
    const pick = (e) => {
      const { left, gap, n } = this.fan, x = e.clientX - left;
      if (!n || x < 0 || x > gap * (n - 1) + this.cw) return null;
      return this.order[Math.min(n - 1, Math.floor(x / (gap || 1)))];
    };
    const touch = (e) => e.pointerType !== 'mouse';
    box.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      this.pressed = { x: e.clientX, y: e.clientY };
      if (touch(e)) box.setPointerCapture(e.pointerId);
      this.raise(pick(e));
    });
    // Mit dem Finger über den Fächer gleiten hebt die Karte darunter an, Loslassen legt sie.
    box.addEventListener('pointermove', (e) => {
      if (touch(e) && !this.pressed) return;
      if (this.pressed && e.clientY < this.pressed.y - 24 && touch(e)) return; // nach oben werfen
      this.raise(this.pressed && e.clientY > this.pressed.y + 50 ? null : pick(e));
    });
    box.addEventListener('pointerup', (e) => {
      const id = this.raised;
      const pressed = this.pressed;
      this.pressed = null;
      if (touch(e)) this.raise(null);
      if (pressed && id != null) this.playCard(id);
    });
    box.addEventListener('pointercancel', () => { this.pressed = null; this.raise(null); });
    box.addEventListener('pointerleave', (e) => { if (!touch(e)) { this.pressed = null; this.raise(null); } });
  }

  raise(id) {
    if (this.choosing != null || this.raised === id) return;
    this.raised = id;
    this.#placeHand();
  }

  playCard(id) {
    const item = this.hand.get(id);
    if (!item || this.locked) return;
    if (!this.can?.has(id)) {
      this.on.sound.deny();
      item.el.firstElementChild.animate([{ translate: 0 }, { translate: '-5px' }, { translate: '5px' }, { translate: '-3px' }, { translate: 0 }], 260);
      return;
    }
    if (!isWild(item.card)) return this.#send({ a: 'play', id });
    this.raise(id);
    this.choosing = id;
    this.on.sound.wild();
    $('colors').hidden = false;
    document.querySelector('.wheel button').focus({ preventScroll: true });
  }
  draw() {
    const v = this.view;
    if (!v || this.locked || v.turn !== v.you || v.winner !== null) return;
    this.#send({ a: v.drawn === null ? 'draw' : 'pass' });
  }
  key(k) {
    if (!$('colors').hidden) return;
    if (k === 'z') this.draw();
    else if (k === 'u' && !$('uno').hidden) $('uno').click();
    else if (k === 'e' && !$('catch').hidden) $('catch').click();
  }

  #send(action, lock = true) {
    if (lock) {
      this.locked = true;
      // Kommt keine Antwort (Leitung weg), darf man es wieder versuchen.
      clearTimeout(this.unlock);
      this.unlock = setTimeout(() => { this.locked = false; }, 4000);
    }
    this.on.action(action);
  }

  #addCard(card, from) {
    const el = make('button', 'card own', face(card));
    el.type = 'button';
    if (card.c) el.dataset.c = card.c;
    el.setAttribute('aria-label', cardName(card));
    el.onclick = (e) => { if (!e.detail) this.playCard(card.id); }; // Tastatur, Zeiger siehe #bindHand
    el.onfocus = () => { if (el.matches(':focus-visible')) this.raise(card.id); };
    el.onblur = () => { if (this.raised === card.id) this.raise(null); };
    if (from) {
      const top = this.fan.base - 16;
      el.style.transform = `translate(${from.x - this.cw / 2}px, ${from.y - top - this.cw * 0.75}px) rotate(-8deg) scale(${this.pw / this.cw})`;
    }
    this.hand.set(card.id, { card, el });
    const at = this.order.findIndex((id) => rank(this.hand.get(id).card) > rank(card));
    this.order.splice(at < 0 ? this.order.length : at, 0, card.id);
    const next = this.order[this.order.indexOf(card.id) + 1];
    $('hand').insertBefore(el, next === undefined ? null : this.hand.get(next).el);
    el.getBoundingClientRect(); // Startlage festhalten, dann gleitet die Karte an ihren Platz
  }
  #removeCard(id) {
    const item = this.hand.get(id);
    if (!item) return;
    item.el.remove();
    this.hand.delete(id);
    this.order = this.order.filter((x) => x !== id);
    if (this.raised === id) this.raised = null;
  }

  // ---------- Mitspieler ----------
  setSeats(seats, you) {
    this.seats = seats;
    const n = seats.length;
    // Reihum von links nach rechts: So läuft die Runde im Uhrzeigersinn.
    const list = Array.from({ length: n - 1 }, (_, i) => (you + 1 + i) % n);
    if (list.length !== this.foes.length || list.some((s, i) => s !== this.foes[i].seat)) {
      this.foes = list.map((seat) => {
        const el = make('div', 'foe', '<div class="disc"><b></b></div><div class="mini"></div><span class="count"></span><p><span></span><small></small></p>');
        return { seat, el, shown: -1 };
      });
      $('foes').replaceChildren(...this.foes.map((f) => f.el));
      this.#placeFoes();
    }
    for (const foe of this.foes) {
      const { name, kind, online } = seats[foe.seat];
      foe.el.querySelector('.disc b').textContent = [...name][0].toUpperCase();
      foe.el.querySelector('p span').textContent = name;
      foe.el.querySelector('small').textContent = kind === 'bot' ? 'KI' : online ? '' : 'offline';
      foe.el.classList.toggle('off', !online);
    }
  }
  #foe(seat) { return this.foes.find((f) => f.seat === seat); }
  #setCount(seat, n) {
    this.counts[seat] = n;
    const foe = this.#foe(seat);
    if (!foe || foe.shown === n) return;
    foe.shown = n;
    foe.el.querySelector('.count').textContent = n;
    const show = Math.min(n, this.tall ? 5 : 7);
    foe.el.querySelector('.mini').innerHTML = Array.from({ length: show }, (_, i) =>
      `<i style="transform:translateX(${((i - (show - 1) / 2) * 7).toFixed(1)}px) rotate(${((i - (show - 1) / 2) * 7).toFixed(1)}deg)"></i>`).join('');
  }

  // ---------- Orte ----------
  #spot(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  #seatSpot(seat) {
    const foe = this.#foe(seat);
    return foe ? this.#spot(foe.el.querySelector('.disc')) : { x: this.W / 2, y: this.H - this.cw * 0.8 };
  }

  // ---------- Flüge und Effekte ----------
  /** Karte fliegt im Bogen von a nach b. a, b = { x, y, w, rot } */
  async #fly(card, a, b, { time = 420, flip = false } = {}) {
    if (calm.matches) return;
    const el = make('div', card ? 'flight' : 'flight down', `<div class="turn"><div class="card">${card ? face(card) : BACK}</div>${flip ? `<div class="card back">${BACK}</div>` : ''}</div>`);
    if (card?.c) el.dataset.c = card.c;
    $('fx').append(el);
    const at = (p, s = 1) => `translate(${p.x}px, ${p.y}px) rotate(${p.rot ?? 0}deg) scale(${(p.w / this.pw) * s})`;
    const lift = Math.min(90, Math.hypot(b.x - a.x, b.y - a.y) * 0.16);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - lift, w: (a.w + b.w) / 2, rot: ((a.rot ?? 0) + (b.rot ?? 0)) / 2 };
    const timing = { duration: time, fill: 'both' };
    if (flip) el.firstElementChild.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], { ...timing, duration: time * 0.8, easing: 'ease-in-out' });
    await el.animate([
      { transform: at(a), easing: 'cubic-bezier(.3, .1, .7, .8)' },
      { transform: at(mid, 1.16), offset: 0.48, easing: 'cubic-bezier(.3, .3, .4, 1)' },
      { transform: at(b) },
    ], timing).finished.catch(() => {});
    el.remove();
  }

  #wave(color, big = false) {
    if (calm.matches) return;
    for (let i = 0; i < (big ? 3 : 1); i++) {
      const el = make('i', 'wave');
      if (color) el.dataset.c = color;
      $('fx').append(el);
      el.animate([{ transform: 'translate(-50%, -50%) scale(.35)', opacity: big ? 0.9 : 0.55 }, { transform: `translate(-50%, -50%) scale(${big ? 2.3 + i * 0.4 : 1.25})`, opacity: 0 }],
        { duration: big ? 900 : 520, delay: i * 110, easing: 'cubic-bezier(.1, .7, .3, 1)', fill: 'both' }).onfinish = () => el.remove();
    }
  }
  #shake(power) {
    if (calm.matches) return;
    const frames = [{ transform: 'none' }];
    for (let i = 0; i < 9; i++) {
      const f = power * (1 - i / 9), side = i % 2 ? -1 : 1;
      frames.push({ transform: `translate(${(side * f * (0.6 + Math.random() * 0.4)).toFixed(1)}px, ${((Math.random() - 0.5) * f * 1.3).toFixed(1)}px)` });
    }
    frames.push({ transform: 'none' });
    this.root.animate(frames, { duration: 430, easing: 'linear' });
  }
  #flash(color) {
    const el = make('i', 'flash');
    if (color) el.dataset.c = color;
    $('fx').append(el);
    el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], 650).onfinish = () => el.remove();
  }
  /** Kurzer Zuruf an einem Platz */
  shout(seat, text, kind = '') {
    const p = this.#seatSpot(seat), own = !this.#foe(seat);
    const el = make('b', `shout ${kind}`);
    el.textContent = text;
    $('fx').append(el);
    const y = own ? this.H - this.cw * 1.5 - 150 : p.y + 6;
    const half = el.offsetWidth / 2 + 8;
    const x = Math.min(this.W - half, Math.max(half, p.x));
    const at = (dy, s) => `translate(${x}px, ${y + dy}px) translate(-50%, -50%) scale(${s})`;
    el.animate([{ transform: at(12, 0.5), opacity: 0 }, { transform: at(0, 1.1), opacity: 1, offset: 0.14 }, { transform: at(0, 1), opacity: 1, offset: 0.75 }, { transform: at(-16, 1), opacity: 0 }],
      { duration: 1500, easing: 'ease-out', fill: 'both' }).onfinish = () => el.remove();
  }
  shards() {
    if (calm.matches) return;
    for (let i = 0; i < 44; i++) {
      const el = make('i', 'shard');
      el.dataset.c = COLORS[i % 4];
      $('fx').append(el);
      const a = Math.random() * Math.PI * 2, d = (0.25 + Math.random() * 0.75) * Math.max(this.W, this.H) * 0.55;
      const x = this.W / 2, y = this.cy, s = 0.5 + Math.random() * 1.1, r = Math.random() * 900 - 450;
      el.animate([
        { transform: `translate(${x}px, ${y}px) scale(0)`, opacity: 1 },
        { transform: `translate(${x + Math.cos(a) * d}px, ${y + Math.sin(a) * d * 0.8}px) rotate(${r}deg) scale(${s})`, opacity: 1, offset: 0.45, easing: 'ease-in' },
        { transform: `translate(${x + Math.cos(a) * d * 1.15}px, ${y + Math.sin(a) * d * 0.8 + 260}px) rotate(${r * 1.6}deg) scale(${s})`, opacity: 0 },
      ], { duration: 1900 + Math.random() * 900, easing: 'cubic-bezier(.1, .8, .3, 1)', fill: 'both' }).onfinish = () => el.remove();
    }
  }

  // ---------- Ablauf ----------
  /** Neuer Stand vom Host. Ereignisse laufen nacheinander, Rückstau wird übersprungen. */
  push(msg) {
    this.queue.push(msg);
    if (!this.running) this.#run();
  }
  async #run() {
    this.running = true;
    while (this.queue.length) {
      const msg = this.queue.shift();
      const turnBefore = this.view?.turn, stepBefore = this.view?.step;
      try {
        const fresh = !this.view || msg.events.some((e) => e.t === 'deal');
        if (fresh) await this.#deal(msg, msg.events.length > 0);
        else {
          this.setSeats(msg.seats, msg.you);
          for (const e of msg.events) {
            if (this.queue.length > 2 || document.hidden) break;
            await this.#play(e, msg.view);
          }
        }
      } catch (err) { console.error(err); }
      this.#apply(msg);
      const v = msg.view;
      if (v.winner === null && v.turn === v.you && (turnBefore !== v.turn || (stepBefore !== v.step && v.drawn === null))) this.on.sound.turn();
      this.on.shown(msg);
      if (this.stopped) break;
    }
    this.running = false;
  }
  reset() {
    this.queue.length = 0;
    this.view = null;
    this.can = null;
    this.locked = false;
    this.#closeWheel();
    this.foes = [];
    $('foes').replaceChildren();
    this.#emptyHand();
    $('pile').replaceChildren();
    $('fx').replaceChildren();
  }
  #emptyHand() {
    this.hand.clear();
    this.order = [];
    this.raised = null;
    $('hand').replaceChildren();
  }

  async #deal({ seats, you, view }, animated) {
    this.#emptyHand();
    this.counts = view.counts.map(() => 0);
    this.foes = [];
    this.setSeats(seats, you);
    $('pile').replaceChildren();
    for (const card of view.pile) this.#lay(card);
    this.#paint(view);
    this.#setDir(view.dir, false);
    this.can = null;
    this.#status('');
    if (!animated || document.hidden || calm.matches) return;
    const from = this.#spot($('deck'));
    for (let i = 0; i < view.hand.length; i++) {
      this.on.sound.draw();
      this.#addCard(view.hand[i], from);
      this.#placeHand();
      for (const foe of this.foes) {
        const p = this.#seatSpot(foe.seat);
        this.#fly(null, { ...from, w: this.pw }, { ...p, w: this.pw * 0.4, rot: 30 }, { time: 320 }).then(() => this.view || this.#setCount(foe.seat, i + 1));
      }
      await wait(95);
    }
    await wait(300);
  }

  async #play(e, view) {
    const { sound } = this.on;
    if (e.t === 'play') {
      const own = this.hand.get(e.card.id), me = e.seat === view.you;
      const to = { ...this.#spot($('pile')), w: this.pw, rot: tilt(e.card.id) };
      let from;
      if (own) {
        const r = own.el.getBoundingClientRect();
        from = { x: r.left + r.width / 2, y: r.top + r.height / 2, w: this.cw, rot: 0 };
        this.#removeCard(e.card.id);
        this.can = null;
        this.#placeHand();
      } else from = { ...this.#seatSpot(e.seat), w: this.pw * 0.45, rot: -20 };
      this.#setCount(e.seat, this.counts[e.seat] - 1);
      sound.slide();
      await this.#fly(e.card, from, to, { flip: !me });
      this.#lay(e.card);
      sound.land();
      this.root.dataset.c = e.color;
      const big = e.card.v === '+4', hit = big || e.card.v === '+2';
      this.#wave(e.color, hit);
      const at = centerOf($('pile')), neon = NEON[e.color];
      burst(at.x, at.y, { colors: [neon, '#fff'], count: hit ? 46 : 18, speed: hit ? 520 : 300 });
      if (hit) {
        ring(at.x, at.y, { color: neon, radius: this.pw * 2.6, width: 5 });
      }
      if (hit) {
        sound.hit(big);
        this.#shake(big ? 13 : 8);
        this.#flash(e.color);
      } else if (e.card.v === 'wild') sound.wild();
      if (isWild(e.card)) this.shout(e.seat, COLOR_NAMES[e.color], `color ${e.color}`);
    } else if (e.t === 'draw') {
      const from = { ...this.#spot($('deck')), w: this.pw };
      if (e.why === 'penalty') this.shout(e.seat, `+${e.n}`, 'bad');
      for (let i = 0; i < e.n; i++) {
        sound.draw();
        const card = e.cards?.[i];
        if (card) {
          this.#addCard(card, from);
          this.counts[e.seat]++;
          this.#placeHand();
        } else {
          this.#fly(null, from, { ...this.#seatSpot(e.seat), w: this.pw * 0.4, rot: 25 }, { time: 340 });
          this.#setCount(e.seat, this.counts[e.seat] + 1);
        }
        await wait(e.n > 6 ? 70 : 110);
      }
      await wait(200);
    } else if (e.t === 'skip') {
      sound.skip();
      const at = this.#seatSpot(e.seat);
      ring(at.x, at.y, { color: NEON.r, radius: 80 });
      this.shout(e.seat, 'Aussetzen', 'bad');
      await wait(240);
    } else if (e.t === 'rev') {
      sound.reverse();
      this.#setDir(e.dir, true);
      await wait(300);
    } else if (e.t === 'pass') {
      this.shout(e.seat, 'behält');
    } else if (e.t === 'uno') {
      sound.uno();
      const at = this.#seatSpot(e.seat);
      burst(at.x, at.y, { colors: Object.values(NEON), count: 40, speed: 430 });
      ring(at.x, at.y, { color: NEON.y, radius: 130, width: 4 });
      this.shout(e.seat, 'UNO!', 'uno');
    } else if (e.t === 'caught') {
      sound.caught();
      flash(NEON.r, 0.35);
      const spot = this.#seatSpot(e.seat);
      burst(spot.x, spot.y, { colors: [NEON.r, '#fff'], count: 30 });
      const who = this.seats[e.seat].name;
      this.shout(e.seat, e.by === null ? 'UNO vergessen' : 'Erwischt!', 'bad');
      this.#status(e.seat === view.you ? 'UNO vergessen, das kostet zwei Karten.' : `${who} hat UNO vergessen.`);
      await wait(350);
    } else if (e.t === 'hurry') {
      if (e.seat === view.you) {
        sound.warn();
        this.hurry = view.step;
      }
    }
  }

  #lay(card) {
    const el = make('div', 'card', face(card));
    if (card.c) el.dataset.c = card.c;
    el.dataset.id = card.id;
    el.style.transform = `rotate(${tilt(card.id)}deg) translate(${(card.id % 7) - 3}px, ${(card.id % 5) - 2}px)`;
    $('pile').append(el);
    while ($('pile').children.length > 4) $('pile').firstElementChild.remove();
  }

  #paint(view) {
    this.root.dataset.c = view.color;
    $('deck').dataset.level = view.deck > 40 ? 3 : view.deck > 12 ? 2 : view.deck ? 1 : 0;
  }

  #apply({ view, seats, you }) {
    const won = view.winner !== null && this.view?.winner === null;
    const myTurn = view.turn === you && view.winner === null && this.view && this.view.turn !== you;
    this.view = view;
    this.locked = false;
    if (myTurn) ring(this.W / 2, this.cy, { color: NEON[view.color], radius: this.R * 1.25, width: 3, life: 0.7 });
    if (won) flash(view.winner === you ? NEON.y : NEON.b, 0.45);
    clearTimeout(this.unlock);
    this.setSeats(seats, you);
    this.#paint(view);
    this.#setDir(view.dir, false);
    view.counts.forEach((n, i) => this.#setCount(i, n));
    if (Number($('pile').lastElementChild?.dataset.id ?? -1) !== view.pile.at(-1).id) {
      $('pile').replaceChildren();
      for (const card of view.pile) this.#lay(card);
    }
    const wanted = new Set(view.hand.map((c) => c.id));
    for (const id of [...this.order]) if (!wanted.has(id)) this.#removeCard(id);
    for (const card of view.hand) if (!this.hand.has(card.id)) this.#addCard(card);

    const mine = view.turn === you && view.winner === null;
    this.can = new Set(view.playable);
    if (this.choosing != null && !this.can.has(this.choosing)) this.#closeWheel();
    for (const [id, { el }] of this.hand) {
      el.classList.toggle('can', this.can.has(id));
      el.classList.toggle('dim', mine && !this.can.has(id));
      el.classList.toggle('new', view.drawn === id);
    }
    this.root.classList.toggle('mine', mine);
    this.#placeHand();
    for (const foe of this.foes) {
      foe.el.classList.toggle('active', view.turn === foe.seat && view.winner === null);
      foe.el.classList.toggle('uno', view.counts[foe.seat] === 1 && view.said[foe.seat]);
    }
    $('stack').hidden = !view.pending;
    $('stack').textContent = `+${view.pending}`;

    const { uno } = view;
    $('uno').hidden = uno?.seat !== you;
    $('catch').hidden = !(uno?.open && uno.seat !== you);
    $('take').hidden = !(mine && view.pending);
    $('take').textContent = `${view.pending} ziehen`;
    $('keep').hidden = !(mine && view.drawn !== null);
    $('deck').classList.toggle('hint', mine && !view.playable.length);
    $('deck').disabled = !mine || view.drawn !== null;
    if (view.winner !== null) this.#status('');
    else if (!mine) this.#status(`${seats[view.turn].name} ist dran`);
    else if (view.step === this.hurry) this.#status('Beeil dich, sonst zieht die KI für dich', 'now');
    else if (view.pending) this.#status('Kontern oder ziehen?', 'now');
    else if (view.drawn !== null) this.#status('Legen oder behalten?', 'now');
    else if (!view.playable.length) this.#status('Nichts passt, zieh eine Karte', 'now');
    else this.#status('Du bist dran', 'now');
  }
  #status(text, kind = '') {
    $('status').textContent = text;
    $('status').className = kind;
  }
}
