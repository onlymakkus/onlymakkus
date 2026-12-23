// Spielregeln ohne DOM und ohne Zeitquelle: update(ms) treibt das Spiel an,
// Ergebnisse kommen über emit(ereignis, daten) heraus.
import {
  TYPES, SHAPES, kicks, GARBAGE, UP, DOWN, LEFT, RIGHT, COLS, ROWS, TOP, PREVIEW, TUNING,
  POINTS, POINTS_PERFECT, ATTACK, ATTACK_COMBO, ATTACK_PERFECT,
} from './constants.js';

/** Kleiner Zufallsgenerator (mulberry32): gleicher Seed, gleiche Folge. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** 7-Bag: alle sieben Steine einmal, dann wird neu gemischt. */
export function* bag(seed) {
  const rnd = random(seed);
  for (;;) {
    const b = [...TYPES];
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    yield* b;
  }
}

const TICK = 4;
export const gravity = (level) => 1000 * (0.8 - (Math.min(level, 20) - 1) * 0.007) ** (Math.min(level, 20) - 1);

export class Game {
  constructor({ seed, duel = false, emit = () => {} }) {
    this.duel = duel;
    this.emit = emit;
    this.cells = new Uint8Array(COLS * ROWS);
    this.bag = bag(seed);
    this.holes = random(seed ^ 0x5bd1e995);
    this.queue = Array.from({ length: PREVIEW }, () => this.bag.next().value);
    this.held = null;
    this.holdUsed = false;
    this.incoming = [];
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.attack = 0; // erzeugter Angriff samt Abwehr
    this.sent = 0;
    this.pieces = 0;
    this.combo = -1;
    this.b2b = false;
    this.time = 0;
    this.over = false;
    this.rest = 0;
    this.dir = 0;
    this.keys = { left: false, right: false };
    this.soft = false;
    this.das = 0;
    this.piece = null;
  }

  start() { this.#spawn(this.#next()); }

  // ---------- Abfragen ----------
  fits(type, r, x, y) {
    for (const [cx, cy] of SHAPES[type][r]) {
      const px = x + cx, py = y + cy;
      if (px < 0 || px >= COLS || py < 0 || py >= ROWS || this.cells[py * COLS + px]) return false;
    }
    return true;
  }
  get grounded() {
    const p = this.piece;
    return !this.fits(p.type, p.r, p.x, p.y + 1);
  }
  get ghostY() {
    const p = this.piece;
    let y = p.y;
    while (this.fits(p.type, p.r, p.x, y + 1)) y++;
    return y;
  }
  /** Angriff pro Minute und Steine pro Sekunde */
  get stats() {
    const s = Math.max(1, this.time / 1000);
    return { score: this.score, lines: this.lines, level: this.level, sent: this.sent, apm: (this.attack / s) * 60, pps: this.pieces / s, time: this.time };
  }
  get pending() { return this.incoming.reduce((n, g) => n + g.n, 0); }
  /** Höhe des Stapels in Reihen */
  get height() {
    const i = this.cells.findIndex((v) => v);
    return i < 0 ? 0 : ROWS - Math.floor(i / COLS);
  }

  // ---------- Eingabe ----------
  press(action) {
    if (action === 'left' || action === 'right') {
      if (this.keys[action]) return;
      this.keys[action] = true;
      this.dir = action === 'left' ? -1 : 1;
      this.das = 0;
      this.#move(this.dir);
    } else if (action === 'soft') this.soft = true;
    else if (!this.piece || this.over) return;
    else if (action === 'cw') this.#rotate(1);
    else if (action === 'ccw') this.#rotate(3);
    else if (action === 'hold') this.#hold();
    else if (action === 'hard') this.#hardDrop();
  }

  release(action) {
    if (action === 'soft') this.soft = false;
    if (action !== 'left' && action !== 'right') return;
    this.keys[action] = false;
    const dir = this.keys.left ? -1 : this.keys.right ? 1 : 0;
    if (dir !== this.dir) {
      this.dir = dir;
      this.das = 0;
      if (dir) this.#move(dir);
    }
  }

  releaseAll() {
    this.keys.left = this.keys.right = this.soft = false;
    this.dir = 0;
  }

  /** Angriff des Gegners kommt an. */
  receive(n) {
    if (this.over) return;
    this.incoming.push({ n, hole: Math.floor(this.holes() * COLS) });
  }

  // ---------- Zeit ----------
  update(ms) {
    this.rest += ms;
    while (this.rest >= TICK && !this.over) {
      this.rest -= TICK;
      this.#tick();
    }
  }

  #tick() {
    this.time += TICK;
    if (this.duel) this.level = Math.min(20, 1 + Math.floor(this.time / TUNING.duelLevelMs));

    if (this.dir) {
      this.das += TICK;
      while (this.das >= TUNING.das + TUNING.arr) {
        this.das -= TUNING.arr;
        if (!this.#move(this.dir)) this.das = TUNING.das + (this.das % TUNING.arr);
      }
    }

    const p = this.piece;
    if (this.grounded) {
      p.fall = 0;
      p.lock += TICK;
      if (p.lock >= TUNING.lockDelay || p.resets >= TUNING.lockResets) this.#lock();
      return;
    }
    const slow = gravity(this.level);
    const step = this.soft ? Math.min(slow / 20, TUNING.softDrop) : slow;
    p.fall += TICK;
    while (p.fall >= step && !this.grounded) {
      p.fall -= step;
      this.#down();
      if (this.soft) this.score++;
    }
  }

  // ---------- Bewegung ----------
  #down() {
    const p = this.piece;
    p.y++;
    p.spun = false;
    if (p.y > p.low) {
      p.low = p.y;
      p.resets = 0;
      p.lock = 0;
    }
    if (this.grounded) this.emit('land');
  }

  #touch() {
    const p = this.piece;
    if (p.lock > 0 || this.grounded) {
      p.lock = 0;
      p.resets++;
    }
  }

  #move(d) {
    const p = this.piece;
    if (!p || this.over || !this.fits(p.type, p.r, p.x + d, p.y)) return false;
    p.x += d;
    p.spun = false;
    this.#touch();
    this.emit('move', { x: p.x });
    return true;
  }

  #rotate(turn) {
    const p = this.piece;
    const to = (p.r + turn) % 4;
    const list = kicks(p.type, p.r, to);
    for (let i = 0; i < list.length; i++) {
      const x = p.x + list[i][0], y = p.y - list[i][1];
      if (!this.fits(p.type, to, x, y)) continue;
      Object.assign(p, { r: to, x, y, spun: true, kick: i });
      // Ein Kick nach unten zählt als neue Tiefe, sonst gäbe es dafür Resets geschenkt.
      p.low = Math.max(p.low, y);
      this.#touch();
      this.emit('rotate', { tspin: this.#tspin() !== 'none' });
      return;
    }
  }

  #hold() {
    if (this.holdUsed) return;
    const out = this.held;
    this.held = this.piece.type;
    this.holdUsed = true;
    this.emit('hold');
    this.#spawn(out ?? this.#next());
  }

  #hardDrop() {
    const p = this.piece, from = p.y;
    p.y = this.ghostY;
    if (p.y > from) p.spun = false;
    this.score += (p.y - from) * 2;
    this.#lock({ from });
  }

  // ---------- Stein setzen ----------
  #next() {
    this.queue.push(this.bag.next().value);
    return this.queue.shift();
  }

  #spawn(type) {
    const y = TOP - 2;
    this.piece = { type, r: 0, x: 3, y, low: y, lock: 0, resets: 0, fall: 0, spun: false, kick: 0 };
    if (!this.fits(type, 0, 3, y)) return this.#end();
    if (!this.grounded) { this.piece.y++; this.piece.low++; }
    this.emit('spawn');
  }

  // 3-Ecken-Regel: volle T-Drehung, wenn beide Ecken vor der Spitze belegt sind.
  #tspin() {
    const p = this.piece;
    if (p.type !== 'T' || !p.spun) return 'none';
    const at = (dx, dy) => {
      const x = p.x + dx, y = p.y + dy;
      return x < 0 || x >= COLS || y >= ROWS || y < 0 || this.cells[y * COLS + x] > 0 ? 1 : 0;
    };
    const corners = [at(0, 0), at(2, 0), at(2, 2), at(0, 2)]; // im Uhrzeigersinn
    const front = corners[p.r] + corners[(p.r + 1) % 4];
    if (corners[0] + corners[1] + corners[2] + corners[3] < 3) return 'none';
    return front === 2 || p.kick === 4 ? 'full' : 'mini';
  }

  #lock({ from = null } = {}) {
    const p = this.piece;
    const spin = this.#tspin();
    const placed = SHAPES[p.type][p.r].map(([cx, cy, v]) => [p.x + cx, p.y + cy, v]);
    for (const [x, y, v] of placed) this.cells[y * COLS + x] = v;
    this.pieces++;
    this.holdUsed = false;
    const lockOut = placed.every(([, y]) => y < TOP);

    const before = this.cells.slice();
    const rows = [];
    for (let y = 0; y < ROWS; y++) {
      if (this.cells.subarray(y * COLS, (y + 1) * COLS).every((v) => v)) rows.push(y);
    }
    for (const y of rows) this.#removeRow(y);

    const n = rows.length;
    const perfect = n > 0 && this.height === 0;
    const hard = n === 4 || (spin !== 'none' && n > 0);
    const b2b = hard && this.b2b;
    if (n) {
      this.b2b = hard;
      this.combo++;
    } else this.combo = -1;

    let points = (POINTS[spin][n] ?? 0) * (b2b ? 1.5 : 1);
    if (this.combo > 0) points += 50 * this.combo;
    if (perfect) points += POINTS_PERFECT[n];
    this.score += points * this.level;
    this.lines += n;

    let attack = n ? (ATTACK[spin][n] ?? 0) + (b2b ? 1 : 0) + ATTACK_COMBO[Math.min(this.combo, ATTACK_COMBO.length - 1)] + (perfect ? ATTACK_PERFECT : 0) : 0;
    const total = attack;
    this.attack += total;
    // Erst den eigenen Eingang abwehren, der Rest geht zum Gegner.
    while (attack && this.incoming.length) {
      const g = this.incoming[0], cut = Math.min(g.n, attack);
      g.n -= cut;
      attack -= cut;
      if (!g.n) this.incoming.shift();
    }
    this.sent += attack;

    const levelUp = !this.duel && Math.floor(this.lines / 10) + 1 > this.level;
    if (levelUp) this.level++;

    this.piece = null;
    this.emit('lock', {
      placed, from, dropped: from === null ? 0 : p.y - from, rows, before, spin, b2b, perfect,
      combo: Math.max(0, this.combo), attack, blocked: total - attack, levelUp,
    });
    if (lockOut && !n) return this.#end();
    if (!n && !this.#garbage()) return this.#end();
    this.#spawn(this.#next());
  }

  #removeRow(y) {
    const { cells } = this;
    for (let x = 0; x < COLS; x++) {
      if (y > 0) cells[(y - 1) * COLS + x] &= ~(DOWN << 4);
      if (y < ROWS - 1) cells[(y + 1) * COLS + x] &= ~(UP << 4);
    }
    cells.copyWithin(COLS, 0, y * COLS);
    cells.fill(0, 0, COLS);
  }

  #garbage() {
    let room = TUNING.garbageCap, total = 0, alive = true;
    while (room && this.incoming.length) {
      const g = this.incoming[0], n = Math.min(g.n, room);
      if (this.cells.subarray(0, n * COLS).some((v) => v)) alive = false;
      this.cells.copyWithin(0, n * COLS);
      for (let y = ROWS - n; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const mask = (x > 0 && x - 1 !== g.hole ? LEFT : 0) | (x < COLS - 1 && x + 1 !== g.hole ? RIGHT : 0);
          this.cells[y * COLS + x] = x === g.hole ? 0 : GARBAGE | (mask << 4);
        }
      }
      g.n -= n;
      room -= n;
      total += n;
      if (!g.n) this.incoming.shift();
    }
    if (total) this.emit('garbage', { n: total });
    return alive;
  }

  #end() {
    this.over = true;
    this.emit('over');
  }
}
