// Spielleitung. Läuft nur beim Host und ist die einzige Stelle, die alle Karten kennt.
// Jeder Platz bekommt nach jeder Änderung genau seine eigene Sicht geschickt.
import { Game, MAX_PLAYERS, MIN_PLAYERS, RuleError } from './gameEngine.js';
import { BOT_NAMES, chooseBid, chooseCard, chooseTrump } from './ai.js';

const PACE = {
  deal: 1300, // Zeit für die Austeil-Animation, bevor ein Bot loslegt
  trump: 1500,
  bid: 850,
  play: 950,
  trick: 2000, // so lange bleibt ein voller Stich liegen
  offline: 20000, // dann springt für einen verlorenen Mitspieler ein Bot ein
  round: 25000,
};

export const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 14);

export class Host {
  /**
   * Nach dem Anlegen einmal update() aufrufen.
   * @param {string} name       Name des Hosts (Platz 0)
   * @param {Function} local    Empfänger der Nachrichten für den Host selbst
   * @param {Function} [send]   (id, nachricht) an einen Gast
   * @param {Function} [kick]   (id, sperren) Gast entfernen
   * @param {Function} [store]  (daten) nach jeder Änderung sichern
   * @param {object} [saved]    zuvor gesicherte Daten
   * @param {object} [botNames] eigene Bot-Namen, Schlüssel ist der ursprüngliche Name
   */
  constructor({ name, local, send = () => {}, kick = () => {}, store = () => {}, saved, pace = 1, botNames = {} }) {
    Object.assign(this, { local, send, kick, store, pace, botNames });
    this.seats = saved?.seats ?? [{ id: 'host', type: 'human', name: cleanName(name) || 'Spieler', online: true }];
    for (const s of this.seats) if (s.type === 'human' && s.id !== 'host') s.online = false;
    this.options = saved?.options ?? { rounds: 0, noEven: true, freeAfterWizard: false };
    this.game = saved?.game ? new Game({ state: saved.game }) : null;
    this.ready = new Set();
  }

  // ---------- Lobby ----------
  #freeName(name, self) {
    const taken = this.seats.filter((s) => s !== self).map((s) => s.name.toLowerCase());
    if (!taken.includes(name.toLowerCase())) return name;
    let i = 2;
    while (taken.includes(`${name} ${i}`.toLowerCase())) i++;
    return `${name} ${i}`;
  }

  addBot() {
    if (this.game || this.seats.length >= MAX_PLAYERS) return;
    const base = BOT_NAMES.find((n) => !this.seats.some((s) => s.base === n || s.name === n));
    const name = this.#freeName(this.botNames[base] ?? base);
    this.seats.push({ id: `bot-${Date.now()}-${this.seats.length}`, type: 'bot', base, name, online: true });
    this.update();
  }

  /** Nur in der Lobby. Ein leerer Name holt den ursprünglichen zurück. */
  renameBot(id, name) {
    const seat = this.seats.find((s) => s.id === id);
    if (this.game || seat?.type !== 'bot') return;
    const wanted = cleanName(name) || seat.base || seat.name;
    seat.name = this.#freeName(wanted, seat);
    if (seat.base) {
      if (wanted === seat.base) delete this.botNames[seat.base];
      else this.botNames[seat.base] = wanted;
    }
    this.update();
  }

  removeSeat(index) {
    const seat = this.seats[index];
    if (this.game || !index || !seat) return;
    this.seats.splice(index, 1);
    if (seat.type === 'human') this.kick(seat.id, true);
    this.update();
  }

  setOption(key, val) {
    if (this.game || !(key in this.options)) return;
    this.options[key] = key === 'rounds' ? Number(val) || 0 : Boolean(val);
    this.update();
  }

  start() {
    if (this.game || this.seats.length < MIN_PLAYERS) return;
    this.game = new Game({ players: this.seats.length, ...this.options });
    this.ready.clear();
    this.update();
  }

  /** Nach dem Spielende zurück in die Lobby, alle bleiben sitzen. */
  toLobby() {
    if (this.game?.phase !== 'over') return;
    this.game = null;
    for (const s of this.seats) if (!s.online) this.kick(s.id, false); // darf wiederkommen
    this.seats = this.seats.filter((s) => s.online);
    this.update();
  }

  // ---------- Gäste ----------
  /** Grund, warum jemand nicht mitspielen kann, sonst null. */
  accept(id) {
    if (this.seats.some((s) => s.id === id)) return null;
    if (this.game) return 'running';
    if (this.seats.length < MAX_PLAYERS || this.seats.some((s) => s.type === 'bot')) return null;
    return 'full';
  }

  join(id, hello) {
    let seat = this.seats.find((s) => s.id === id);
    if (!seat) {
      const reason = this.accept(id);
      if (reason) return void this.kick(id, false);
      // Menschen haben Vorrang: Ist alles voll, macht ein Bot Platz.
      if (this.seats.length >= MAX_PLAYERS) this.seats.splice(this.seats.findLastIndex((s) => s.type === 'bot'), 1);
      seat = { id, type: 'human', name: this.#freeName(cleanName(hello?.name) || 'Gast') };
      this.seats.push(seat);
    }
    seat.online = true;
    seat.auto = false;
    this.update();
  }

  connection(id, online) {
    const seat = this.seats.find((s) => s.id === id);
    if (!seat || seat.online === online) return;
    seat.online = online;
    if (online) seat.auto = false;
    this.update();
  }

  leave(id) {
    const index = this.seats.findIndex((s) => s.id === id);
    if (index < 1) return;
    if (this.game) {
      // Platz bleibt reserviert, bis dahin spielt ein Bot weiter.
      Object.assign(this.seats[index], { online: false, auto: true });
    } else this.seats.splice(index, 1);
    this.update();
  }

  message(id, data) {
    const index = this.seats.findIndex((s) => s.id === id);
    if (index >= 0 && data && typeof data === 'object') this.act(index, data);
  }

  // ---------- Züge ----------
  act(seat, { a, n, c }) {
    const { game } = this;
    if (!game) return;
    try {
      if (a === 'trump') game.chooseTrump(seat, c);
      else if (a === 'bid') game.bid(seat, n);
      else if (a === 'play') game.play(seat, c);
      else if (a === 'ready' && game.phase === 'round') this.ready.add(seat);
      else return;
    } catch (err) {
      if (!(err instanceof RuleError)) throw err;
      return void this.#tell(seat, { t: 'no', text: err.message });
    }
    this.update();
  }

  /** Ein Bot macht genau einen Zug für den Platz, der dran ist. */
  autoMove() {
    const { game } = this;
    if (!game || game.turn === null) return;
    const seat = game.turn;
    const view = game.view(seat);
    if (game.phase === 'trump') game.chooseTrump(seat, chooseTrump(view, game.played));
    else if (game.phase === 'bid') game.bid(seat, chooseBid(view, game.played));
    else if (game.phase === 'play') game.play(seat, chooseCard(view, game.played));
    else return;
    this.update();
  }

  // ---------- Takt ----------
  #next() {
    const { game } = this;
    if (!game || game.phase === 'over') return null;
    if (game.phase === 'trick') return [PACE.trick, () => { game.collect(); this.update(); }];
    if (game.phase === 'round') {
      const waiting = this.seats.some((s, i) => s.type === 'human' && s.online && !this.ready.has(i));
      return [waiting ? PACE.round : 250, () => { this.ready.clear(); game.nextRound(); this.update(); }];
    }
    const seat = this.seats[game.turn];
    if (seat.type === 'bot' || seat.auto) {
      const first = game.phase !== 'play' && game.bids.every((b) => b === null);
      return [(first ? PACE.deal : 0) + PACE[game.phase] * (0.8 + Math.random() * 0.5), () => this.autoMove()];
    }
    if (!seat.online) return [PACE.offline, () => { seat.auto = true; this.update(); }];
    return null;
  }

  #tell(index, msg) {
    const seat = this.seats[index];
    if (index === 0) this.local(msg);
    else if (seat.type === 'human' && seat.online) this.send(seat.id, msg);
  }

  update() {
    if (this.closed) return;
    const seats = this.seats.map((s) => ({ name: s.name, bot: s.type === 'bot', online: s.online, auto: Boolean(s.auto) }));
    const { game, options } = this;
    // Erst planen, dann erzählen: Eine Antwort des Hosts kann sofort die nächste Änderung auslösen.
    clearTimeout(this.timer);
    const next = this.#next();
    if (next) this.timer = setTimeout(next[1], next[0] * this.pace);
    this.store({ seats: this.seats, options, game });
    this.seats.forEach((s, i) => this.#tell(i, game
      ? { t: 'game', seats, ready: [...this.ready], view: game.view(i) }
      : { t: 'lobby', seats, me: i, options }));
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
  }
}
