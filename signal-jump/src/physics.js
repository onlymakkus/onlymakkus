// Spielregeln und Bewegung. Kein DOM, kein Three.js: läuft genauso im Test.
// Gerechnet wird immer in festen Schritten von 1/120 s, dadurch ist jede Fahrt auf jedem Rechner gleich.
export const STEP = 1 / 120;

/** Alle Werte für das Laufgefühl. Meter und Sekunden. Nach Änderungen VERSION in ghost.js erhöhen. */
export const TUNING = {
  run: 11, groundAccel: 95, groundStop: 80, airAccel: 50, airStop: 16,
  groundDrag: 26, airDrag: 9, // so schnell verfliegt Tempo über dem Lauftempo
  jump: 13, double: 12.2, gravityUp: 34, gravityDown: 46, gravityCut: 95, maxFall: 40,
  coyote: 0.12, buffer: 0.12,
  dash: 31, dashTime: 0.16, dashExit: 17.5, dashCooldown: 0.6,
  pad: 25,
  radius: 0.4, foot: 0.3, height: 1.7, ledge: 0.45,
  crumble: 0.6, crumbleBack: 3,
  ringRadius: 2.4, ringBack: 2,
  respawn: 0.3, fall: 7,
};
const T = TUNING, TAU = Math.PI * 2;

/** Bewegliche Plattform: Versatz gegenüber der Ruhelage zur Zeit t */
export const swing = (move, t) => Math.sin((t / move.period + (move.phase ?? 0)) * TAU) * move.amp;
export const laserAngle = (laser, t) => (laser.phase ?? 0) * TAU + laser.speed * t;

/** Quadratischer Abstand zwischen zwei Strecken (p1 bis q1, p2 bis q2) */
function segments(p1, q1, p2, q2) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2);
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - c * e) / den) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
  const x = r[0] + d1[0] * s - d2[0] * t, y = r[1] + d1[1] * s - d2[1] * t, z = r[2] + d1[2] * s - d2[2] * t;
  return x * x + y * y + z * z;
}

export class Sim {
  constructor(course) {
    this.course = course;
    this.blocks = course.blocks.map((b) => ({ ...b, reach: Math.hypot(b.hx, b.hz) + 1, sin: Math.sin(b.yaw), cos: Math.cos(b.yaw), dx: 0, dy: 0, dz: 0, touched: null, gone: false }));
    this.movers = this.blocks.filter((b) => b.move);
    this.events = [];
    this.reset();
  }

  /** Zurück an den Start, ohne irgendetwas neu zu bauen */
  reset() {
    Object.assign(this, { t: 0, steps: 0, done: false, time: 0, deaths: 0, gate: -1, splits: [], dead: 0, spin: 0 });
    this.rings = this.course.rings.map(() => -99);
    this.events.length = 0;
    this.#move(0);
    this.#spawn();
  }

  #spawn() {
    const s = this.gate < 0 ? this.course.start : this.course.gates[this.gate].spawn;
    Object.assign(this, {
      x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, yaw: s.yaw, block: null, grounded: false,
      air: 0, want: 99, wantDash: 99, jumps: 1, dashes: 1, dashing: 0, cooldown: 0, rising: false, held: false,
    });
    for (const b of this.blocks) { b.touched = null; b.gone = false; }
    this.rings.fill(-99);
    this.#land(false);
  }

  #move(t) {
    for (const b of this.movers) {
      const home = b.home ?? (b.home = { x: b.x, y: b.y, z: b.z }), s = swing(b.move, t);
      const x = home.x + b.move.dir[0] * s, y = home.y + b.move.dir[1] * s, z = home.z + b.move.dir[2] * s;
      b.dx = x - b.x; b.dy = y - b.y; b.dz = z - b.z;
      b.x = x; b.y = y; b.z = z;
    }
  }

  /**
   * Ein Schritt. input: mx, mz Laufrichtung in der Welt (Länge höchstens 1), jump gehalten,
   * hop und dash nur in dem Schritt wahr, in dem die Taste gedrückt wurde.
   */
  step(input) {
    if (this.done) return;
    const dt = STEP;
    this.steps++; this.t = this.steps * dt;
    this.#move(this.t);
    for (const b of this.blocks) {
      if (b.touched === null) continue;
      const age = this.t - b.touched;
      if (!b.gone && age > T.crumble) { b.gone = true; this.events.push({ type: 'break', block: b }); }
      if (age > T.crumbleBack) { b.gone = false; b.touched = null; }
    }
    if (this.dead > 0) {
      this.dead -= dt;
      if (this.dead <= 0) { this.dead = 0; this.#spawn(); this.events.push({ type: 'spawn' }); }
      return;
    }

    const ox = this.x, oy = this.y, oz = this.z;
    if (this.block) {
      if (this.block.gone) this.#leave();
      else { this.x += this.block.dx; this.y += this.block.dy; this.z += this.block.dz; }
    }
    this.air = this.grounded ? 0 : this.air + dt;
    this.cooldown -= dt; this.spin = Math.max(0, this.spin - dt);
    this.want = input.hop ? 0 : this.want + dt;
    this.wantDash = input.dash ? 0 : this.wantDash + dt;
    this.held = input.jump;

    this.#steer(input, dt);
    this.#jump();
    this.#dash(input);

    if (this.dashing > 0) {
      this.dashing -= dt;
      if (this.dashing <= 0) this.#slow();
    } else {
      const g = this.vy <= 0 ? T.gravityDown : this.rising && !this.held ? T.gravityCut : T.gravityUp;
      this.vy = Math.max(-T.maxFall, this.vy - g * dt);
      if (this.vy <= 0) this.rising = false;
    }

    this.x += this.vx * dt; this.z += this.vz * dt;
    this.#sides();
    const feet = this.y;
    this.y += this.vy * dt;
    this.#floors(feet);
    this.#triggers(ox, oy, oz);
    if (!this.done && !this.dead && (this.y < this.#abyss() || this.#burned())) this.#die(this.y < this.#abyss() ? 'fall' : 'laser');
  }

  #steer(input, dt) {
    const len = Math.hypot(input.mx, input.mz);
    if (len > 0.1) this.yaw = Math.atan2(-input.mx, -input.mz);
    if (this.dashing > 0) return;
    const speed = Math.hypot(this.vx, this.vz), ground = this.grounded;
    let gx = 0, gz = 0, rate = ground ? T.groundStop : T.airStop;
    if (len > 0.1) {
      const k = 1 / Math.max(1, len), mx = input.mx * k, mz = input.mz * k;
      // Wer schneller ist als das Lauftempo und geradeaus will, behält den Schwung noch eine Weile
      const along = speed > T.run ? (this.vx * mx + this.vz * mz) / speed : 0;
      const goal = along > 0.3 ? Math.max(T.run, speed - (ground ? T.groundDrag : T.airDrag) * dt) : T.run;
      gx = mx * goal; gz = mz * goal; rate = ground ? T.groundAccel : T.airAccel;
    }
    const dx = gx - this.vx, dz = gz - this.vz, d = Math.hypot(dx, dz), step = Math.min(d, rate * dt);
    if (d > 1e-6) { this.vx += (dx / d) * step; this.vz += (dz / d) * step; }
  }

  #jump() {
    if (this.want > T.buffer) return;
    const first = this.grounded || (this.air <= T.coyote && !this.jumped);
    if (!first && this.jumps < 1) return;
    if (this.dashing > 0) { this.dashing = 0; this.#slow(); }
    if (first) {
      if (this.block?.move) { // Schwung der Plattform mitnehmen, nach unten aber nie
        this.vx += this.block.dx / STEP; this.vz += this.block.dz / STEP;
        this.vy = T.jump + Math.max(0, this.block.dy / STEP);
      } else this.vy = T.jump;
      this.events.push({ type: 'jump' });
    } else {
      this.jumps--; this.vy = T.double; this.spin = 0.42;
      this.events.push({ type: 'double' });
    }
    this.want = 99; this.rising = true; this.jumped = true;
    this.#leave();
  }

  #dash(input) {
    if (this.wantDash > T.buffer || this.dashes < 1 || this.dashing > 0 || (this.grounded && this.cooldown > 0)) return;
    let dx = input.mx, dz = input.mz;
    const len = Math.hypot(dx, dz);
    if (len > 0.1) { dx /= len; dz /= len; } else { dx = -Math.sin(this.yaw); dz = -Math.cos(this.yaw); }
    this.vx = dx * T.dash; this.vz = dz * T.dash; this.vy = 0;
    this.dashing = T.dashTime; this.wantDash = 99; this.dashes = 0; this.cooldown = T.dashCooldown;
    this.rising = false; this.spin = 0;
    this.events.push({ type: 'dash' });
  }
  #slow() {
    const v = Math.hypot(this.vx, this.vz);
    if (v > T.dashExit) { this.vx *= T.dashExit / v; this.vz *= T.dashExit / v; }
  }

  #leave() { this.grounded = false; this.block = null; }

  /** Kreis gegen gedrehtes Rechteck: Abstand der Mitte, im System der Plattform */
  #over(b, r) {
    const px = this.x - b.x, pz = this.z - b.z;
    if (Math.abs(px) > b.reach || Math.abs(pz) > b.reach) return null;
    const lx = px * b.cos - pz * b.sin, lz = px * b.sin + pz * b.cos;
    const ex = lx - Math.max(-b.hx, Math.min(b.hx, lx)), ez = lz - Math.max(-b.hz, Math.min(b.hz, lz));
    const d2 = ex * ex + ez * ez;
    if (d2 >= r * r) return null;
    HIT.lx = lx; HIT.lz = lz; HIT.ex = ex; HIT.ez = ez; HIT.d2 = d2;
    return HIT;
  }

  /** Höhe der nächsten festen Fläche senkrecht unter dem Punkt, sonst null. Für den Landekreis. */
  below(x, y, z) {
    let best = null;
    const save = [this.x, this.z];
    this.x = x; this.z = z;
    for (const b of this.blocks) if (!b.gone && b.y <= y + 0.3 && (best === null || b.y > best) && this.#over(b, T.foot)) best = b.y;
    [this.x, this.z] = save;
    return best;
  }

  #sides() {
    for (const b of this.blocks) {
      // Knapp unter der Kante zählt als geschafft, der Fuß wird in #floors hochgesetzt
      if (b.gone || this.y > b.y - T.ledge || this.y + T.height < b.y - b.th) continue;
      const h = this.#over(b, T.radius);
      if (!h) continue;
      let nx, nz, push;
      if (h.d2 > 1e-9) { const d = Math.sqrt(h.d2); nx = h.ex / d; nz = h.ez / d; push = T.radius - d; }
      else {
        const gx = b.hx - Math.abs(h.lx), gz = b.hz - Math.abs(h.lz);
        if (gx < gz) { nx = Math.sign(h.lx) || 1; nz = 0; push = gx + T.radius; } else { nx = 0; nz = Math.sign(h.lz) || 1; push = gz + T.radius; }
      }
      const wx = nx * b.cos + nz * b.sin, wz = -nx * b.sin + nz * b.cos;
      this.x += wx * push; this.z += wz * push;
      const v = this.vx * wx + this.vz * wz;
      if (v < 0) { this.vx -= wx * v; this.vz -= wz * v; }
    }
  }

  #floors(feet) {
    let best = null;
    for (const b of this.blocks) {
      if (b.gone) continue;
      if (this.vy <= 0) {
        if (this.y <= b.y && feet >= b.y - T.ledge - Math.max(0, b.dy) && this.#over(b, T.foot) && (!best || b.y > best.y)) best = b;
      } else if (this.y + T.height > b.y - b.th && feet + T.height <= b.y - b.th + 0.25 && this.#over(b, T.foot)) {
        this.y = b.y - b.th - T.height; this.vy = 0;
      }
    }
    if (best) {
      const was = this.grounded, impact = -this.vy;
      this.y = best.y; this.vy = 0; this.block = best;
      this.#land(!was, impact);
    } else if (this.grounded) this.#leave();
  }

  #land(tell, impact = 0) {
    this.grounded = true; this.air = 0; this.jumps = 1; this.dashes = 1; this.jumped = false; this.rising = false;
    const b = this.block;
    if (!b) return;
    if (b.crumble && b.touched === null) { b.touched = this.t; this.events.push({ type: 'crack', block: b }); }
    if (tell) this.events.push({ type: 'land', impact, block: b });
    for (const g of this.course.gates) if (g.block === b.id) this.#pass(g);
  }

  #pass(gate) {
    if (gate.index <= this.gate) return;
    this.gate = gate.index;
    this.splits[gate.index] = this.t;
    this.events.push({ type: 'gate', index: gate.index, time: this.t });
  }

  #triggers(ox, oy, oz) {
    const { course } = this;
    for (const p of course.pads) {
      const b = this.blocks[p.block];
      if (this.vy > 1 || this.y > b.y + 0.35 || this.y < b.y - 0.6) continue;
      if (Math.hypot(this.x - b.x - p.ox, this.z - b.z - p.oz) > p.r + 0.15) continue;
      this.y = b.y; this.vy = p.power ?? T.pad;
      if (this.dashing > 0) { this.dashing = 0; this.#slow(); }
      this.#leave();
      this.jumps = 1; this.dashes = 1; this.jumped = true; this.rising = false; this.air = 1; this.spin = 0;
      this.events.push({ type: 'pad', pad: p });
    }
    course.rings.forEach((r, i) => {
      if (this.t - this.rings[i] < T.ringBack) return;
      if (Math.hypot(this.x - r.x, this.y + 0.9 - r.y, this.z - r.z) > T.ringRadius) return;
      this.rings[i] = this.t; this.dashes = 1; this.jumps = 1; this.cooldown = 0;
      this.events.push({ type: 'ring', index: i });
    });
    const cross = (g, wide, high) => {
      const nx = -Math.sin(g.yaw), nz = -Math.cos(g.yaw);
      const a = (ox - g.x) * nx + (oz - g.z) * nz, b = (this.x - g.x) * nx + (this.z - g.z) * nz;
      if (a > 0 === b > 0) return -1;
      const f = a / (a - b), x = ox + (this.x - ox) * f, y = oy + (this.y - oy) * f, z = oz + (this.z - oz) * f;
      return Math.abs((x - g.x) * nz - (z - g.z) * nx) < wide && y > g.y - 0.6 && y < g.y + high ? f : -1;
    };
    for (const g of course.gates) if (g.index > this.gate && cross(g, g.wide, 9) >= 0) this.#pass(g);
    const f = cross(course.finish, course.finish.wide, 5.4);
    if (f >= 0) {
      this.done = true; this.time = this.t - STEP * (1 - f);
      this.events.push({ type: 'finish', time: this.time });
    }
  }

  #abyss() { return this.gate < 0 ? this.course.start.abyss : this.course.gates[this.gate].spawn.abyss; }

  #burned() {
    for (const l of this.course.lasers) {
      const dx = this.x - l.x, dz = this.z - l.z;
      if (dx * dx + dz * dz > (l.length + 1) ** 2) continue;
      const lo = [this.x, this.y + 0.35, this.z], hi = [this.x, this.y + T.height - 0.35, this.z], a = laserAngle(l, this.t);
      for (let i = 0; i < l.arms; i++) {
        const [ux, uy, uz] = beam(l, a + (i / l.arms) * TAU);
        const end = [l.x + ux * l.length, l.y + uy * l.length, l.z + uz * l.length];
        if (segments(lo, hi, [l.x, l.y, l.z], end) < 0.3 ** 2) return true;
      }
    }
    return false;
  }

  #die(cause) {
    this.dead = T.respawn; this.deaths++;
    this.#leave(); this.dashing = 0;
    this.events.push({ type: 'die', cause });
  }

  // ---------- für die Suche in tools/ ----------
  save() {
    const s = {};
    for (const k of KEYS) s[k] = this[k];
    s.splits = [...this.splits]; s.rings = [...this.rings];
    s.crumbs = this.blocks.map((b) => (b.crumble ? [b.touched, b.gone] : null));
    return s;
  }
  load(s) {
    for (const k of KEYS) this[k] = s[k];
    this.splits = [...s.splits]; this.rings = [...s.rings];
    this.blocks.forEach((b, i) => { if (b.crumble) [b.touched, b.gone] = s.crumbs[i]; });
    this.#move(this.t);
  }
}
const HIT = {};
const KEYS = ['t', 'steps', 'done', 'time', 'deaths', 'gate', 'dead', 'spin', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'block', 'grounded', 'air', 'want', 'wantDash', 'jumps', 'dashes', 'dashing', 'cooldown', 'rising', 'held', 'jumped'];

/** Richtung eines Laserarms: flach kreisend oder wie ein Propeller quer zum Weg */
export function beam(l, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return l.fan ? [Math.cos(l.yaw) * c, s, -Math.sin(l.yaw) * c] : [c, 0, s];
}
