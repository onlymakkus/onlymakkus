// Regeln: Kugeln, Punkte, Aufträge, Multiball, Tilt. Kennt kein DOM, alles Sicht- und Hörbare läuft über emit().
import { Physics, STEP } from './physics.js';
import { CORE, DRAIN, LANE, LANES, ROLLOVERS, SPINNER } from './table.js';
import { RANKS, mission } from './missions.js';

export const BALLS = 3, MAX_MULTIPLIER = 5, OVERDRIVE = 12, HOLD = 0.7;
const SAVER = 8, MULTI_SAVER = 9, TILT_TIME = 2.6, CHAIN_TIME = 1.3, CHAIN_GOAL = 14;

export class Game {
  constructor(emit = () => {}, random = Math.random) {
    this.emit = emit;
    this.random = random;
    this.physics = new Physics((kind, ball, data) => this[`on_${kind}`]?.(ball, data), random);
    this.score = 0;
    this.ball = 1;
    this.done = 0; // erfüllte Aufträge
    this.progress = 0;
    this.lit = [false, false, false, false, false, false];
    this.roll = [false, false, false];
    this.multiplier = 1; // steigt mit O-M-X bis ×5, gilt für die laufende Kugel
    this.cores = 0; // Treffer im Core, beim dritten startet Multiball
    this.overdrive = 0; // Restzeit, alles zählt doppelt
    this.chain = 0; // Treffer in schneller Folge
    this.chainTime = 0;
    this.multi = false;
    this.saver = 0;
    this.queue = 0; // Kugeln, die noch automatisch starten
    this.queueWait = 0;
    this.charge = 0;
    this.pulling = false;
    this.swing = 0; // wie stark der Tisch zuletzt gestoßen wurde
    this.tilt = 0;
    this.combo = 0;
    this.comboTime = 0;
    this.bankTime = [0, 0];
    this.spun = 0;
    this.spin = 0;
    this.spinSpeed = 0;
    this.time = 0;
    this.over = false;
    this.rest = 0;
    this.stats = { bumper: 0, loop: 0, core: 0, multi: 0 };
    this.serve();
  }

  get rank() { return Math.min(this.done, RANKS.length - 1); }
  /** Alles, womit Punkte gerade malgenommen werden */
  get factor() { return this.multiplier * (this.multi ? 2 : 1) * (this.overdrive ? 2 : 1); }
  get mission() { return mission(this.done); }
  get balls() { return this.physics.balls; }
  get waiting() { return this.balls.find((b) => !b.auto && this.resting(b)); }
  resting(b) { return b.x > LANE.left && b.y > LANE.rest - 2 && Math.abs(b.vy) < 20; }

  serve(auto = false) {
    this.physics.add({ x: LANE.x, y: LANE.rest, auto, age: 0, still: 0, inside: null });
    if (!auto) this.emit('serve', this.ball);
  }

  // ---------- Eingaben ----------
  flip(side, on) {
    const f = this.physics.flippers[side < 0 ? 0 : 1], go = on && !this.tilt && !this.over;
    if (f.on === go) return;
    f.on = go;
    // Wie am echten Automaten: Jeder Schlag schiebt die leuchtenden Buchstaben eine Bahn weiter.
    if (go) this.roll = this.roll.map((_, i, r) => r[(i - side + 3) % 3]);
    this.emit(go ? 'flip' : 'unflip', side);
  }

  pull(on) {
    if (on && !this.pulling && this.waiting) { this.pulling = true; this.charge = 0; this.emit('pull'); }
    if (!on && this.pulling) {
      this.pulling = false;
      const b = this.waiting;
      if (b) this.launch(b, this.charge);
      this.charge = 0;
    }
  }

  launch(b, power) {
    b.vy = -(700 + 1050 * power);
    this.emit('launch', { power });
  }

  nudge() {
    if (this.over || this.tilt) return;
    this.swing += 1;
    const side = this.random() < 0.5 ? -1 : 1;
    for (const b of this.balls) if (!b.rail && !b.held && b.x < LANE.left) { b.vx += side * (50 + 60 * this.random()); b.vy -= 190; }
    this.emit('nudge', side);
    if (this.swing > 3) {
      this.tilt = TILT_TIME;
      this.swing = 0;
      for (const f of this.physics.flippers) f.on = false;
      this.emit('tilt');
    } else if (this.swing > 2) this.emit('warn');
  }

  // ---------- Ablauf ----------
  /** Verstrichene Zeit in festen Schritten rechnen. Der Rest wartet auf das nächste Bild. */
  update(dt) {
    this.rest += dt;
    while (this.rest >= STEP) { this.rest -= STEP; this.step(); }
  }

  step() {
    this.time += STEP;
    this.physics.step();
    if (this.over) return;
    const fall = (key) => { if (this[key] > 0) this[key] = Math.max(0, this[key] - STEP); };
    fall('tilt'); fall('queueWait');
    this.swing = Math.max(0, this.swing - 0.55 * STEP);
    if (this.saver > 0) { fall('saver'); if (!this.saver) this.emit('saver', false); }
    if (this.comboTime > 0) { fall('comboTime'); if (!this.comboTime) this.combo = 0; }
    if (this.chainTime > 0) { fall('chainTime'); if (!this.chainTime) this.chain = 0; }
    if (this.overdrive > 0) { fall('overdrive'); if (!this.overdrive) this.emit('overdrive', false); }
    this.bankTime.forEach((t, side) => { if (t > 0 && (this.bankTime[side] = Math.max(0, t - STEP)) === 0) this.raise(side); });
    if (this.pulling) this.charge = Math.min(1, this.charge + STEP / 1.1);
    if (this.spinSpeed) {
      const before = Math.floor(this.spin);
      this.spin += this.spinSpeed * STEP;
      this.spinSpeed = Math.max(0, this.spinSpeed - (3 + this.spinSpeed * 0.75) * STEP);
      if (Math.floor(this.spin) > before) { this.spun += this.add(50); this.emit('spin', this.spinSpeed); }
      if (!this.spinSpeed) { this.emit('points', { x: SPINNER.x + 10, y: SPINNER.y, p: this.spun }); this.spun = 0; }
    }
    for (const b of this.balls) this.sense(b);
    this.drain();
    if (this.queue && !this.queueWait && !this.balls.some((b) => b.x > LANE.left && b.y > 500)) {
      this.queue--;
      this.queueWait = 0.9;
      this.serve(true);
    }
  }

  /** Überfahrene Kontakte, Autostart und steckengebliebene Kugeln */
  sense(b) {
    b.age += STEP;
    if (b.free > 0) b.free -= STEP;
    if (b.held) { b.hold -= STEP; if (b.hold <= 0) this.eject(b); return; }
    if (b.rail) { b.still = 0; return; }
    if (b.auto && this.resting(b) && b.age > 0.35) { b.age = 0; this.launch(b, 0.72 + 0.2 * this.random()); }

    if ((b.py - SPINNER.y) * (b.y - SPINNER.y) < 0 && b.x < SPINNER.x + SPINNER.half + 6) this.spinSpeed = Math.min(34, 3 + Math.abs(b.vy) / 48);
    let inside = null;
    ROLLOVERS.forEach((p, i) => { if (Math.abs(b.x - p.x) < 20 && Math.abs(b.y - p.y) < 9) inside = `r${i}`; });
    LANES.forEach((p, i) => { if (Math.abs(b.x - p.x) < 16 && Math.abs(b.y - p.y) < 9) inside = `l${i}`; });
    if (inside && inside !== b.inside) inside[0] === 'r' ? this.rollover(+inside[1]) : this.lane(+inside[1]);
    b.inside = inside;

    const held = this.physics.flippers.some((f) => f.on) && b.y > 760;
    b.still = b.x < LANE.left && !held && Math.hypot(b.vx, b.vy) < 14 ? b.still + STEP : 0;
    if (b.still > 1.6) { b.still = 0; b.vx += (this.random() - 0.5) * 300; b.vy -= 160 + 160 * this.random(); this.emit('unstick'); }
  }

  drain() {
    const before = this.balls.length;
    for (let i = before - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.y < DRAIN) continue;
      this.balls.splice(i, 1);
      this.emit('drain', { x: b.x, saved: this.saver > 0 });
      if (this.saver > 0) {
        this.queue++;
        if (!this.multi) { this.saver = 0; this.emit('saver', false); } // rettet je Abschuss nur einmal
      }
    }
    if (before === this.balls.length) return;
    const left = this.balls.length + this.queue;
    if (this.multi && left <= 1) { this.multi = false; this.emit('multiEnd'); }
    if (left) return;
    this.tilt = 0;
    this.pulling = false;
    if (this.ball >= BALLS + (this.extra ? 1 : 0)) {
      this.over = true;
      for (const f of this.physics.flippers) f.on = false;
      this.emit('over');
      return;
    }
    this.ball++;
    this.multiplier = 1;
    this.roll.fill(false);
    this.serve();
  }

  raise(side) {
    this.physics.targets.forEach((t, i) => { if (t.side === side) t.down = this.lit[i] = false; });
    this.emit('raise', side);
  }

  // ---------- Punkte und Aufträge ----------
  add(points, at) {
    const p = points * this.factor;
    this.score += p;
    if (at) this.emit('points', { x: at.x, y: at.y, p });
    return p;
  }

  count(what) {
    if (this.mission.on !== what) return;
    this.progress++;
    if (this.progress < this.mission.goal) { this.emit('progress'); return; }
    const text = this.mission.text, before = this.rank;
    this.done++;
    this.progress = 0;
    const up = this.rank > before;
    this.add(5000 * (before + 1));
    if (up && this.rank === RANKS.length - 1) this.extra = true;
    this.emit('mission', { text, up, rank: RANKS[this.rank], extra: up && this.extra });
  }

  on_wall(b, v) { this.emit('wall', { x: b.x, y: b.y, v }); }
  on_flipper(b, v) { this.emit('tap', { x: b.x, y: b.y, v }); }
  on_ball(b, v) { this.emit('wall', { x: b.x, y: b.y, v }); }

  /** Treffer in schneller Folge laden den Overdrive auf. */
  link() {
    this.chain++;
    this.chainTime = CHAIN_TIME;
    if (this.chain >= CHAIN_GOAL && !this.overdrive) this.startOverdrive();
  }

  startOverdrive() {
    this.overdrive = OVERDRIVE;
    this.chain = 0;
    this.emit('overdrive', true);
  }

  on_bumper(b, i) {
    this.stats.bumper++;
    this.combo++;
    this.comboTime = 1.1;
    this.add(Math.min(300, 80 + 20 * this.combo), b);
    this.emit('bumper', { i, x: b.x, y: b.y, combo: this.combo });
    this.link();
    this.count('bumper');
  }

  on_satellite(b, i) { this.add(50, b); this.emit('satellite', { i, x: b.x, y: b.y }); this.link(); }
  on_rubber(b, i) { this.add(10); this.emit('rubber', { i, x: b.x, y: b.y }); }
  on_sling(b, i) { this.add(20, b); this.emit('sling', { i, x: b.x, y: b.y }); this.link(); }

  on_target(b, t) {
    const n = t.side * 3 + t.i, bank = this.physics.targets.filter((o) => o.side === t.side);
    t.down = this.lit[n] = true;
    this.add(500, b);
    this.emit('target', { t, n, x: b.x, y: b.y, step: bank.filter((o) => o.down).length });
    this.link();
    if (!bank.every((o) => o.down)) return;
    this.add(5000, b);
    this.bankTime[t.side] = 1.4;
    this.emit('bank', t.side);
    this.count('bank');
    this.startMulti(2);
  }

  /** Kugel rollt in den Core: festhalten, aufladen, nach HOLD Sekunden auswerfen */
  on_core(b) {
    b.hold = HOLD;
    this.stats.core++;
    this.emit('core', { x: b.x, y: b.y });
  }

  eject(b) {
    // Nach oben oder zur Seite, aber nie gerade nach unten auf die Finger
    const a = -Math.PI * (0.1 + 0.8 * this.random()), v = 780 + 320 * this.random();
    b.held = false;
    b.free = 0.9; // so lange zieht der Magnet sie nicht wieder an
    b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v;
    this.add(this.multi ? 5000 : 500, CORE);
    if (!this.multi) this.cores++;
    this.emit('eject', { a, jackpot: this.multi });
    this.count('core');
    if (this.cores >= 3) this.startMulti(3);
  }

  startMulti(size) {
    if (this.multi) return;
    this.multi = true;
    this.cores = 0;
    this.stats.multi++;
    this.queue += Math.max(0, size - this.balls.length - this.queue);
    this.queueWait = 0.5;
    this.saver = MULTI_SAVER;
    this.emit('multiball', size);
    this.count('multiball');
  }

  on_gate(b, name) {
    if (name === 'orbit') { this.loop(b, 'orbit'); return; }
    if (!b.auto) { this.saver = Math.max(this.saver, SAVER); this.emit('saver', true); }
    b.auto = false;
    this.pulling = false;
    this.emit('enter');
  }

  on_ramp(b, what) {
    if (what === 'done') this.loop(b, 'ramp');
    else this.emit('rail', what);
  }

  loop(b, kind) {
    this.stats.loop++;
    const p = this.add(this.multi ? 10000 : kind === 'orbit' ? 2500 : 3000, b);
    this.emit('loop', { kind, x: b.x, y: b.y, jackpot: this.multi, p });
    this.count('loop');
  }

  rollover(i) {
    this.add(250, ROLLOVERS[i]);
    const fresh = !this.roll[i];
    this.roll[i] = true;
    this.emit('roll', { i, fresh });
    if (!this.roll.every(Boolean)) return;
    this.roll.fill(false);
    this.add(2000);
    const full = this.multiplier === MAX_MULTIPLIER;
    if (full) this.add(5000, ROLLOVERS[i]); else this.multiplier++;
    this.emit('multiplier', { n: this.multiplier, full });
    this.count('lanes');
    if (this.multiplier >= 3) this.startOverdrive();
  }

  lane(i) { this.add(LANES[i].kind === 'in' ? 100 : 1000); this.emit('lane', { i, kind: LANES[i].kind }); }

  /** Kugelort zwischen zwei Rechenschritten, damit sie auch bei 144 Hz ruhig läuft */
  place(b) {
    const k = this.rest / STEP;
    return { x: b.px + (b.x - b.px) * k, y: b.py + (b.y - b.py) * k };
  }
}
