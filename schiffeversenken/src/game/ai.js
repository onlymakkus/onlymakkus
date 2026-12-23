// KI-Gegner nach dem Prinzip „Hunt & Target“.
import { CELL, FLEET, SIZE, idx, inside, randomFleet } from './board.js';
import { Match } from './match.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

/**
 * Nächster Schuss.
 * easy:   zufällig jagen, um Treffer herum nachsetzen
 * normal: im Schachbrett jagen, Trefferlinien verfolgen
 * hard:   Wahrscheinlichkeitskarte aus allen noch möglichen Schiffspositionen
 */
export function chooseShot(grid, sunkIds, level = 'normal', rnd = Math.random) {
  const at = (x, y) => (inside(x, y) ? grid[idx(x, y)] : CELL.MISS);
  const free = [];
  const hits = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      if (at(x, y) === CELL.UNKNOWN) free.push({ x, y });
      if (at(x, y) === CELL.HIT) hits.push({ x, y });
    }
  const left = FLEET.filter((t) => !sunkIds.includes(t.id));

  if (level === 'hard') return byDensity(at, free, hits, left, rnd);

  // Target: es gibt angeschlagene, noch nicht versenkte Schiffe.
  if (hits.length) {
    if (level !== 'easy') {
      const line = [];
      for (const h of hits)
        for (const [dx, dy] of DIRS)
          if (at(h.x - dx, h.y - dy) === CELL.HIT && at(h.x + dx, h.y + dy) === CELL.UNKNOWN)
            line.push({ x: h.x + dx, y: h.y + dy });
      if (line.length) return pick(line, rnd);
    }
    const near = hits.flatMap((h) =>
      DIRS.map(([dx, dy]) => ({ x: h.x + dx, y: h.y + dy })).filter((c) => at(c.x, c.y) === CELL.UNKNOWN));
    if (near.length) return pick(near, rnd);
  }

  // Hunt
  if (level !== 'easy') {
    const checker = free.filter((c) => (c.x + c.y) % 2 === 0);
    if (checker.length) return pick(checker, rnd);
  }
  return pick(free, rnd);
}

function byDensity(at, free, hits, left, rnd) {
  const score = new Float64Array(SIZE * SIZE);
  for (const { size } of left)
    for (const [dx, dy] of [[1, 0], [0, 1]])
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          let covered = 0;
          let ok = true;
          for (let i = 0; i < size && ok; i++) {
            const v = at(x + dx * i, y + dy * i);
            if (v === CELL.HIT) covered++;
            else if (v !== CELL.UNKNOWN) ok = false;
          }
          if (!ok || (hits.length && !covered)) continue;
          for (let i = 0; i < size; i++) score[idx(x + dx * i, y + dy * i)] += 12 ** covered;
        }
  let best = -1;
  let top = [];
  for (const c of free) {
    const s = score[idx(c.x, c.y)];
    if (s > best) { best = s; top = [c]; } else if (s === best) top.push(c);
  }
  return pick(top, rnd);
}

/** Verbindet eine KI-Partie mit der Partie des Spielers. */
export class AiOpponent {
  constructor({ level = 'normal', toPlayer, delay = 350 }) {
    this.level = level;
    this.toPlayer = toPlayer;
    this.delay = delay;
    this.match = new Match({
      host: false,
      send: (m) => this.#later(() => this.toPlayer(m), 0),
      emit: (type, data) => this.#on(type, data),
    });
  }

  #later(fn, ms = this.delay) {
    setTimeout(() => this.closed || fn(), ms);
  }

  receive(msg) {
    // Kopie, damit sich beide Seiten keine Objekte teilen (wie über das Netz).
    const copy = structuredClone(msg);
    this.#later(() => this.match.handle(copy), 0);
  }

  #on(type, data) {
    if (type === 'round') this.#later(() => this.match.ready(randomFleet()));
    if (type === 'over') this.#later(() => this.match.rematch());
    if ((type === 'start' || type === 'shotIn' || type === 'shotOut') && data.turn === 'me')
      this.#later(() => {
        if (this.match.turn !== 'me') return;
        const s = chooseShot(this.match.enemy, this.match.enemySunk, this.level);
        this.match.fire(s.x, s.y);
      });
  }

  close() { this.closed = true; }
}

