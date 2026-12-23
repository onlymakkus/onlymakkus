// Der Tisch des Hosts: Lobby, Rollen, Stimmen, Auswertung. Kein DOM, kein Netz.
// view() liefert jedem Spieler nur, was er wissen darf. Im Undercover-Modus steht
// dort auch nicht, dass jemand der Imposter ist, er soll es ja selbst nicht ahnen.
import { CATEGORIES, categoryById, sameWord, wordsOf } from './words.js';

export const HOST = 'host';
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const TWO_FROM = 6;     // ab so vielen Spielern sind zwei Imposter erlaubt
export const NAME_LENGTH = 14;
const REVEAL = 7000;           // so lange läuft die Enthüllung
const GATHER = 250;            // kleine Änderungen werden gebündelt verschickt
const REMEMBER = 400;          // so viele gespielte Wörter kommen vorerst nicht wieder

const CHOICES = {
  mode: ['classic', 'undercover'],
  imposters: [1, 2],
  hint: [true, false],
  chance: [true, false],
  wrong: ['instant', 'continue'],
  minutes: [0, 1, 2, 3, 5, 8],
};
export const DEFAULTS = { mode: 'classic', imposters: 1, hint: true, chance: true, wrong: 'instant', minutes: 3, cats: CATEGORIES.map((c) => c.id) };

export const cleanName = (name) =>
  String(name ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH).trim() || 'Gast';

/** Unbekannte oder ungültige Werte fallen auf die Voreinstellung zurück. */
export function cleanOptions(raw) {
  const o = structuredClone(DEFAULTS);
  for (const key in CHOICES) if (CHOICES[key].includes(raw?.[key])) o[key] = raw[key];
  if (Array.isArray(raw?.cats)) {
    const cats = CATEGORIES.map((c) => c.id).filter((id) => raw.cats.includes(id));
    if (cats.length) o.cats = cats;
  }
  return o;
}

export class Table {
  /**
   * @param {string} name        Name des Hosts
   * @param {object} [options]   Regeln der letzten Sitzung
   * @param {string[]} [used]    schon gespielte Wörter
   * @param {Function} send      (platzId, stand), für den Host selbst mit HOST
   * @param {Function} [save]    (daten) nach jeder Änderung, zum Fortsetzen nach dem Neuladen
   * @param {object} [restore]   Ergebnis eines früheren save
   * @param {Function} [random]  nur für Tests
   */
  constructor({ name, options, used, send, save, restore, random = Math.random }) {
    Object.assign(this, { sendTo: send, save, random });
    this.data = restore ?? {
      phase: 'lobby', // lobby | card | talk | vote | reveal | guess | over
      seats: [{ id: HOST, name: cleanName(name), online: true, wins: 0 }],
      waiting: [],    // kamen während einer Runde dazu
      options: cleanOptions(options),
      used: Array.isArray(used) ? used : [],
      round: 0,
      game: null,
    };
    if (restore) {
      for (const s of this.seats) if (s.id !== HOST) s.online = false;
      this.data.waiting = [];
    }
    this.publish();
    if (this.data.phase === 'reveal') this.#revealThen();
  }

  get seats() { return this.data.seats; }
  get game() { return this.data.game; }
  get phase() { return this.data.phase; }
  get running() { return !['lobby', 'over'].includes(this.phase); }
  #at(id) { return this.seats.findIndex((s) => s.id === id && !s.gone); }
  #roll(n) { return Math.floor(this.random() * n); }
  #pick(list) { return list[this.#roll(list.length)]; }

  // ---------- Gäste ----------
  /** Dasselbe Handy mit neuem Tab (QR-Code noch einmal gescannt)? Nur, wenn der alte Tab weg ist. */
  #returning(device) {
    if (typeof device !== 'string' || device.length < 8) return null;
    return [...this.seats, ...this.data.waiting].find((s) => s.device === device && !s.online && !s.gone) ?? null;
  }

  /** null = darf rein, sonst Grund */
  accept = (id, hello) => {
    const { seats, data } = this;
    if (seats.some((s) => s.id === id && !s.gone) || data.waiting.some((w) => w.id === id) || this.#returning(hello?.device)) return null;
    return seats.filter((s) => !s.gone).length + data.waiting.length < MAX_PLAYERS ? null : 'full';
  };

  /** Gibt die alte Kennung zurück, wenn ein Platz von einem neuen Tab übernommen wurde. */
  join(id, hello) {
    let old = null;
    const known = this.seats[this.#at(id)] ?? this.data.waiting.find((w) => w.id === id);
    const back = known ?? this.#returning(hello?.device);
    if (back) {
      if (back.id !== id) old = back.id;
      Object.assign(back, { id, online: true });
    } else {
      const device = typeof hello?.device === 'string' ? hello.device.slice(0, 64) : '';
      const guest = { id, device, name: this.#uniqueName(cleanName(hello?.name)), online: true, wins: 0 };
      (this.phase === 'lobby' ? this.seats : this.data.waiting).push(guest);
    }
    this.publish();
    return old;
  }

  #uniqueName(name) {
    const taken = [...this.seats, ...this.data.waiting].map((s) => s.name.toLowerCase());
    for (let i = 1; ; i++) {
      const next = i === 1 ? name : `${name.slice(0, NAME_LENGTH - 3)} ${i}`;
      if (!taken.includes(next.toLowerCase())) return next;
    }
  }

  setOnline(id, online) {
    const seat = this.seats[this.#at(id)] ?? this.data.waiting.find((w) => w.id === id);
    if (!seat) return;
    seat.online = online;
    // Auch ohne Änderung: Nach einer Unterbrechung muss die Uhr frisch gestellt werden.
    this.#publishSoon();
  }

  leave(id) {
    this.data.waiting = this.data.waiting.filter((w) => w.id !== id);
    const at = this.#at(id);
    if (at > 0) {
      if (this.phase === 'lobby') this.seats.splice(at, 1);
      else {
        Object.assign(this.seats[at], { gone: true, online: false });
        if (this.running) this.#left(at);
      }
    }
    this.publish();
  }

  #left(at) {
    const g = this.game;
    g.out[at] = true;
    if (this.phase === 'guess' && g.result.accused === at) this.#missed('');
    else if (['card', 'talk', 'vote'].includes(this.phase) && !this.#decide('left') && this.phase === 'vote') this.#countIfDone();
  }

  // ---------- Lobby ----------
  setOption(key, value) {
    if (this.phase !== 'lobby') return;
    if (key === 'cats' && !value?.length) return;
    this.data.options = cleanOptions({ ...this.data.options, [key]: value });
    this.publish();
  }

  /** Startet die erste oder nächste Runde. */
  start() {
    const d = this.data;
    if (this.running) return;
    d.seats = d.seats.filter((s) => !s.gone && s.online);
    d.seats.push(...d.waiting.splice(0).filter((w) => w.online));
    if (d.seats.length < MIN_PLAYERS) return this.toLobby();

    const n = d.seats.length, o = d.options, { mode } = o;
    const order = d.seats.map((_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = this.#roll(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const { word, other, category } = this.#draw(mode, o.cats);
    d.round++;
    d.game = {
      mode, word, other, category,
      hint: o.hint, chance: o.chance, wrong: o.wrong, minutes: o.minutes,
      imposters: order.slice(0, o.imposters === 2 && n >= TWO_FROM ? 2 : 1),
      starter: this.#roll(n),
      out: d.seats.map(() => false),
      ready: d.seats.map(() => false),
      votes: d.seats.map(() => undefined), // undefined = offen, null = übersprungen
      ballot: 0, timer: null, result: null, guess: null, end: null,
    };
    d.phase = 'card';
    this.publish();
  }

  #draw(mode, cats) {
    const { data: d } = this;
    const pool = cats.map(categoryById).flatMap((c) => (mode === 'undercover' ? c.pairs : wordsOf(c).map((w) => [w])).map((words) => ({ c, words })));
    let fresh = pool.filter(({ words }) => !words.some((w) => d.used.includes(w)));
    if (!fresh.length) {
      // Alles gespielt: von vorn, aber nicht gleich mit den letzten Wörtern.
      const last = d.used.slice(-6);
      d.used = d.used.filter((w) => !pool.some(({ words }) => words.includes(w)));
      fresh = pool.filter(({ words }) => !words.some((w) => last.includes(w)));
      if (!fresh.length) fresh = pool;
    }
    // Erst die Kategorie würfeln, damit große Kategorien nicht häufiger kommen.
    const c = this.#pick([...new Set(fresh.map((x) => x.c))]);
    const words = [...this.#pick(fresh.filter((x) => x.c === c)).words];
    d.used = [...d.used, ...words].slice(-REMEMBER);
    if (words.length === 2 && this.#roll(2)) words.reverse();
    return { word: words[0], other: words[1] ?? null, category: c.name };
  }

  toLobby() {
    const d = this.data;
    clearTimeout(this.wait);
    d.phase = 'lobby';
    d.game = null;
    d.seats = d.seats.filter((s) => !s.gone);
    d.seats.push(...d.waiting.splice(0));
    this.publish();
  }

  // ---------- Diskussion ----------
  talk() {
    const { game: g, data: d } = this;
    const next = this.phase === 'reveal' && g.result.next === 'talk';
    if (this.phase !== 'card' && !next) return;
    if (next) {
      if (this.#decide('left')) return this.publish();
      g.starter = this.#pick(this.#alive());
    }
    d.phase = 'talk';
    g.timer = g.minutes ? { left: g.minutes * 60000, ends: Date.now() + g.minutes * 60000 } : null;
    this.publish();
  }
  toggleTimer() {
    const t = this.game?.timer;
    if (this.phase !== 'talk' || !t) return;
    if (t.ends) Object.assign(t, { left: Math.max(0, t.ends - Date.now()), ends: null });
    else if (t.left > 0) t.ends = Date.now() + t.left;
    this.publish();
  }
  stopTimer() {
    if (this.phase !== 'talk') return;
    this.game.timer = null;
    this.publish();
  }

  // ---------- Abstimmung ----------
  #alive() { return this.game.out.flatMap((out, i) => (out ? [] : [i])); }
  #hidden() { return this.game.imposters.filter((i) => !this.game.out[i]); }

  vote() {
    if (this.phase !== 'talk') return;
    const g = this.game;
    g.ballot++;
    g.timer = null;
    g.votes = g.votes.map(() => undefined);
    this.data.phase = 'vote';
    this.publish();
  }
  #countIfDone() {
    if (this.#alive().every((i) => this.game.votes[i] !== undefined)) this.closeVote();
  }

  /** Auszählen. Der Host darf auch ohne alle Stimmen abschließen, z. B. bei leerem Akku. */
  closeVote() {
    if (this.phase !== 'vote') return;
    const g = this.game;
    const cast = this.#alive().map((i) => g.votes[i]).filter((v) => v !== undefined);
    if (!cast.length) return;
    const tally = this.seats.map((_, i) => cast.filter((v) => v === i).length);
    const skips = cast.filter((v) => v === null).length, top = Math.max(...tally);
    const leaders = tally.flatMap((n, i) => (n === top ? [i] : []));
    // Gleichstand oder genauso viele Enthaltungen: Niemand fliegt raus.
    const accused = leaders.length === 1 && top > skips && !g.out[leaders[0]] ? leaders[0] : null;
    const guilty = accused !== null && g.imposters.includes(accused);
    if (accused !== null) g.out[accused] = true;
    const r = g.result = { accused, guilty, tally, skips, next: 'talk' };
    if (guilty && g.chance) r.next = 'guess';
    else if (guilty && !this.#hidden().length) Object.assign(r, { next: 'over', winner: 'group', why: 'caught' });
    else if (accused !== null && !guilty && g.wrong === 'instant') Object.assign(r, { next: 'over', winner: 'imposter', why: 'wrong' });
    else if (accused !== null && this.#parity()) Object.assign(r, { next: 'over', winner: 'imposter', why: 'parity' });
    this.data.phase = 'reveal';
    this.publish();
    this.#revealThen();
  }

  /** So viele Imposter wie Unschuldige: Überstimmen geht nicht mehr. */
  #parity() { return this.#hidden().length * 2 >= this.#alive().length; }

  #revealThen() {
    clearTimeout(this.wait);
    if (this.game.result.next !== 'talk') this.wait = setTimeout(() => this.proceed(), REVEAL);
  }
  /** Nach der Enthüllung weiter */
  proceed() {
    if (this.phase !== 'reveal') return;
    clearTimeout(this.wait);
    const r = this.game.result;
    if (r.next === 'over') this.#finish(r.winner, r.why);
    else if (r.next === 'guess') {
      this.data.phase = 'guess';
      if (this.seats[r.accused].gone) this.#missed('');
    } else return this.talk();
    this.publish();
  }

  // ---------- Letzte Chance ----------
  #missed(text) {
    const g = this.game;
    g.guess = { by: g.result.accused, text, right: false };
    if (this.#decide('caught')) return;
    // Ein zweiter Imposter ist noch da: weiterspielen
    Object.assign(g.result, { next: 'talk', missed: true });
    this.data.phase = 'reveal';
  }
  /** Der Host beendet das Raten, z. B. wenn der Imposter nicht mehr antwortet. */
  skipGuess() {
    if (this.phase !== 'guess') return;
    this.#missed('');
    this.publish();
  }

  // ---------- Ende ----------
  /** Beendet die Runde, falls sie entschieden ist. */
  #decide(why) {
    if (!this.#hidden().length) this.#finish('group', why);
    else if (this.#parity()) this.#finish('imposter', 'parity');
    else return false;
    return true;
  }
  #finish(winner, why) {
    const g = this.game;
    clearTimeout(this.wait);
    g.end = { winner, why };
    g.timer = null;
    this.data.phase = 'over';
    this.seats.forEach((s, i) => { if (!s.gone && g.imposters.includes(i) === (winner === 'imposter')) s.wins++; });
  }

  // ---------- Eingaben der Spieler ----------
  action(id, msg) {
    const at = this.#at(id), g = this.game;
    if (at < 0 || !g || !msg) return;
    if (msg.a === 'ready') {
      if (this.phase !== 'card' || g.ready[at]) return;
      g.ready[at] = true;
      this.#publishSoon();
    } else if (msg.a === 'vote') {
      const { target } = msg;
      if (this.phase !== 'vote' || g.out[at] || g.votes[at] !== undefined) return;
      if (target !== null && (!Number.isInteger(target) || target === at || g.out[target] !== false)) return;
      g.votes[at] = target;
      this.#countIfDone();
      if (this.phase === 'vote') this.#publishSoon();
    } else if (msg.a === 'guess') {
      if (this.phase !== 'guess' || g.result.accused !== at) return;
      const text = String(msg.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!text) return;
      if (sameWord(text, g.word)) {
        g.guess = { by: at, text, right: true };
        this.#finish('imposter', 'stolen');
      } else this.#missed(text);
      this.publish();
    }
  }

  // ---------- Verteilen ----------
  #card(at) {
    const g = this.game;
    if (g.mode === 'undercover') return { word: g.imposters.includes(at) ? g.other : g.word };
    const card = g.imposters.includes(at) ? { imposter: true } : { imposter: false, word: g.word };
    if (g.hint) card.category = g.category;
    return card;
  }

  view(at) {
    const { data: d, game: g } = this;
    const v = {
      phase: d.phase, round: d.round, you: at, options: d.options,
      seats: d.seats.map((s, i) => ({ name: s.name, online: s.online, wins: s.wins, ...(s.gone && { gone: true }), ...(g?.out[i] && { out: true }) })),
      waiting: d.waiting.map((w) => w.name),
    };
    if (!g) return v;
    Object.assign(v, { mode: g.mode, count: g.imposters.length, ballot: g.ballot, card: this.#card(at) });
    if (d.phase === 'card') v.ready = g.ready;
    if (d.phase === 'card' || d.phase === 'talk') v.starter = g.starter;
    if (d.phase === 'talk' && g.timer) v.timer = { left: g.timer.ends ? Math.max(0, g.timer.ends - Date.now()) : g.timer.left, on: !!g.timer.ends, total: g.minutes * 60000 };
    if (d.phase === 'vote') v.voted = g.votes.map((x) => x !== undefined);
    if (['reveal', 'guess'].includes(d.phase)) {
      const { accused, guilty, tally, skips, next, missed } = g.result;
      v.result = { accused, guilty, tally, skips, next, missed };
      if (missed) v.guess = g.guess;
    }
    if (d.phase === 'over') v.end = { ...g.end, guess: g.guess, imposters: g.imposters, word: g.word, other: g.other, category: g.category };
    return v;
  }

  #publishSoon() { this.soon ??= setTimeout(() => this.publish(), GATHER); }
  publish() {
    clearTimeout(this.soon);
    this.soon = null;
    if (this.closed) return;
    this.save?.(this.data);
    this.seats.forEach((s, i) => { if (!s.gone) this.sendTo(s.id, this.view(i)); });
    for (const w of this.data.waiting) this.sendTo(w.id, { phase: 'wait', seats: this.seats.filter((s) => !s.gone).map(({ name, online, wins }) => ({ name, online, wins })) });
  }
  close() {
    this.closed = true;
    clearTimeout(this.wait);
    clearTimeout(this.soon);
  }
}
