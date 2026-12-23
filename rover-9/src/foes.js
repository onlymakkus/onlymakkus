// Gewöhnliche Gegner. Jeder kündigt an, was er vorhat, bevor es wehtut.
import { clamp, TAU } from './world.js';
import { hurtPlayer, turn, fan, ray } from './combat.js';

export const damp = (v, rate, dt) => v * Math.exp(-rate * dt);
/** Schiebt p aus dem Kreis um o heraus */
export function push(p, o, r) {
  const dx = p.x - o.x, dy = p.y - o.y, l = Math.hypot(dx, dy) || 1, over = r + p.r - l;
  if (r && over > 0) { p.x += (dx / l) * over; p.y += (dy / l) * over; }
}

export class Enemy {
  /** level: Faktor auf die Ausdauer, steigt mit jedem Sektor */
  constructor(spawn, level, stats) {
    Object.assign(this, { spawn, kind: spawn.kind, tag: spawn.tag, x: spawn.x, y: spawn.y, vx: 0, vy: 0, kx: 0, ky: 0, flash: 0, stun: 0, slow: 0, dead: false, back: 0, t: Math.random() * 3, face: Math.PI / 2, mass: 1, shield: 0, guard: 0, loot: 1 }, stats);
    this.hp *= level;
    if (spawn.color) this.color = spawn.color;
  }

  step(game, dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.guard = Math.max(0, this.guard - dt);
    this.kx = damp(this.kx, 8, dt);
    this.ky = damp(this.ky, 8, dt);
    // Frost: Die Zeit läuft für diesen Gegner langsamer.
    if (this.slow > 0) { this.slow -= dt; dt *= this.mass > 5 ? 0.7 : 0.38; }
    if (this.stun > 0) { this.stun -= dt; this.vx = damp(this.vx, 10, dt); this.vy = damp(this.vy, 10, dt); } else this.think(game, dt);
    this.x += (this.vx + this.kx) * dt;
    this.y += (this.vy + this.ky) * dt;
    this.bumped = game.world.collide(this, this.r, game.gates);
    for (const o of game.enemies) if (o !== this && !o.dead) push(this, o, o.r * 0.8);
  }

  gap(o) { return Math.hypot(o.x - this.x, o.y - this.y); }
  /** Jagt nur in Sichtweite und läuft nicht quer über die Karte hinterher. */
  hunts(game, sight) {
    const home = Math.hypot(this.x - this.spawn.x, this.y - this.spawn.y), d = this.gap(game.player);
    if (this.tag === 'wave') return (this.seen = true);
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
    game.emit('sound', this.gel ? 'plop' : 'scrapped');
    game.emit('burst', { x: this.x, y: this.y - 10, color: this.color, n: 26, speed: 200 });
    game.emit('ring', { x: this.x, y: this.y - 6, color: this.color, r: 46 });
    game.drop(this.x, this.y, this.loot);
    game.fell(this);
  }
}

export class Slime extends Enemy {
  constructor(s, level, more) { super(s, level, { hp: 2, r: 14, gel: true, color: s.x < 1300 ? 'green' : s.tag === 'boss' ? 'violet' : 'pink', hop: 0, wait: Math.random(), ...more }); }
  think(game, dt) {
    // Hüpfen: kurz sammeln, dann ein Satz. Nur in der Luft kommt er voran.
    if (this.hop > 0) {
      this.hop = Math.max(0, this.hop - dt);
      if (!this.hop) { this.wait = 0.5 + Math.random() * 0.4; this.vx = this.vy = 0; if (game.near(this, 420)) game.emit('sound', 'squish'); this.land(game); }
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
  land() {}
}

class Zapper extends Enemy {
  constructor(s, level) { super(s, level, { hp: 3, r: 13, color: 'amber', mode: 'roam', wait: 1 }); }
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
  constructor(s, level) { super(s, level, { hp: 4, r: 15, loot: 2, color: 'red', orbit: Math.random() * TAU, wait: 2.4, warn: 0 }); }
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
        fan(game, 'spark', this.x, this.y, 8, { from: Math.random() });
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

/** Frost-Drohne: hält Abstand und verschießt langsame Eiskugeln, die bremsen. */
class Frost extends Enemy {
  constructor(s, level) { super(s, level, { hp: 2.5, r: 13, loot: 2, color: 'ice', wait: 1.4, warn: 0, side: Math.random() < 0.5 ? 1 : -1 }); }
  think(game, dt) {
    const p = game.player, hunt = this.hunts(game, 300), to = hunt ? p : this.spawn, a = Math.atan2(to.y - this.y, to.x - this.x), d = this.gap(to);
    if (this.bumped) this.side *= -1;
    // Kreist um ROVER-9 und weicht zurück, wenn er näher kommt
    const pull = hunt ? clamp((d - 175) / 60, -1, 1) : d > 40 ? 0.6 : 0, v = this.warn > 0 ? 18 : hunt ? 82 : 40;
    this.vx += ((Math.cos(a) * pull - Math.sin(a) * this.side * 0.6) * v - this.vx) * Math.min(1, dt * 3);
    this.vy += ((Math.sin(a) * pull + Math.cos(a) * this.side * 0.6) * v - this.vy) * Math.min(1, dt * 3);
    if (hunt) this.face += turn(this.face, a) * Math.min(1, dt * 6);
    if (this.warn > 0) {
      this.warn -= dt;
      if (this.warn <= 0) { fan(game, 'ice', this.x, this.y, 1, { from: this.face, spread: 0, speed: 135, life: 2.6, r: 10 }); game.emit('sound', 'iceShot'); this.wait = 2.1 + Math.random(); }
    } else if (hunt && (this.wait -= dt) <= 0 && d < 280) { this.warn = 0.6; game.emit('sound', 'warn'); }
    this.touch(game, -4);
  }
}

/** Magma-Schleim: hinterlässt beim Landen eine Pfütze, die kurz brennt. */
class Magma extends Slime {
  constructor(s, level) { super(s, level, { hp: 2.5, loot: 2, color: 'magma' }); }
  land(game) { if (this.seen) game.fields.push({ kind: 'puddle', x: this.x, y: this.y, r: 19, warn: 0.25, t: 0, life: 2 }); }
  die(game) { game.fields.push({ kind: 'puddle', x: this.x, y: this.y, r: 27, warn: 0.5, t: 0, life: 2.6 }); super.die(game); }
}

/** Laser-Turm: verfolgt mit einem dünnen Strahl, rastet ein, feuert dann. */
class Turret extends Enemy {
  constructor(s, level) { super(s, level, { hp: 4, r: 17, loot: 3, mass: 60, armor: true, color: 'red', mode: 'idle', wait: 1 }); }
  think(game, dt) {
    const p = game.player, d = this.gap(p), a = Math.atan2(p.y - this.y, p.x - this.x), sees = d < 330 && !game.onPad(p);
    this.seen = sees;
    this.wait -= dt;
    this.reach = ray(game, this.x, this.y, this.face, 360);
    if (this.mode === 'idle') {
      if (sees) this.face += turn(this.face, a) * Math.min(1, dt * 4);
      else this.face += dt * 0.5;
      if (this.wait <= 0 && sees) { this.mode = 'track'; this.wait = 1.1; game.emit('sound', 'warn'); }
    } else if (this.mode === 'track') {
      this.face += clamp(turn(this.face, a), -dt * 2.4, dt * 2.4);
      if (this.wait <= 0) { this.mode = 'lock'; this.wait = 0.4; }
    } else if (this.mode === 'lock') {
      if (this.wait <= 0) { this.mode = 'fire'; this.wait = 0.5; game.fields.push({ kind: 'laser', x: this.x, y: this.y, a: this.face, len: this.reach, max: 360, warn: 0, t: 0, life: 0.45, color: 'red' }); game.emit('sound', 'laser'); }
    } else if (this.wait <= 0) { this.mode = 'idle'; this.wait = 1.7; }
    this.x = this.spawn.x;
    this.y = this.spawn.y;
    this.touch(game, -2);
  }
}

/** Kleine Helfer des Schmiede-Kolosses und des Signal-Hüters */
class Bot extends Enemy {
  constructor(s, level) { super(s, level, { hp: 1, r: 10, loot: 0, color: 'amber', wait: 0.4 }); }
  think(game, dt) {
    const p = game.player, a = Math.atan2(p.y - this.y, p.x - this.x) + Math.sin(this.t += dt) * 0.4;
    this.vx += (Math.cos(a) * 105 - this.vx) * Math.min(1, dt * 3);
    this.vy += (Math.sin(a) * 105 - this.vy) * Math.min(1, dt * 3);
    this.face = a;
    this.seen = true;
    this.touch(game, -2);
  }
}

export const FOES = { slime: Slime, zapper: Zapper, cleaner: Cleaner, frost: Frost, magma: Magma, turret: Turret, bot: Bot };
