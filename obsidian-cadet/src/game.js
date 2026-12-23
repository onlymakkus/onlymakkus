// Regeln: Kugeln, Punkte, Aufträge, Multiball, Tilt. Kennt kein DOM, alles Sicht- und Hörbare läuft über emit().
import { Physics, STEP } from './physics.js';
import { DRAIN, LANE, LANES, ROLLOVERS, SPINNER } from './table.js';
import { RANKS, mission } from './missions.js';

export const BALLS = 3, MULTI = 3;
const SAVER = 9, MULTI_SAVER = 11, TILT_TIME = 2.6;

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
    this.power = 0; // Bumper-Stufe 0 bis 2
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
    this.bankTime = 0;
    this.spin = 0;
    this.spinSpeed = 0;
    this.time = 0;
    this.over = false;
    this.rest = 0;
    this.stats = { bumper: 0, loop: 0, multi: 0 };
    this.serve();
  }

  get rank() { return Math.min(this.done, RANKS.length - 1); }
  get factor() { return this.rank + 1; }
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
    for (const b of this.balls) if (!b.rail && b.x < LANE.left) { b.vx += side * (50 + 60 * this.random()); b.vy -= 190; }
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
    if (this.bankTime > 0) { fall('bankTime'); if (!this.bankTime) this.raise(); }
    if (this.pulling) this.charge = Math.min(1, this.charge + STEP / 1.1);
    if (this.spinSpeed) {
      const before = Math.floor(this.spin);
      this.spin += this.spinSpeed * STEP;
      this.spinSpeed = Math.max(0, this.spinSpeed - (3 + this.spinSpeed * 0.9) * STEP);
      if (Math.floor(this.spin) > before) { this.add(50); this.emit('spin'); }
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
    if (b.rail) { b.still = 0; return; }
    if (b.auto && this.resting(b) && b.age > 0.35) { b.age = 0; this.launch(b, 0.72 + 0.2 * this.random()); }

    if ((b.py - SPINNER.y) * (b.y - SPINNER.y) < 0 && b.x < SPINNER.x + SPINNER.half + 6) this.spinSpeed = Math.min(26, 4 + Math.abs(b.vy) / 70);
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
      if (this.saver > 0) this.queue++;
    }
    if (before === this.balls.length) return;
    const left = this.balls.length + this.queue;
    if (this.multi && left <= 1) { this.multi = false; this.lit.fill(false); this.emit('multiEnd'); }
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
    this.serve();
  }

  raise() {
    for (const t of this.physics.targets) if (t.side === 'drop') t.down = false;
    this.emit('raise');
  }

  // ---------- Punkte und Aufträge ----------
  add(points, at) {
    const p = points * this.factor * (this.multi ? 2 : 1);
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
    this.add(5000);
    const up = this.rank > before;
    if (up && this.rank === RANKS.length - 1) this.extra = true;
    this.emit('mission', { text, up, rank: RANKS[this.rank], extra: up && this.extra });
  }

  on_wall(b, v) { this.emit('wall', { x: b.x, y: b.y, v }); }
  on_flipper(b, v) { this.emit('tap', { x: b.x, y: b.y, v }); }
  on_ball(b, v) { this.emit('wall', { x: b.x, y: b.y, v }); }

  on_bumper(b, i) {
    this.stats.bumper++;
    this.combo++;
    this.comboTime = 1.1;
    this.add([100, 200, 400][this.power], b);
    this.emit('bumper', { i, x: b.x, y: b.y, combo: this.combo });
    this.count('bumper');
  }

  on_sling(b, i) { this.add(20); this.emit('sling', { i, x: b.x, y: b.y }); }

  on_target(b, t) {
    const n = (t.side === 'drop' ? 0 : 3) + t.i;
    this.add(t.side === 'drop' ? 500 : 300, b);
    if (t.side === 'drop') t.down = true;
    const fresh = !this.lit[n] && !this.multi;
    if (fresh) this.lit[n] = true;
    this.emit('target', { t, n, x: b.x, y: b.y, step: this.lit.filter(Boolean).length });
    if (t.side === 'drop' && this.physics.targets.every((o) => o.side !== 'drop' || o.down)) {
      this.add(2500, b);
      this.bankTime = 1.4;
      this.emit('bank');
      this.count('bank');
    }
    if (fresh && this.lit.every(Boolean)) this.startMulti();
  }

  startMulti() {
    this.multi = true;
    this.stats.multi++;
    this.queue += Math.max(0, MULTI - this.balls.length - this.queue);
    this.queueWait = 0.5;
    this.saver = MULTI_SAVER;
    this.emit('multiball');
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
    if (this.power < 2) this.power++;
    this.emit('power', this.power);
  }

  lane(i) { this.add(LANES[i].kind === 'in' ? 100 : 1000); this.emit('lane', { i, kind: LANES[i].kind }); }

  /** Kugelort zwischen zwei Rechenschritten, damit sie auch bei 144 Hz ruhig läuft */
  place(b) {
    const k = this.rest / STEP;
    return { x: b.px + (b.x - b.px) * k, y: b.py + (b.y - b.py) * k };
  }
}
