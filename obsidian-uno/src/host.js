// Der Tisch des Hosts: Plätze, Lobby, Bots und Fristen. Prüft jede Aktion über
// die Spielregeln und verteilt an jeden Platz nur dessen eigene Sicht.
import { act, createGame, eventsFor, forgive, MAX_PLAYERS, punish, roundPoints, view } from './gameEngine.js';
import { BOT_NAMES, chooseMove } from './ai.js';

export const HOST = 'host';
export const NAME_LENGTH = 14;
const TIME = {
  bot: [1000, 1700],
  perCard: 130,       // Zeit für die Zieh-Animation
  away: 7000,         // so lange wird auf einen getrennten Spieler gewartet
  hurry: 35000,       // Mahnung, wenn jemand nicht zieht ...
  idle: 15000,        // ... danach zieht die KI für ihn
  unoOpen: 2300,      // so lange kann nur der Spieler selbst UNO rufen
  unoEnd: 7000,       // danach ist es niemandem aufgefallen
  unoAuto: 4500,      // Strafe bei „automatisch“
};
const between = ([a, b]) => a + Math.random() * (b - a);

export const cleanName = (name) =>
  String(name ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH).trim() || 'Gast';

export class Table {
  /**
   * @param {string} name       Name des Hosts
   * @param {Function} send     (platzId, nachricht), für den Host selbst mit HOST
   * @param {Function} [save]   (json) nach jeder Änderung, zum Fortsetzen nach dem Neuladen
   * @param {object} [restore]  Ergebnis eines früheren save
   * @param {number} [speed]    nur für Tests: Faktor für alle Fristen
   * @param {object} [botNames] eigene Bot-Namen, Schlüssel ist der ursprüngliche Name
   */
  constructor({ name, send, save, restore, speed = 1, botNames = {} }) {
    this.botNames = botNames;
    this.send = send;
    this.save = save;
    this.speed = speed;
    this.timers = new Map();
    this.data = restore ?? {
      phase: 'lobby', // lobby | game | over
      seats: [{ id: HOST, kind: 'host', name: cleanName(name), online: true, wins: 0, points: 0 }],
      waiting: [],    // kamen während einer Runde dazu
      options: { stack: true, until: false, uno: 'catch' },
      round: 0, bots: 0, game: null,
    };
    if (restore) {
      for (const s of this.data.seats) if (s.kind === 'guest') s.online = false;
      this.data.waiting = [];
    }
    this.publish();
    this.#schedule();
  }

  get seats() { return this.data.seats; }
  #seat(id) { return this.seats.findIndex((s) => s.id === id); }

  // ---------- Gäste ----------
  /** null = darf rein, sonst Grund */
  accept = (id) => {
    if (this.#seat(id) >= 0) return null;
    const { phase, waiting } = this.data;
    const free = this.seats.filter((s) => s.kind !== 'bot').length + waiting.length < MAX_PLAYERS;
    return (phase === 'lobby' ? this.seats.length < MAX_PLAYERS || free : free) ? null : 'full';
  };

  join(id, hello) {
    const at = this.#seat(id);
    if (at >= 0) {
      Object.assign(this.seats[at], { online: true, kind: 'guest' });
    } else {
      const guest = { id, kind: 'guest', name: this.#uniqueName(cleanName(hello?.name)), online: true, wins: 0, points: 0 };
      if (this.data.phase === 'lobby') this.#sitDown(guest);
      else {
        this.data.waiting = this.data.waiting.filter((w) => w.id !== id);
        this.data.waiting.push(guest);
      }
    }
    this.publish();
    this.#schedule();
  }
  /** Menschen verdrängen Bots, wenn der Tisch voll ist. */
  #sitDown(guest) {
    if (this.seats.length < MAX_PLAYERS) this.seats.push(guest);
    else {
      const bot = this.seats.findLastIndex((s) => s.kind === 'bot');
      if (bot >= 0) this.seats[bot] = guest;
    }
  }
  #uniqueName(name, self) {
    const taken = [...this.seats, ...this.data.waiting].filter((s) => s !== self).map((s) => s.name.toLowerCase());
    if (!taken.includes(name.toLowerCase())) return name;
    for (let i = 2; ; i++) {
      const next = `${name.slice(0, NAME_LENGTH - 2)} ${i}`;
      if (!taken.includes(next.toLowerCase())) return next;
    }
  }

  setOnline(id, online) {
    const seat = this.seats[this.#seat(id)] ?? this.data.waiting.find((w) => w.id === id);
    if (!seat || seat.online === online) return;
    seat.online = online;
    this.publish();
    this.#schedule();
  }

  /** Gast ist gegangen oder wurde entfernt. In einer laufenden Runde spielt ein Bot weiter. */
  leave(id) {
    this.data.waiting = this.data.waiting.filter((w) => w.id !== id);
    const at = this.#seat(id);
    if (at > 0) {
      if (this.data.phase === 'game') {
        Object.assign(this.seats[at], { id: this.#botId(), kind: 'bot', online: true });
      } else if (this.data.phase === 'over') {
        this.seats[at].kind = 'gone';
        this.seats[at].online = false;
      } else this.seats.splice(at, 1);
    }
    this.publish();
    this.#schedule();
  }

  // ---------- Lobby ----------
  #botId() { return `bot-${++this.data.bots}`; }
  addBot() {
    if (this.data.phase !== 'lobby' || this.seats.length >= MAX_PLAYERS) return;
    const names = BOT_NAMES.filter((n) => !this.seats.some((s) => s.base === n || s.name === n));
    const base = names[Math.floor(Math.random() * names.length)];
    const name = this.#uniqueName(this.botNames[base] ?? base);
    this.seats.push({ id: this.#botId(), kind: 'bot', base, name, online: true, wins: 0, points: 0 });
    this.publish();
  }
  /** Nur in der Lobby. Ein leerer Name holt den ursprünglichen zurück. */
  renameBot(id, name) {
    const seat = this.seats[this.#seat(id)];
    if (this.data.phase !== 'lobby' || seat?.kind !== 'bot') return;
    const wanted = String(name ?? '').trim() ? cleanName(name) : seat.base ?? seat.name;
    seat.name = this.#uniqueName(wanted, seat);
    // Wer aus einem gegangenen Mitspieler entstand, hat keinen ursprünglichen Namen.
    if (seat.base) {
      if (wanted === seat.base) delete this.botNames[seat.base];
      else this.botNames[seat.base] = wanted;
    }
    this.publish();
  }
  setOption(key, value) {
    if (this.data.phase !== 'lobby' || !(key in this.data.options)) return;
    this.data.options[key] = value;
    this.publish();
  }

  start() {
    const d = this.data;
    if (d.phase === 'game') return;
    d.seats = d.seats.filter((s) => s.kind !== 'gone' && (s.online || s.kind !== 'guest'));
    for (const w of d.waiting.splice(0)) if (w.online) this.#sitDown(w);
    if (d.seats.length < 2) return this.toLobby();
    d.phase = 'game';
    const { stack, until } = d.options;
    // Der Startplatz wandert von Runde zu Runde weiter.
    if (!d.round) d.first = Math.floor(Math.random() * d.seats.length);
    d.game = createGame({ count: d.seats.length, stack, until, starter: d.first + d.round });
    d.round++;
    this.#changed([{ t: 'deal' }]);
  }
  toLobby() {
    const d = this.data;
    d.phase = 'lobby';
    d.game = null;
    d.seats = d.seats.filter((s) => s.kind !== 'gone' && (s.online || s.kind !== 'guest'));
    for (const w of d.waiting.splice(0)) this.#sitDown(w);
    this.#clearTimers();
    this.publish();
  }

  // ---------- Spiel ----------
  action(id, action) {
    const seat = this.#seat(id);
    if (this.data.phase !== 'game' || seat < 0) return;
    const events = act(this.data.game, seat, action);
    if (events) this.#changed(events);
    else this.#tell(this.seats[seat], []); // Ablehnung: gültigen Stand erneut schicken
  }

  #changed(events) {
    const d = this.data, { game } = d;
    if (game.winner !== null && d.phase === 'game') {
      d.phase = 'over';
      const s = d.seats[game.winner];
      s.wins++;
      d.gain = roundPoints(game);
      s.points += d.gain;
    }
    this.busyUntil = Date.now() + events.reduce((ms, e) => ms + (e.t === 'draw' ? e.n * TIME.perCard : e.t === 'deal' ? 900 : 0), 0) * this.speed;
    this.publish(events);
    this.#schedule();
  }

  #after(key, ms, fn) {
    clearTimeout(this.timers.get(key));
    this.timers.set(key, setTimeout(fn, ms * this.speed));
  }
  #clear(...keys) {
    for (const key of keys) {
      clearTimeout(this.timers.get(key));
      this.timers.delete(key);
    }
  }
  #clearTimers() {
    this.#clear(...this.timers.keys());
    this.turnKey = this.unoSeen = null;
  }

  #schedule() {
    const { game, phase } = this.data;
    if (phase !== 'game') return this.#clearTimers();
    this.#scheduleTurn(game);
    this.#scheduleUno(game);
  }

  #scheduleTurn(game) {
    const seat = this.seats[game.turn];
    const auto = seat.kind === 'bot' || !seat.online;
    const key = `${this.data.round}:${game.step}:${auto}`;
    if (key === this.turnKey) return; // Zwischenrufe verlängern keine Frist
    this.turnKey = key;
    this.#clear('turn', 'hurry');
    const move = () => this.action(seat.id, chooseMove(view(game, game.turn)));
    const wait = Math.max(0, (this.busyUntil ?? 0) - Date.now()) / this.speed;
    if (seat.kind === 'bot') this.#after('turn', wait + between(TIME.bot), move);
    else if (!seat.online) this.#after('turn', TIME.away, move);
    else if (this.seats.filter((s) => s.kind !== 'bot').length > 1) {
      this.#after('hurry', wait + TIME.hurry, () => this.publish([{ t: 'hurry', seat: game.turn, ms: TIME.idle }]));
      this.#after('turn', wait + TIME.hurry + TIME.idle, move);
    }
  }

  #scheduleUno(game) {
    if (!game.uno) {
      this.unoSeen = null;
      return this.#clear('unoSay', 'unoOpen', 'unoCatch', 'unoEnd');
    }
    // Dasselbe Fenster erkennt man am Objekt, nicht am Zug: Der Nächste darf weiterspielen.
    if (this.unoSeen === game.uno) return;
    this.unoSeen = game.uno;
    const { uno } = game;
    const still = (fn) => () => { if (this.data.game === game && game.uno === uno) fn(); };
    const owner = this.seats[uno.seat];
    if (owner.kind === 'bot' || !owner.online) {
      if (Math.random() < 0.85) this.#after('unoSay', between([500, 1500]), still(() => this.action(owner.id, { a: 'uno' })));
    }
    if (this.data.options.uno === 'auto') {
      this.#after('unoEnd', TIME.unoAuto, still(() => this.#changed(punish(game, null))));
      return;
    }
    this.#after('unoOpen', TIME.unoOpen, still(() => { uno.open = true; this.publish(); }));
    const bots = this.seats.filter((s, i) => s.kind === 'bot' && i !== uno.seat);
    const watcher = bots[Math.floor(Math.random() * bots.length)];
    if (watcher && Math.random() < 0.65) {
      this.#after('unoCatch', between([3600, 6200]), still(() => this.action(watcher.id, { a: 'catch' })));
    }
    this.#after('unoEnd', TIME.unoEnd, still(() => { forgive(game); this.publish(); this.#schedule(); }));
  }

  // ---------- Verteilen ----------
  publish(events = []) {
    for (const seat of this.seats) this.#tell(seat, events);
    for (const w of this.data.waiting) this.send(w.id, { t: 'wait', ...this.#public() });
    this.save?.(JSON.stringify(this.data));
  }
  #public() {
    const { phase, options, round, gain } = this.data;
    return {
      phase, options, round, gain,
      seats: this.seats.map(({ kind, name, online, wins, points }) => ({ kind, name, online, wins, points })),
      waiting: this.data.waiting.map((w) => w.name),
    };
  }
  #tell(seat, events) {
    if (seat.kind === 'bot' || seat.kind === 'gone') return;
    const at = this.seats.indexOf(seat);
    const { phase, game } = this.data;
    this.send(seat.id, {
      t: phase === 'lobby' ? 'lobby' : 'game', you: at, ...this.#public(),
      ...(game && phase !== 'lobby' ? { view: view(game, at), events: eventsFor(events, at) } : {}),
    });
  }

  close() { this.#clearTimers(); this.closed = true; }
}
