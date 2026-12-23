// Eigene Flipper-Physik ohne DOM: Kreis gegen Strecke, Bogen, Kreis und bewegten Finger.
// Gerechnet wird in festen Schritten von 1/600 s, bei 60 Bildern also 10 Schritte je Bild.
// Mit VMAX legt die Kugel je Schritt höchstens 4 Einheiten zurück. Das ist weniger als ihr
// Radius, deshalb kann ihr Mittelpunkt nie auf die andere Seite einer Wand springen.
import { ARCS, BALL, BUMPERS, CORE, FLIPPER, GATES, LANE, MID, POSTS, RAIL, RAMP, RUBBERS, SATELLITES, SLINGS, TARGETS, WALLS } from './table.js';

export const STEP = 1 / 600;
export const VMAX = 2400;
const GRAVITY = 900, FRICTION = 0.03, QUIET = 34;
const BUMP = 690, SATELLITE = 430, SLING = 600;

const segment = (ax, ay, bx, by, r, e, extra) => ({ ax, ay, bx, by, dx: bx - ax, dy: by - ay, len2: (bx - ax) ** 2 + (by - ay) ** 2, r, e, ...extra });
const chain = ({ pts, r }, e) => pts.slice(1).map((p, i) => segment(...pts[i], ...p, r, e));

export class Flipper {
  constructor(side) {
    this.side = side; // -1 links, 1 rechts
    this.x = side < 0 ? FLIPPER.x : 2 * MID - FLIPPER.x;
    this.y = FLIPPER.y;
    this.angle = FLIPPER.rest;
    this.omega = 0;
    this.on = false;
  }

  /** Zieht mit fast voller Kraft an und fällt etwas langsamer zurück. */
  step() {
    const goal = this.on ? FLIPPER.up : FLIPPER.rest, dir = Math.sign(goal - this.angle);
    if (!dir) { this.omega = 0; return; }
    const top = this.on ? 21.5 : 13;
    this.omega += dir * (this.on ? 2600 : 900) * STEP;
    this.omega = Math.max(-top, Math.min(top, this.omega));
    this.angle += this.omega * STEP;
    if ((goal - this.angle) * dir <= 0) { this.angle = goal; this.omega = 0; }
  }

  get tip() {
    return { x: this.x - this.side * Math.cos(this.angle) * FLIPPER.length, y: this.y + Math.sin(this.angle) * FLIPPER.length };
  }
}

export class Physics {
  /** `hit(kind, ball, data)` meldet alles, was Punkte oder Geräusche auslöst. */
  constructor(hit, random = Math.random) {
    this.hit = hit;
    this.random = random;
    this.tired = 0; // Slingshots werden schwächer, wenn sie kurz hintereinander auslösen
    this.balls = [];
    this.flippers = [new Flipper(-1), new Flipper(1)];
    this.targets = TARGETS.map((t) => ({ ...t, down: false, seg: segment(t.x, t.y - t.half, t.x, t.y + t.half, t.r, 0.45) }));
    this.segments = [
      ...WALLS.flatMap((w) => chain(w, 0.5)),
      ...chain(RAMP.wall, 0.3),
      ...POSTS.map((p) => segment(p.x, p.y0, p.x, p.y1, p.r, 0.4)),
      ...SLINGS.flatMap((s, i) => [
        segment(...s.a, ...s.b, s.r, 0.4), segment(...s.b, ...s.c, s.r, 0.4), segment(...s.a, ...s.c, s.r, 0.5, { sling: i }),
      ]),
    ];
    this.n = { x: 0, y: 0 };
  }

  add(ball) {
    const b = { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0, rail: null, ...ball };
    b.px = b.x; b.py = b.y;
    this.balls.push(b);
    return b;
  }

  step() {
    this.tired = Math.max(0, this.tired - 0.7 * STEP);
    for (const f of this.flippers) f.step();
    for (const b of this.balls) {
      b.px = b.x; b.py = b.y;
      if (b.held) continue; // liegt im Core, das Spiel lässt sie wieder los
      if (b.rail) this.ride(b); else this.move(b);
    }
    for (let i = 0; i < this.balls.length; i++) for (let j = i + 1; j < this.balls.length; j++) this.pair(this.balls[i], this.balls[j]);
  }

  move(b) {
    b.vy += GRAVITY * STEP;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > VMAX) { b.vx *= VMAX / speed; b.vy *= VMAX / speed; }
    b.x += b.vx * STEP;
    b.y += b.vy * STEP;

    if (b.x > LANE.left && b.y > LANE.rest) { // Kugel liegt auf dem Plunger
      b.y = LANE.rest;
      if (b.vy > 0) b.vy = b.vy > 90 ? -b.vy * 0.25 : 0;
    }
    for (const s of this.segments) {
      if (!this.touchSegment(b, s)) continue;
      const vn = this.bounce(b, s.e);
      if (s.sling !== undefined && vn > 60) {
        this.kick(b, SLING * (1 - 0.14 * Math.min(4, this.tired)), 'sling', s.sling);
        this.tired += 1;
      }
      else if (vn > 120) this.hit('wall', b, vn);
    }
    for (const a of ARCS) if (this.touchArc(b, a)) { const vn = this.bounce(b, 0.35); if (vn > 160) this.hit('wall', b, vn); }
    for (const t of this.targets) {
      if (t.down || !this.touchSegment(b, t.seg)) continue;
      if (this.bounce(b, t.seg.e) > 40) this.hit('target', b, t);
    }
    BUMPERS.forEach((c, i) => {
      if (!this.touchPoint(b, c.x, c.y, c.r)) return;
      this.bounce(b, 0.5);
      this.kick(b, BUMP, 'bumper', i);
    });
    SATELLITES.forEach((c, i) => {
      if (!this.touchPoint(b, c.x, c.y, c.r)) return;
      this.bounce(b, 0.6);
      this.kick(b, SATELLITE, 'satellite', i);
    });
    RUBBERS.forEach((c, i) => {
      if (this.touchPoint(b, c.x, c.y, c.r) && this.bounce(b, 0.85) > 60) this.hit('rubber', b, i);
    });
    this.core(b);
    for (const g of GATES) this.gate(b, g);
    for (const f of this.flippers) this.flipper(b, f);
    this.ramp(b);
  }

  // ---------- Berührung: schiebt die Kugel heraus und legt die Normale in this.n ab ----------
  touchPoint(b, x, y, r) {
    const dx = b.x - x, dy = b.y - y, reach = BALL + r, d2 = dx * dx + dy * dy;
    if (d2 >= reach * reach || d2 === 0) return false;
    const d = Math.sqrt(d2);
    this.n.x = dx / d; this.n.y = dy / d;
    b.x = x + this.n.x * reach; b.y = y + this.n.y * reach;
    return true;
  }

  touchSegment(b, s) {
    const t = Math.max(0, Math.min(1, ((b.x - s.ax) * s.dx + (b.y - s.ay) * s.dy) / s.len2));
    return this.touchPoint(b, s.ax + s.dx * t, s.ay + s.dy * t, s.r);
  }

  touchArc(b, a) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), reach = BALL + a.r;
    if (Math.abs(d - a.R) >= reach || d === 0) return false;
    const w = Math.atan2(dy, dx);
    if (w < a.a0 || w > a.a1) {
      // Freies Bogenende wie einen kleinen Pfosten behandeln
      const e = Math.abs(w - a.a0) < Math.abs(w - a.a1) ? a.a0 : a.a1;
      return this.touchPoint(b, a.x + Math.cos(e) * a.R, a.y + Math.sin(e) * a.R, a.r);
    }
    const side = d < a.R ? -1 : 1, want = a.R + side * reach;
    this.n.x = side * dx / d; this.n.y = side * dy / d;
    b.x = a.x + dx / d * want; b.y = a.y + dy / d * want;
    return true;
  }

  /** Abprall an this.n, auf Wunsch an einer Fläche, die sich mit (wx, wy) bewegt. Gibt das Aufpralltempo zurück. */
  bounce(b, e, wx = 0, wy = 0) {
    const { x: nx, y: ny } = this.n, rx = b.vx - wx, ry = b.vy - wy, vn = rx * nx + ry * ny;
    if (vn >= 0) return 0;
    const j = -vn * (1 + (vn < -QUIET ? e : 0)), tx = -ny, ty = nx, vt = rx * tx + ry * ty;
    const drag = Math.sign(vt) * Math.min(Math.abs(vt), FRICTION * j);
    b.vx += nx * j - tx * drag;
    b.vy += ny * j - ty * drag;
    return -vn;
  }

  /**
   * Aktive Teile: Die Kugel verlässt sie mindestens mit diesem Tempo.
   * Kraft und Richtung streuen leicht, sonst kann sie endlos dieselbe Bahn pendeln.
   */
  kick(b, power, kind, index) {
    const turn = (this.random() - 0.5) * 0.24, c = Math.cos(turn), s = Math.sin(turn);
    const nx = this.n.x * c - this.n.y * s, ny = this.n.x * s + this.n.y * c, vn = b.vx * nx + b.vy * ny;
    power *= 0.9 + 0.2 * this.random();
    if (vn < power) { b.vx += nx * (power - vn); b.vy += ny * (power - vn); }
    this.hit(kind, b, index);
  }

  /** Magnet: zieht leicht an. Trifft die Kugel die Mitte, bleibt sie hängen, bis das Spiel sie auswirft. */
  core(b) {
    const dx = CORE.x - b.x, dy = CORE.y - b.y, d = Math.hypot(dx, dy);
    if (d > CORE.pull || b.free > 0 || this.balls.some((o) => o.held)) return;
    if (d < CORE.hold) {
      b.held = true;
      b.x = CORE.x; b.y = CORE.y; b.vx = b.vy = 0;
      this.hit('core', b);
      return;
    }
    b.vx += dx / d * 2600 * STEP;
    b.vy += dy / d * 2600 * STEP;
  }

  gate(b, g) {
    const ex = g.bx - g.ax, ey = g.by - g.ay, t = ((b.x - g.ax) * ex + (b.y - g.ay) * ey) / (ex * ex + ey * ey);
    if (t < 0 || t > 1) return;
    const now = (b.x - g.ax) * g.nx + (b.y - g.ay) * g.ny, before = (b.px - g.ax) * g.nx + (b.py - g.ay) * g.ny;
    if (before <= 0 && now > 0) { this.hit('gate', b, g.name); return; }
    if (now <= 0 || now >= BALL + g.r || b.vx * g.nx + b.vy * g.ny >= 0) return;
    this.n.x = g.nx; this.n.y = g.ny;
    b.x += g.nx * (BALL + g.r - now); b.y += g.ny * (BALL + g.r - now);
    const vn = this.bounce(b, 0.3);
    if (vn > 80) this.hit('wall', b, vn);
  }

  flipper(b, f) {
    if (Math.abs(b.x - f.x) > 110 || Math.abs(b.y - f.y) > 110) return;
    const cx = -f.side * Math.cos(f.angle), cy = Math.sin(f.angle), L = FLIPPER.length;
    const t = Math.max(0, Math.min(L, (b.x - f.x) * cx + (b.y - f.y) * cy));
    if (!this.touchPoint(b, f.x + cx * t, f.y + cy * t, FLIPPER.base + (FLIPPER.tip - FLIPPER.base) * t / L)) return;
    // Tempo der Fingeroberfläche an der Berührstelle
    const w = -f.side * f.omega;
    const rx = b.x - this.n.x * BALL - f.x, ry = b.y - this.n.y * BALL - f.y;
    const vn = this.bounce(b, 0.3, -w * ry, w * rx);
    if (vn > 160) this.hit('flipper', b, vn);
  }

  ramp(b) {
    const { dir, mouth, entry, half } = RAMP, dx = b.x - mouth[0], dy = b.y - mouth[1];
    const along = dx * dir[0] + dy * dir[1], side = dy * dir[0] - dx * dir[1], v = b.vx * dir[0] + b.vy * dir[1];
    if (along < entry || along > 42 || Math.abs(side) > half - 4 || v < 40) return;
    b.rail = { s: 0, v };
    this.hit('ramp', b, 'enter');
  }

  /** Auf der Schiene zählt nur Strecke und Tempo. Zu wenig Schwung: Kugel rollt wieder heraus. */
  ride(b) {
    const r = b.rail, p = RAIL.at(r.s);
    r.v += (GRAVITY * 0.7 * p.ty - r.v * 0.12) * STEP;
    r.v = Math.min(r.v, 1300);
    r.s += r.v * STEP;
    const q = RAIL.at(r.s);
    b.x = q.x; b.y = q.y; b.vx = q.tx * r.v; b.vy = q.ty * r.v;
    if (r.s <= 0) {
      b.rail = null;
      b.vx = -RAMP.dir[0] * Math.abs(r.v); b.vy = -RAMP.dir[1] * Math.abs(r.v);
    } else if (r.s >= RAIL.length) {
      b.rail = null;
      b.vx = 0; b.vy = Math.min(r.v, 320);
      this.hit('ramp', b, 'exit');
    } else if (!r.done && r.s > RAIL.length * 0.45) { r.done = true; this.hit('ramp', b, 'done'); }
  }

  pair(a, b) {
    if (a.held || b.held || !a.rail !== !b.rail) return; // Schiene und Spielfeld liegen übereinander
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= 2 * BALL || d === 0) return;
    const nx = dx / d, ny = dy / d;
    if (a.rail) { // hintereinander auf der Schiene: Tempo tauschen
      const [front, back] = a.rail.s > b.rail.s ? [a, b] : [b, a];
      if (back.rail.v > front.rail.v) [front.rail.v, back.rail.v] = [back.rail.v, front.rail.v];
      return;
    }
    const push = (2 * BALL - d) / 2;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (v >= 0) return;
    const j = -v * 0.95;
    a.vx -= nx * j; a.vy -= ny * j; b.vx += nx * j; b.vy += ny * j;
    if (v < -120) this.hit('ball', b, -v);
  }
}
