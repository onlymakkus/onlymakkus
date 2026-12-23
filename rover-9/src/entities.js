// Alles, was sich bewegt: ROVER-9, Gegner, Boss, Sidekick und Loot.
import { collide, clamp, lerp, TAU } from './world.js';
import { pulse, shootEmp, assist, hurtPlayer, turn, maxHp } from './combat.js';

const damp = (v, rate, dt) => v * Math.exp(-rate * dt);
const DASH_TIME = 0.17, DASH_SPEED = 640, DASH_WAIT = 0.75, SPEED = 205;

export class Player {
  constructor(x, y) {
    Object.assign(this, {
      x, y, r: 13, vx: 0, vy: 0, kx: 0, ky: 0, face: Math.PI / 2, look: Math.PI / 2,
      safe: 0, ouch: 0, focus: 0, love: 0, ask: 0, joy: 0, swing: 0, pulseWait: 0, empWait: 0, dash: 0, dashWait: 0, dashQueue: 0, pulseQueue: 0, empQueue: 0, roll: 0, charge: 0, trail: 0,
    });
  }

  update(game, dt, input) {
    for (const k of ['safe', 'ouch', 'focus', 'love', 'ask', 'joy', 'swing', 'pulseWait', 'empWait', 'dashWait', 'dashQueue', 'pulseQueue', 'empQueue']) this[k] = Math.max(0, this[k] - dt);
    const l = Math.hypot(input.mx, input.my), amount = Math.min(1, l), nx = l ? input.mx / l : 0, ny = l ? input.my / l : 0;

    if (input.aim) this.face = Math.atan2(input.aim.y - (this.y - 10), input.aim.x - this.x);
    else if (l > 0.15) this.face = Math.atan2(ny, nx);
    this.look += turn(this.look, this.face) * (1 - Math.exp(-14 * dt));

    if (input.dash) this.dashQueue = 0.14;
    if (this.dashQueue && !this.dashWait && !this.dash) {
      this.dashQueue = 0;
      this.dash = DASH_TIME;
      this.dashWait = DASH_WAIT;
      this.safe = Math.max(this.safe, 0.32);
      const a = l > 0.15 ? Math.atan2(ny, nx) : this.face;
      this.dx = Math.cos(a);
      this.dy = Math.sin(a);
      game.emit('sound', 'dash');
      game.emit('burst', { x: this.x, y: this.y, color: 'ice', n: 8, speed: 80 });
    }
    if (this.dash > 0) {
      this.dash = Math.max(0, this.dash - dt);
      this.vx = this.dx * DASH_SPEED;
      this.vy = this.dy * DASH_SPEED;
      this.trail -= dt;
      if (this.trail <= 0) { this.trail = 0.022; game.emit('ghost', { x: this.x, y: this.y }); }
    } else {
      const k = 1 - Math.exp(-(l ? 13 : 16) * dt);
      this.vx = lerp(this.vx, nx * amount * SPEED, k);
      this.vy = lerp(this.vy, ny * amount * SPEED, k);
    }
    this.kx = damp(this.kx, 9, dt);
    this.ky = damp(this.ky, 9, dt);
    const ox = this.x, oy = this.y;
    this.x += (this.vx + this.kx) * dt;
    this.y += (this.vy + this.ky) * dt;
    collide(this, this.r, game.barrier);
    for (const c of game.crates) push(this, c, c.broken ? 0 : 15);
    for (const n of game.folk) push(this, n, n.r);
    const went = Math.hypot(this.x - ox, this.y - oy);
    this.roll += went;
    if (went > 1.2 && !this.dash && Math.random() < dt * 14) game.emit('dust', { x: this.x - nx * 10, y: this.y + 2 });

    // Kurz vor Ende eines Dashs gedrückt zählt auch.
    if (input.pulse) this.pulseQueue = 0.16;
    if (input.emp) this.empQueue = 0.16;
    if (this.pulseQueue && !this.pulseWait && !this.dash) {
      this.pulseQueue = 0;
      if (!input.aim) this.face = this.look = assist(game, 130, 1.2);
      pulse(game);
    }
    if (this.empQueue && !this.empWait && !this.dash) {
      this.empQueue = 0;
      if (game.save.up.emp) {
        if (!input.aim) this.face = this.look = assist(game, 420, 0.6);
        shootEmp(game);
      } else { this.empWait = 0.6; game.emit('note', 'EMP-Blaster fehlt noch. Den baut die Werkbank.'); }
    }

    // Auf der Landeplattform lädt der Akku von allein.
    const max = maxHp(game.save);
    if (game.onPad(this) && game.save.hp < max) {
      this.charge += dt;
      if (this.charge > 0.7) { this.charge = 0; game.save.hp++; game.emit('sound', 'charge'); game.emit('burst', { x: this.x, y: this.y - 16, color: 'green', n: 8, speed: 60 }); }
    } else this.charge = 0;
  }
}

function push(p, o, r) {
  const dx = p.x - o.x, dy = p.y - o.y, l = Math.hypot(dx, dy) || 1, over = r + p.r - l;
  if (r && over > 0) { p.x += (dx / l) * over; p.y += (dy / l) * over; }
}

// ---------- Gegner ----------
class Enemy {
  constructor(spawn, stats) {
    Object.assign(this, { spawn, kind: spawn.kind, tag: spawn.tag, x: spawn.x, y: spawn.y, vx: 0, vy: 0, kx: 0, ky: 0, flash: 0, stun: 0, dead: false, back: 0, t: Math.random() * 3, face: Math.PI / 2, mass: 1, shield: 0 }, stats);
  }

  step(game, dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.kx = damp(this.kx, 8, dt);
    this.ky = damp(this.ky, 8, dt);
    if (this.stun > 0) { this.stun -= dt; this.vx = damp(this.vx, 10, dt); this.vy = damp(this.vy, 10, dt); } else this.think(game, dt);
    this.x += (this.vx + this.kx) * dt;
    this.y += (this.vy + this.ky) * dt;
    this.bumped = collide(this, this.r, game.barrier);
    for (const o of game.enemies) if (o !== this && !o.dead) push(this, o, o.r * 0.8);
  }

  gap(o) { return Math.hypot(o.x - this.x, o.y - this.y); }
  /** Jagt nur in Sichtweite und läuft nicht quer über den Mond hinterher. */
  hunts(game, sight) {
    const home = Math.hypot(this.x - this.spawn.x, this.y - this.spawn.y), d = this.gap(game.player);
    if (home > 430) this.seen = false;
    else if (d < sight && !game.onPad(game.player)) this.seen = true;
    else if (d > sight * 1.8) this.seen = false;
    return this.seen;
  }
  touch(game, extra = 0) {
    if (this.gap(game.player) < this.r + game.player.r + extra) hurtPlayer(game, this.x, this.y);
  }

  die(game) {
    this.dead = true;
    this.back = 55;
    game.save.kills++;
    game.emit('sound', this.kind === 'slime' ? 'plop' : 'scrapped');
    game.emit('burst', { x: this.x, y: this.y - 10, color: this.color, n: 26, speed: 200 });
    game.emit('ring', { x: this.x, y: this.y - 6, color: this.color, r: 46 });
    game.drop(this.x, this.y, this.loot);
    game.fell(this);
  }
}

class Slime extends Enemy {
  constructor(s) { super(s, { hp: 2, r: 14, loot: 2, color: s.x < 1300 ? 'green' : s.tag === 'boss' ? 'violet' : 'pink', hop: 0, wait: Math.random() }); }
  think(game, dt) {
    // Hüpfen: kurz sammeln, dann ein Satz. Nur in der Luft kommt er voran.
    if (this.hop > 0) {
      this.hop = Math.max(0, this.hop - dt);
      if (!this.hop) { this.wait = 0.5 + Math.random() * 0.4; this.vx = this.vy = 0; game.near(this, 420) && game.emit('sound', 'squish'); }
    } else {
      this.wait -= dt;
      this.vx = damp(this.vx, 14, dt);
      this.vy = damp(this.vy, 14, dt);
      if (this.wait <= 0) {
        const hunt = this.hunts(game, 230), to = hunt ? game.player : this.spawn, far = this.gap(to);
        const a = !hunt && far < 60 ? Math.random() * TAU : Math.atan2(to.y - this.y, to.x - this.x) + (Math.random() - 0.5) * 0.5;
        const v = hunt ? 135 : 70;
        this.hop = 0.46;
        this.vx = Math.cos(a) * v;
        this.vy = Math.sin(a) * v;
        this.face = a;
      }
    }
    this.touch(game, -5);
  }
}

class Zapper extends Enemy {
  constructor(s) { super(s, { hp: 3, r: 13, loot: 3, color: 'amber', mode: 'roam', wait: 1 }); }
  think(game, dt) {
    this.wait -= dt;
    const p = game.player;
    if (this.mode === 'roam') {
      const hunt = this.hunts(game, 260), d = this.gap(p);
      if (this.wait <= 0) {
        this.wait = 0.7 + Math.random() * 0.8;
        const to = hunt ? p : this.spawn, a = Math.atan2(to.y - this.y, to.x - this.x) + (Math.random() - 0.5) * (hunt ? 1.1 : 2.6);
        this.vx = Math.cos(a) * (hunt ? 85 : 42);
        this.vy = Math.sin(a) * (hunt ? 85 : 42);
        this.face = a;
        if (hunt && d < 215) { this.mode = 'aim'; this.wait = 0.75; this.vx = this.vy = 0; game.emit('sound', 'warn'); }
      }
      if (this.bumped) this.wait = Math.min(this.wait, 0.1);
    } else if (this.mode === 'aim') {
      // Zielt, bis kurz vor dem Start: Die letzte Viertelsekunde steht die Richtung fest.
      if (this.wait > 0.25) this.face = Math.atan2(p.y - this.y, p.x - this.x);
      if (this.wait <= 0) { this.mode = 'rush'; this.wait = 0.55; this.vx = Math.cos(this.face) * 430; this.vy = Math.sin(this.face) * 430; game.emit('sound', 'rush'); }
    } else if (this.mode === 'rush') {
      this.touch(game);
      if (Math.random() < dt * 40) game.emit('burst', { x: this.x, y: this.y - 4, color: 'amber', n: 1, speed: 30 });
      if (this.wait <= 0 || this.bumped) { this.mode = 'tired'; this.wait = 1.1; this.vx *= 0.15; this.vy *= 0.15; }
    } else {
      this.vx = damp(this.vx, 6, dt);
      this.vy = damp(this.vy, 6, dt);
      if (this.wait <= 0) { this.mode = 'roam'; this.wait = 0.2; }
    }
  }
}

class Cleaner extends Enemy {
  constructor(s) { super(s, { hp: 4, r: 15, loot: 4, color: 'red', orbit: Math.random() * TAU, wait: 2.4, warn: 0 }); }
  think(game, dt) {
    this.orbit += dt * 1.25;
    const hunt = this.hunts(game, 280), R = 62, tx = this.spawn.x + Math.cos(this.orbit) * R, ty = this.spawn.y + Math.sin(this.orbit) * R;
    const slow = this.warn > 0 ? 0.25 : 1;
    this.vx = clamp((tx - this.x) * 3, -120, 120) * slow;
    this.vy = clamp((ty - this.y) * 3, -120, 120) * slow;
    this.face = Math.atan2(this.vy, this.vx);
    if (this.warn > 0) {
      this.warn -= dt;
      if (this.warn <= 0) {
        const turnBy = Math.random();
        for (let i = 0; i < 8; i++) {
          const a = ((i + turnBy) / 8) * TAU;
          game.shots.push({ kind: 'spark', x: this.x + Math.cos(a) * 14, y: this.y + Math.sin(a) * 14, vx: Math.cos(a) * 112, vy: Math.sin(a) * 112, r: 6, life: 1.35 });
        }
        game.emit('sound', 'sparks');
        this.wait = 2.3;
      }
    } else if (hunt) {
      this.wait -= dt;
      if (this.wait <= 0) { this.warn = 0.7; game.emit('sound', 'warn'); }
    }
    this.touch(game, -3);
  }
}

/** Kuppel-Wächter: Schild knacken, zuschlagen, solange er benommen ist, von vorn. */
export class Boss extends Enemy {
  constructor(s) {
    super(s, { hp: 16, max: 16, r: 32, mass: 9, loot: 16, color: 'violet', shield: 3, full: 3, mode: 'sleep', wait: 1, ring: 0, turnNo: 0, helped: false, calm: true });
  }
  wake() { this.calm = false; this.mode = 'idle'; this.wait = 1; }
  reset() {
    Object.assign(this, { x: this.spawn.x, y: this.spawn.y, hp: this.max, shield: this.full, mode: 'idle', wait: 1.2, ring: 0, vx: 0, vy: 0, kx: 0, ky: 0, helped: false, stun: 0 });
  }
  befriend() { Object.assign(this, { calm: true, mode: 'friend', shield: 0, vx: 0, vy: 0, kx: 0, ky: 0, ring: 0, x: 1730, y: 330, face: Math.PI / 2 }); }
  crack(game) {
    this.mode = 'broken';
    this.wait = 4.6;
    this.vx = this.vy = 0;
    this.ring = 0;
    game.stop = 0.12;
    game.emit('shake', 9);
    game.emit('ring', { x: this.x, y: this.y - 20, color: 'violet', r: 130 });
  }
  think(game, dt) {
    const p = game.player;
    this.wait -= dt;
    if (this.mode === 'idle') {
      const a = Math.atan2(p.y - this.y, p.x - this.x);
      this.face += turn(this.face, a) * Math.min(1, dt * 5);
      this.vx = Math.cos(a) * 58;
      this.vy = Math.sin(a) * 58;
      if (this.wait <= 0) {
        const far = this.gap(p) > 190;
        this.mode = far || this.turnNo++ % 2 === 0 ? 'aim' : 'lift';
        this.wait = this.mode === 'aim' ? 0.95 : 0.85;
        this.vx = this.vy = 0;
        game.emit('sound', 'bossWarn');
      }
    } else if (this.mode === 'aim') {
      if (this.wait > 0.3) this.face += turn(this.face, Math.atan2(p.y - this.y, p.x - this.x)) * Math.min(1, dt * 9);
      if (this.wait <= 0) { this.mode = 'charge'; this.wait = 1; this.vx = Math.cos(this.face) * 410; this.vy = Math.sin(this.face) * 410; game.emit('sound', 'rush'); }
    } else if (this.mode === 'charge') {
      this.touch(game);
      if (Math.random() < dt * 40) game.emit('dust', { x: this.x, y: this.y + 8 });
      if (this.bumped || this.wait <= 0) {
        if (this.bumped) { game.emit('shake', 8); game.emit('sound', 'thud'); }
        this.vx = this.vy = 0;
        this.mode = 'dizzy';
        this.wait = this.bumped ? 1.3 : 0.6;
      }
    } else if (this.mode === 'lift') {
      if (this.wait <= 0) {
        this.mode = 'stomp';
        this.wait = 1.2;
        this.ring = 34;
        game.emit('shake', 8);
        game.emit('sound', 'thud');
        for (let i = 0; i < 10; i++) game.emit('dust', { x: this.x + Math.cos(i) * 34, y: this.y + Math.sin(i) * 20 });
      }
    } else if (this.mode === 'stomp') {
      const before = this.ring;
      this.ring += 250 * dt;
      const d = this.gap(p);
      if (d > before - 10 && d < this.ring + 6) hurtPlayer(game, this.x, this.y);
      if (this.wait <= 0) { this.ring = 0; this.back2idle(); }
    } else if (this.mode === 'broken') {
      if (this.wait <= 0) { this.shield = this.full; game.emit('sound', 'shieldUp'); game.emit('ring', { x: this.x, y: this.y - 20, color: 'violet', r: 80 }); this.back2idle(); }
    } else if (this.wait <= 0) this.back2idle();
    if (!this.helped && this.hp <= this.max / 2) {
      this.helped = true;
      for (const s of [-1, 1]) game.spawn({ kind: 'slime', x: this.x + s * 90, y: this.y + 60, tag: 'boss' });
      game.emit('note', 'Bollo ruft seine Putzkolonne!');
    }
  }
  back2idle() { this.mode = 'idle'; this.wait = 1.1; }
  die(game) {
    this.befriend();
    game.save.boss = true;
    game.save.kills++;
    game.emit('burst', { x: this.x, y: this.y - 24, color: 'violet', n: 40, speed: 220 });
    game.drop(this.x, this.y + 40, this.loot);
    game.bossBeaten();
  }
}

export const enemy = (s) => new { slime: Slime, zapper: Zapper, cleaner: Cleaner, boss: Boss }[s.kind](s);

// ---------- Sidekick ----------
export class Companion {
  constructor(x, y) { Object.assign(this, { x, y, vx: 0, vy: 0, wait: 3, zap: null, zapT: 0, chat: 12, line: '', lineT: 0 }); }
  update(game, dt) {
    const p = game.player, a = p.look + 2.5, tx = p.x + Math.cos(a) * 42, ty = p.y + Math.sin(a) * 34 - 6;
    const k = 1 - Math.exp(-4.5 * dt);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
    this.zapT = Math.max(0, this.zapT - dt);
    this.lineT = Math.max(0, this.lineT - dt);
    this.wait -= dt;
    if (this.wait <= 0) {
      // Kleiner Blitz: tut nicht weh, hält den nächsten Gegner aber kurz fest.
      const e = game.enemies.find((o) => !o.dead && !o.calm && o.seen && o.kind !== 'boss' && Math.hypot(o.x - this.x, o.y - this.y) < 170);
      if (e) { this.wait = 4.5; e.stun = 0.9; e.flash = 0.1; this.zap = { x: e.x, y: e.y - 10 }; this.zapT = 0.18; game.emit('sound', 'zap'); } else this.wait = 0.3;
    }
    this.chat -= dt;
    if (this.chat <= 0) { this.chat = 38 + Math.random() * 25; this.line = game.rhyme(); this.lineT = 4.2; game.emit('sound', 'chirp'); }
  }
}

// ---------- Loot ----------
export function updateLoot(game, dt) {
  const p = game.player, reach = game.save.up.magnet ? 165 : 34;
  for (const o of game.loot) {
    o.t += dt;
    o.vz -= 620 * dt;
    o.z += o.vz * dt;
    if (o.z < 0) { o.z = 0; o.vz = Math.abs(o.vz) > 60 ? -o.vz * 0.45 : 0; o.vx *= 0.6; o.vy *= 0.6; }
    const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1;
    if (o.t > 0.35 && d < reach) {
      const v = 260 + 320 * (1 - d / reach);
      o.x += (dx / d) * Math.min(v * dt, d);
      o.y += (dy / d) * Math.min(v * dt, d);
    } else {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.vx = damp(o.vx, 3, dt);
      o.vy = damp(o.vy, 3, dt);
      collide(o, 6, game.barrier);
    }
    if (o.t > 0.35 && d < 20) {
      if (o.kind === 'cell') {
        if (game.save.hp >= maxHp(game.save)) continue;
        game.save.hp = Math.min(maxHp(game.save), game.save.hp + 1);
        game.emit('sound', 'charge');
        game.emit('burst', { x: p.x, y: p.y - 16, color: 'green', n: 8, speed: 70 });
      } else { game.save.scrap++; game.emit('sound', 'loot'); }
      o.gone = true;
    } else if (o.t > 60) o.gone = true;
  }
  game.loot = game.loot.filter((o) => !o.gone);
}
