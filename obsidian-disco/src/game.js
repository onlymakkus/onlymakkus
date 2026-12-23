// Spielstand des Hosts: Runden, Zeit, Discokugel, Bingo-Tafeln, Buzzer.
// Ohne DOM und Netz. Titel und Jahr verlassen diese Datei erst beim Auflösen.
export const HOST = 'host';
export const MAX_PLAYERS = 12;
export const SPIN_MS = 4300;
export const TOKENS = { start: 2, max: 5 };

export const CATEGORIES = {
  decade: { name: 'Jahrzehnt', short: 'Jahrzehnt', color: '#ffb43d', ask: 'Aus welchem Jahrzehnt ist der Song?' },
  artist: { name: 'Interpret', short: 'Interpret', color: '#35d6f0', ask: 'Wer singt oder spielt das?' },
  title: { name: 'Songtitel', short: 'Titel', color: '#ff5a36', ask: 'Wie heißt der Song?' },
  pivot: { name: 'Vor oder nach {p}', short: 'Vor/Nach {p}', wheel: 'Vor/Nach', color: '#86dd5b', ask: 'Erschien der Song vor {p} oder später?' },
  year: { name: 'Genaues Jahr', short: 'Jahr', color: '#e6e1da', ask: 'In welchem Jahr erschien der Song?' },
  solo: { name: 'Solo oder Gruppe', short: 'Solo/Gruppe', color: '#35d6f0', ask: 'Singt da eine Person allein oder eine Gruppe?' },
  pm4: { name: '4 Jahre rauf oder runter', short: '± 4 Jahre', color: '#ff5a36', ask: 'Nenn ein Jahr. Bis zu 4 Jahre daneben zählt noch.' },
  pm3: { name: '3 Jahre rauf oder runter', short: '± 3 Jahre', color: '#86dd5b', ask: 'Nenn ein Jahr. Bis zu 3 Jahre daneben zählt noch.' },
  pm2: { name: '2 Jahre rauf oder runter', short: '± 2 Jahre', color: '#e6e1da', ask: 'Nenn ein Jahr. Bis zu 2 Jahre daneben zählt noch.' },
};
/** Mix ist die eigene Mischung, A und B sind die zwei Seiten der gedruckten Tafeln. */
export const WHEELS = {
  mix: ['decade', 'artist', 'title', 'pivot', 'year'],
  a: ['solo', 'pivot', 'pm4', 'decade', 'pm2'],
  b: ['title', 'year', 'artist', 'decade', 'pm3'],
};
/** In der Mischung ist das genaue Jahr ein Joker: Kreuz auf ein beliebiges Feld. */
export const isJoker = (options, category) => options.wheel === 'mix' && category === 'year';

export function category(key, pivot) {
  const fill = (s) => s.replaceAll('{p}', pivot);
  const c = CATEGORIES[key];
  return { key, color: c.color, name: fill(c.name), short: fill(c.short), wheel: c.wheel ?? c.short, ask: fill(c.ask) };
}

export const DEFAULTS = { mode: 'bingo', seconds: 30, wheel: 'mix', pivot: 2000, size: 5, stopOnReveal: true, stopOnBuzz: true };
const ALLOWED = {
  mode: ['bingo', 'classic'], seconds: [30, 45, 60, 0], wheel: Object.keys(WHEELS), pivot: [2000, 2010], size: [4, 5],
  stopOnReveal: [true, false], stopOnBuzz: [true, false],
};
const cleanOptions = (o) => Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, ALLOWED[k].includes(o?.[k]) ? o[k] : v]));
export const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 14);

export const decadeOf = (year) => `${Math.floor(year / 10) * 10}er`;
/** Die richtige Antwort zur Kategorie, null = steht nur auf der Karte */
export function answerFor(key, song, pivot) {
  const { year } = song;
  if (key === 'title') return song.title ?? null;
  if (key === 'artist' || key === 'solo') return song.artist ?? null;
  if (!year) return null;
  if (key === 'decade') return decadeOf(year);
  if (key === 'pivot') return year < pivot ? `Vor ${pivot}` : `${pivot} oder später`;
  if (key === 'year') return String(year);
  const range = Number(key.slice(2));
  return `${year - range} bis ${year + range}`;
}

/** Alle Reihen einer Tafel: waagerecht, senkrecht, diagonal */
export function linesOf(size) {
  const n = [...Array(size).keys()];
  return [
    ...n.map((r) => n.map((c) => r * size + c)),
    ...n.map((c) => n.map((r) => r * size + c)),
    n.map((i) => i * size + i), n.map((i) => i * size + size - 1 - i),
  ];
}
export function fullLines(board, size) {
  return linesOf(size).filter((line) => line.every((i) => board[i]?.mark));
}

export class Table {
  /**
   * send(id, view)  Stand an einen Mitspieler, id HOST ist dieses Gerät
   * save(data)      nach jeder Änderung
   */
  constructor({ send, save = () => {}, options, restore, now = Date.now, random = Math.random }) {
    Object.assign(this, { send, saveFn: save, now, random });
    this.options = cleanOptions(options);
    this.phase = 'idle'; // idle → ready → round → solution
    this.round = 0;
    this.category = null;
    this.spin = null; // { seg, at }
    this.timer = { total: 0, left: 0, since: 0, done: false };
    this.song = null;
    this.buzz = { holder: null, out: [], judged: false };
    this.solved = null; // zuletzt aufgelöste Kategorie, solange darf angekreuzt werden
    this.bingo = { n: 0, winners: [] };
    this.players = [];
    this.hostBoard = null;
    if (restore) Object.assign(this, restore, { options: cleanOptions(restore.options), players: restore.players.map((p) => ({ ...p, online: false })) });
    this.#arm();
  }
  close() { clearTimeout(this.alarm); }

  // ---------- Mitspieler ----------
  player(id) { return this.players.find((p) => p.id === id); }
  accept(id, hello) {
    if (this.player(id) || this.players.some((p) => p.device && p.device === hello?.device)) return null;
    return this.players.length >= MAX_PLAYERS ? 'full' : null;
  }
  /** Gibt die alte Kennung zurück, wenn dasselbe Handy neu dazukommt. */
  join(id, hello) {
    const device = typeof hello?.device === 'string' ? hello.device.slice(0, 64) : '';
    let p = this.player(id), old = null;
    if (!p && device && (p = this.players.find((x) => x.device === device))) {
      old = p.id;
      p.id = id;
      if (this.buzz.holder === old) this.buzz.holder = id;
      this.buzz.out = this.buzz.out.map((x) => (x === old ? id : x));
    }
    if (!p) {
      const base = cleanName(hello?.name) || `Gast ${this.players.length + 1}`;
      let name = base;
      for (let n = 2; this.players.some((x) => x.name === name); n++) name = `${base.slice(0, 12)} ${n}`;
      this.players.push(p = { id, device, name, tokens: TOKENS.start, board: this.#deal() });
    }
    p.online = true;
    this.publish();
    return old;
  }
  setOnline(id, online) {
    const p = this.player(id);
    if (!p) return;
    p.online = online;
    this.publish();
  }
  leave(id) {
    this.players = this.players.filter((p) => p.id !== id);
    if (this.buzz.holder === id) this.buzz.holder = null;
    this.publish();
  }
  addToken(n, by) {
    const p = this.players[n];
    if (!p) return;
    p.tokens = Math.max(0, Math.min(TOKENS.max, p.tokens + by));
    this.publish();
  }

  // ---------- Regeln ----------
  setOption(key, value) {
    const before = this.options;
    this.options = cleanOptions({ ...before, [key]: value });
    if (this.options[key] === before[key]) return;
    if (key === 'mode') this.#clearRound();
    // Andere Felder, also neue Tafeln. Das laufende Rad passt auch nicht mehr.
    if (key === 'wheel' || key === 'size') { this.#newBoards(); if (key === 'wheel') this.#clearRound(); }
    this.publish();
  }
  #clearRound() {
    this.phase = 'idle';
    this.category = this.spin = this.song = this.solved = null;
    this.buzz = { holder: null, out: [], judged: false };
    this.timer = { total: 0, left: 0, since: 0, done: false };
    this.#arm();
  }
  #deal() {
    const keys = WHEELS[this.options.wheel].filter((k) => !isJoker(this.options, k));
    const cells = Array.from({ length: this.options.size ** 2 }, (_, i) => keys[i % keys.length]);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    return cells.map((k) => ({ k, mark: 0 }));
  }
  #newBoards() {
    for (const p of this.players) p.board = this.#deal();
    if (this.hostBoard) this.hostBoard = this.#deal();
    this.bingo = { n: this.bingo.n, winners: [] };
    this.solved = null;
  }
  setHostBoard(on) {
    this.hostBoard = on ? this.hostBoard ?? this.#deal() : null;
    this.publish();
  }
  /** Neue Tafeln, alle Tokens zurück */
  newGame() {
    this.#clearRound();
    this.round = 0;
    this.#newBoards();
    for (const p of this.players) p.tokens = TOKENS.start;
    this.publish();
  }

  // ---------- Runde ----------
  /** Karte gescannt. song: { title?, artist?, year?, … } */
  scan(song) {
    const { solved } = this;
    this.#clearRound();
    this.solved = solved;
    this.song = song;
    this.phase = 'ready';
    this.round++;
    this.publish();
  }
  /** Bingo: Kugel dreht sich, die Zeit läuft sofort mit. Klassik: nur die Zeit. */
  start() {
    if (this.phase !== 'ready') return;
    if (this.options.mode === 'bingo') {
      const wheel = WHEELS[this.options.wheel];
      const seg = Math.floor(this.random() * wheel.length * 2); // jede Kategorie steht zweimal auf dem Rad
      this.category = wheel[seg % wheel.length];
      this.spin = { seg, at: this.now() };
    }
    this.solved = null;
    this.phase = 'round';
    const ms = this.options.seconds * 1000;
    this.timer = { total: ms, left: ms, since: this.now(), done: false };
    this.#arm();
    this.publish();
  }
  timeLeft() {
    const t = this.timer;
    return t.since ? Math.max(0, t.left - (this.now() - t.since)) : t.left;
  }
  get running() { return this.phase === 'round' && !!this.timer.since; }
  pause() {
    if (!this.running) return;
    this.timer.left = this.timer.total ? this.timeLeft() : 0;
    this.timer.since = 0;
    this.#arm();
    this.publish();
  }
  resume() {
    if (this.phase !== 'round' || this.timer.since || this.timer.done) return;
    this.timer.since = this.now();
    this.#arm();
    this.publish();
  }
  addTime(ms = 15000) {
    const t = this.timer;
    if (this.phase !== 'round' || !t.total) return;
    t.left = this.timeLeft() + ms;
    t.total = Math.max(t.total, t.left);
    if (t.since || t.done) t.since = this.now();
    t.done = false;
    this.#arm();
    this.publish();
  }
  #arm() {
    clearTimeout(this.alarm);
    if (!this.running || !this.timer.total) return;
    this.alarm = setTimeout(() => {
      if (this.timeLeft() > 0) return this.#arm();
      Object.assign(this.timer, { left: 0, since: 0, done: true });
      this.publish();
    }, this.timeLeft() + 5);
  }
  reveal() {
    if (this.phase !== 'round' && this.phase !== 'ready') return;
    this.timer = { total: this.timer.total, left: this.timeLeft(), since: 0, done: this.timer.done };
    this.phase = 'solution';
    this.solved = this.category ? { k: this.category, round: this.round } : null;
    this.#arm();
    this.publish();
  }

  // ---------- Buzzer ----------
  /** Der Host entscheidet allein, wer zuerst da war. */
  buzzIn(id, round) {
    const { buzz } = this;
    if (this.options.mode !== 'classic' || this.phase !== 'round' || round !== this.round) return false;
    if (buzz.holder || buzz.out.includes(id) || !this.player(id)) return false;
    buzz.holder = id;
    if (this.options.stopOnBuzz && this.timer.since) { this.pause(); buzz.paused = true; } else this.publish();
    return true;
  }
  /** Vor dem Auflösen: nichts gewusst, die anderen dürfen wieder */
  release() {
    const { buzz } = this;
    if (!buzz.holder || this.phase !== 'round') return;
    buzz.out.push(buzz.holder);
    buzz.holder = null;
    if (buzz.paused) { buzz.paused = false; this.resume(); }
    this.publish();
  }
  /** Nach dem Auflösen: Titel und Interpret gewusst? */
  judge(right) {
    const p = this.player(this.buzz.holder);
    if (!p || this.phase !== 'solution' || this.buzz.judged) return;
    if (right) p.tokens = Math.min(TOKENS.max, p.tokens + 1);
    this.buzz.judged = right ? 'right' : 'wrong';
    this.publish();
  }

  // ---------- Bingo ----------
  boardOf(id) { return id === HOST ? this.hostBoard : this.player(id)?.board; }
  canMark(cell) {
    return !!this.solved && (!cell.mark || cell.mark === this.solved.round) && (cell.k === this.solved.k || isJoker(this.options, this.solved.k));
  }
  /** Ein Kreuz pro Runde. Nochmal tippen nimmt es weg, woanders tippen verschiebt es. */
  mark(id, i) {
    const board = this.boardOf(id), cell = board?.[i];
    if (!cell || this.options.mode !== 'bingo' || !this.canMark(cell)) return;
    // Wer mit diesem Kreuz schon Bingo gerufen hat, behält es.
    if (this.bingo.winners.some((w) => w.id === id && w.round === this.solved.round)) return;
    const had = cell.mark;
    for (const c of board) if (c.mark === this.solved.round) c.mark = 0;
    if (!had) cell.mark = this.solved.round;
    this.publish();
  }
  callBingo(id) {
    const board = this.boardOf(id);
    if (!board || this.options.mode !== 'bingo' || !fullLines(board, this.options.size).length) return;
    if (this.bingo.winners.some((w) => w.id === id)) return;
    this.bingo.winners.push({ id, name: id === HOST ? 'Host' : this.player(id).name, round: this.round });
    this.bingo.n++;
    this.publish();
  }

  action(id, msg) {
    if (msg?.a === 'mark' && Number.isInteger(msg.i)) this.mark(id, msg.i);
    else if (msg?.a === 'buzz') this.buzzIn(id, msg.round);
    else if (msg?.a === 'bingo') this.callBingo(id);
  }

  // ---------- Stand verschicken ----------
  view(id) {
    const { options, phase, buzz, bingo } = this;
    const board = options.mode === 'bingo' ? this.boardOf(id) : null;
    const { title, artist, year, source } = this.song ?? {};
    return {
      host: id === HOST, options, phase, round: this.round, category: this.category,
      spin: this.spin && { seg: this.spin.seg, age: this.now() - this.spin.at },
      timer: { total: this.timer.total, left: this.timeLeft(), running: this.running, done: this.timer.done },
      players: this.players.map((p) => ({ name: p.name, online: p.online, tokens: p.tokens, me: p.id === id })),
      buzz: {
        holder: this.players.findIndex((p) => p.id === buzz.holder), judged: buzz.judged,
        open: options.mode === 'classic' && phase === 'round' && !buzz.holder && !buzz.out.includes(id), out: buzz.out.includes(id),
      },
      board: board && {
        size: options.size,
        cells: board.map((c) => ({ k: c.k, mark: !!c.mark, fresh: !!this.solved && c.mark === this.solved.round, can: this.canMark(c) })),
        lines: fullLines(board, options.size), called: bingo.winners.some((w) => w.id === id),
      },
      joker: !!this.solved && isJoker(options, this.solved.k),
      bingo: { n: bingo.n, names: bingo.winners.map((w) => w.name), me: bingo.winners.some((w) => w.id === id) },
      solution: phase === 'solution' ? { title, artist, year, source } : null,
    };
  }
  publish() {
    this.send(HOST, this.view(HOST));
    for (const p of this.players) if (p.online) this.send(p.id, this.view(p.id));
    this.save();
  }
  save() {
    const { options, phase, round, category: cat, spin, timer, song, buzz, solved, bingo, players, hostBoard } = this;
    this.saveFn({ options, phase, round, category: cat, spin, timer, song, buzz, solved, bingo, players, hostBoard });
  }
}
