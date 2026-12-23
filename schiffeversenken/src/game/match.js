// Eine Partie aus Sicht eines Spielers. Der Gegner ist nur ein Nachrichtenkanal:
// Mensch per WebRTC und KI benutzen exakt dasselbe Protokoll.
import { CELL, FLEET, SIZE, cellsOf, idx, inside, validFleet } from './board.js';

async function digest(text) {
  // crypto.subtle gibt es nur auf https und localhost.
  if (!globalThis.crypto?.subtle) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const seal = (fleet, salt) =>
  digest(salt + JSON.stringify(fleet.map((s) => [s.id, s.x, s.y, s.dir])));

export class Match {
  /**
   * @param {boolean} host   Nur der Host eröffnet Runden.
   * @param {(msg:object)=>void} send
   * @param {(type:string, data?:object)=>void} emit
   */
  constructor({ host, send, emit }) {
    Object.assign(this, { host, send, emit });
    this.round = 0;
    this.phase = 'idle'; // idle | placing | ready | battle | over
  }

  /** Host: neue Runde eröffnen. */
  openRound({ hostStarts, again }) {
    const msg = { t: 'round', n: this.round + 1, hostStarts, again };
    this.send(msg);
    this.#reset(msg);
  }

  #reset({ n, hostStarts, again }) {
    this.round = n;
    this.again = !!again;
    this.iStart = this.host === !!hostStarts;
    this.phase = 'placing';
    this.turn = null;
    this.pending = null;
    this.fleet = null;
    this.salt = null;
    this.oppReady = false;
    this.oppCommit = null;
    this.won = null;
    this.wantRematch = this.oppRematch = false;
    this.own = new Uint8Array(SIZE * SIZE); // Schüsse des Gegners auf mich
    this.enemy = new Uint8Array(SIZE * SIZE); // meine Schüsse
    this.ownSunk = [];
    this.enemySunk = [];
    this.emit('round', { again: this.again, iStart: this.iStart });
  }

  async ready(fleet) {
    if (this.phase !== 'placing' || !validFleet(fleet)) return false;
    const round = this.round;
    this.phase = 'ready';
    this.fleet = fleet.map(({ id, x, y, dir }) => ({ id, x, y, dir }));
    this.salt = Array.from({ length: 4 }, () => Math.random().toString(36).slice(2)).join('');
    const commit = await seal(this.fleet, this.salt);
    if (this.round !== round || this.phase !== 'ready') return false;
    this.committed = round;
    this.send({ t: 'ready', commit });
    this.#maybeStart();
    return true;
  }

  #maybeStart() {
    if (this.phase !== 'ready' || this.committed !== this.round || !this.oppReady) return;
    this.phase = 'battle';
    this.turn = this.iStart ? 'me' : 'opp';
    this.emit('start', { turn: this.turn });
  }

  canFire(x, y) {
    return (
      this.phase === 'battle' && this.turn === 'me' && !this.pending &&
      inside(x, y) && this.enemy[idx(x, y)] === CELL.UNKNOWN
    );
  }

  fire(x, y) {
    if (!this.canFire(x, y)) return false;
    this.pending = { x, y };
    this.send({ t: 'shot', x, y });
    return true;
  }

  rematch() {
    if (this.phase !== 'over' || this.wantRematch) return;
    this.wantRematch = true;
    this.send({ t: 'rematch' });
    this.#maybeRematch();
  }

  #maybeRematch() {
    // Wer verloren hat, fängt an.
    if (this.host && this.wantRematch && this.oppRematch)
      this.openRound({ hostStarts: !this.won, again: this.again });
  }

  handle(msg) {
    switch (msg?.t) {
      case 'round':
        if (!this.host) this.#reset(msg);
        return;
      case 'ready':
        if (this.phase !== 'placing' && this.phase !== 'ready') return;
        this.oppReady = true;
        this.oppCommit = msg.commit;
        this.emit('oppReady');
        this.#maybeStart();
        return;
      case 'shot':
        return this.#incoming(msg);
      case 'result':
        return this.#outcome(msg);
      case 'reveal':
        return this.#reveal(msg);
      case 'rematch':
        if (this.phase !== 'over') return;
        this.oppRematch = true;
        this.emit('oppRematch');
        this.#maybeRematch();
    }
  }

  #incoming({ x, y }) {
    if (this.phase !== 'battle' || this.turn !== 'opp' || !inside(x, y)) return;
    if (this.own[idx(x, y)] !== CELL.UNKNOWN) return;
    const ship = this.fleet.find((s) => cellsOf(s).some((c) => c.x === x && c.y === y));
    const hit = !!ship;
    this.own[idx(x, y)] = hit ? CELL.HIT : CELL.MISS;
    let sunk = null;
    if (hit && cellsOf(ship).every((c) => this.own[idx(c.x, c.y)] === CELL.HIT)) {
      sunk = ship;
      for (const c of cellsOf(ship)) this.own[idx(c.x, c.y)] = CELL.SUNK;
      this.ownSunk.push(ship.id);
    }
    this.send({ t: 'result', x, y, hit, sunk });
    const over = this.ownSunk.length === FLEET.length;
    this.turn = hit && this.again ? 'opp' : 'me';
    if (over) this.#finish(false);
    this.emit('shotIn', { x, y, hit, sunk, turn: this.turn, over });
    if (over) this.emit('over', { won: false });
  }

  #outcome({ x, y, hit, sunk }) {
    if (!this.pending || this.pending.x !== x || this.pending.y !== y) return;
    this.pending = null;
    hit = !!hit;
    this.enemy[idx(x, y)] = hit ? CELL.HIT : CELL.MISS;
    const known = hit && sunk && FLEET.some((t) => t.id === sunk.id) && !this.enemySunk.includes(sunk.id);
    if (known && cellsOf(sunk).every((c) => inside(c.x, c.y) && this.enemy[idx(c.x, c.y)] === CELL.HIT)) {
      for (const c of cellsOf(sunk)) this.enemy[idx(c.x, c.y)] = CELL.SUNK;
      this.enemySunk.push(sunk.id);
    } else sunk = null;
    const over = this.enemySunk.length === FLEET.length;
    this.turn = hit && this.again ? 'me' : 'opp';
    if (over) this.#finish(true);
    this.emit('shotOut', { x, y, hit, sunk, turn: this.turn, over });
    if (over) this.emit('over', { won: true });
  }

  #finish(won) {
    this.phase = 'over';
    this.turn = null;
    this.won = won;
    this.send({ t: 'reveal', fleet: this.fleet, salt: this.salt });
  }

  /** Am Ende legt jeder seine Flotte offen; sie muss zum Hash vom Rundenstart passen. */
  async #reveal({ fleet, salt }) {
    if (this.phase !== 'over') return;
    const { round, oppCommit } = this;
    let honest = validFleet(fleet);
    if (honest) {
      const taken = new Set(fleet.flatMap(cellsOf).map((c) => idx(c.x, c.y)));
      this.enemy.forEach((v, i) => {
        if (v !== CELL.UNKNOWN && v >= CELL.HIT !== taken.has(i)) honest = false;
      });
      const mine = await seal(fleet, salt);
      if (mine && oppCommit && mine !== oppCommit) honest = false;
    } else fleet = [];
    if (this.round === round) this.emit('revealed', { fleet, honest });
  }
}
