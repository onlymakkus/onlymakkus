// Die vier Wächter. Jeder ist in Phasen gebaut, kündigt an und wird nach dem Kampf freundlich.
import { TAU, clamp } from './world.js';
import { hurtPlayer, turn, fan, drop, wave } from './combat.js';
import { Enemy } from './foes.js';

const calmDown = { vx: 0, vy: 0, kx: 0, ky: 0, stun: 0, slow: 0 };

class Boss extends Enemy {
  constructor(spawn, stats) {
    super(spawn, 1, { boss: true, r: 32, mass: 9, loot: 6, glow: 'violet', color: 'violet', full: 3, wait: 1, turnNo: 0, called: 0, calm: true, mode: 'sleep', broken: 4.6, ...stats });
    this.max = this.hp;
    this.shield = this.guarded ? this.full : 0;
  }
  wake() { this.calm = false; this.mode = 'idle'; this.wait = 1; }
  reset() { Object.assign(this, calmDown, { x: this.spawn.x, y: this.spawn.y, hp: this.max, shield: this.guarded ? this.full : 0, mode: 'sleep', calm: true, called: 0, turnNo: 0 }); }
  befriend() { Object.assign(this, calmDown, { calm: true, mode: 'friend', shield: 0, face: Math.PI / 2, ...this.spawn.rest }); }
  /** Schild gebrochen: ein paar Sekunden wehrlos */
  crack(game) {
    this.mode = 'broken';
    this.wait = this.broken;
    this.vx = this.vy = 0;
    game.stop = 0.12;
    game.emit('shake', 9);
    game.emit('ring', { x: this.x, y: this.y - 20, color: this.glow, r: 130 });
  }
  raise(game) { this.shield = this.full; game.emit('sound', 'shieldUp'); game.emit('ring', { x: this.x, y: this.y - 20, color: this.glow, r: 80 }); }
  rest(wait = 1.1) { this.mode = 'idle'; this.wait = wait; this.vx = this.vy = 0; }
  aimAt(p) { return Math.atan2(p.y - this.y, p.x - this.x); }
  walk(p, speed, dt) { const a = this.aimAt(p); this.face += turn(this.face, a) * Math.min(1, dt * 5); this.vx = Math.cos(a) * speed; this.vy = Math.sin(a) * speed; }
  start(game, mode, wait, sound = 'bossWarn') { this.mode = mode; this.wait = this.lead = wait; this.vx = this.vy = 0; game.emit('sound', sound); }
  thud(game) { game.emit('shake', 8); game.emit('sound', 'thud'); for (let i = 0; i < 10; i++) game.emit('dust', { x: this.x + Math.cos(i) * 34, y: this.y + Math.sin(i) * 20 }); }
  call(game, kind, n, text) {
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.6; game.spawn({ kind, x: this.x + Math.cos(a) * 95, y: this.y + Math.sin(a) * 70, tag: 'boss' }); }
    if (text) game.note(text);
  }
  /** Anlauf nehmen, zielen und durchstürmen. Gibt true zurück, solange die Attacke läuft. */
  charge(game, dt, speed = 410) {
    const p = game.player;
    if (this.mode === 'aim') {
      if (this.wait > 0.3) this.face += turn(this.face, this.aimAt(p)) * Math.min(1, dt * 9);
      if (this.wait <= 0) { this.mode = 'charge'; this.wait = 1; this.vx = Math.cos(this.face) * speed; this.vy = Math.sin(this.face) * speed; game.emit('sound', 'rush'); }
    } else if (this.mode === 'charge') {
      if (this.gap(p) < this.r + p.r) hurtPlayer(game, this.x, this.y);
      if (Math.random() < dt * 40) game.emit('dust', { x: this.x, y: this.y + 8 });
      if (this.bumped || this.wait <= 0) {
        if (this.bumped) { game.emit('shake', 8); game.emit('sound', 'thud'); }
        this.vx = this.vy = 0;
        this.mode = 'dizzy';
        this.wait = this.bumped ? 1.3 : 0.6;
      }
    } else return false;
    return true;
  }
  die(game) {
    this.befriend();
    game.save.kills++;
    game.emit('burst', { x: this.x, y: this.y - 24, color: this.glow, n: 40, speed: 220 });
    game.drop(this.x, this.y + 40, this.loot, 1);
    game.bossBeaten();
  }
}

/** Mond: Schild knacken, zuschlagen, solange er benommen ist. */
class Bollo extends Boss {
  constructor(s) { super(s, { hp: 24, guarded: true }); }
  think(game, dt) {
    const p = game.player;
    this.wait -= dt;
    if (this.mode === 'idle') {
      this.walk(p, 58, dt);
      if (this.wait <= 0) { if (this.gap(p) > 190 || this.turnNo++ % 2 === 0) this.start(game, 'aim', 0.95); else this.start(game, 'lift', 0.85); }
    } else if (this.charge(game, dt)) return;
    else if (this.mode === 'lift') {
      if (this.wait <= 0) { this.thud(game); wave(game, this.x, this.y, { color: 'violet' }); this.mode = 'stomp'; this.wait = 1.2; }
    } else if (this.wait <= 0) { const up = this.mode === 'broken'; if (up) this.raise(game); this.rest(up ? 0.35 : 1.1); }
  }
  hurt(game) { if (!this.called && this.hp <= this.max / 2) { this.called = 1; this.call(game, 'slime', 2, 'Bollo ruft seine Putzkolonne!'); } }
}

/** Eis: greift offen mit Eiskugeln und Eis-Nova an, zieht sich dann hinter Schild und Eiszapfen zurück. */
class Kryo extends Boss {
  constructor(s) { super(s, { hp: 85, r: 30, glow: 'ice', color: 'ice', full: 5, broken: 3.6 }); }
  think(game, dt) {
    const p = game.player, a = this.aimAt(p), d = this.gap(p);
    this.wait -= dt;
    if (this.shield > 0) {
      // Schildphase: schwebt zur Mitte, von oben kommen Eiszapfen
      this.mode = 'shell';
      this.vx = clamp((this.spawn.x - this.x) * 2, -90, 90);
      this.vy = clamp((this.spawn.y - this.y) * 2, -90, 90);
      this.face = a;
      if (this.wait <= 0) {
        this.wait = 0.62;
        const lead = Math.random() * 0.7;
        drop(game, p.x + p.vx * lead, p.y + p.vy * lead, 'ice', { r: 32, warn: 0.9 });
        if (this.turnNo++ % 2) { const b = Math.random() * TAU; drop(game, this.x + Math.cos(b) * 150, this.y + Math.sin(b) * 110, 'ice', { r: 32, warn: 0.9 }); }
      }
      return;
    }
    if (this.mode === 'idle') {
      // Hält Abstand und gleitet seitlich
      const pull = clamp((d - 150) / 60, -1, 1), v = 74;
      this.face += turn(this.face, a) * Math.min(1, dt * 5);
      this.vx += ((Math.cos(a) * pull - Math.sin(a) * 0.7) * v - this.vx) * Math.min(1, dt * 2.5);
      this.vy += ((Math.sin(a) * pull + Math.cos(a) * 0.7) * v - this.vy) * Math.min(1, dt * 2.5);
      if (this.wait <= 0) {
        if (d < 130 || this.turnNo++ % 2) this.start(game, 'lift', 0.95); else this.start(game, 'cast', 0.7);
      }
    } else if (this.mode === 'cast') {
      this.face += turn(this.face, a) * Math.min(1, dt * 6);
      if (this.wait <= 0) { fan(game, 'ice', this.x, this.y, 5, { from: this.face, spread: 1.15, speed: 150, life: 2.8, r: 10 }); game.emit('sound', 'iceShot'); this.rest(1.2); }
    } else if (this.mode === 'lift') {
      if (this.wait <= 0) { this.thud(game); game.emit('sound', 'freeze'); wave(game, this.x, this.y, { color: 'ice', speed: 215, max: 300 }); fan(game, 'ice', this.x, this.y, 10, { from: Math.random(), speed: 120, life: 2.6, r: 10 }); this.rest(1.6); }
    } else if (this.wait <= 0) this.rest(0.8);
  }
  /** Nach jedem Drittel zieht er sich hinter den Schild zurück. */
  hurt(game) {
    const third = Math.floor((1 - this.hp / this.max) * 3);
    if (third <= this.called) return;
    this.called = third;
    this.raise(game);
    this.wait = 0.8;
    game.note('Schildphase! Achte auf die Eiszapfen.');
  }
}

/** Schmiede: doppelte Schockwellen, fallende Schlacke und kleine Bots. */
class Koloss extends Boss {
  constructor(s) { super(s, { hp: 180, r: 40, mass: 14, guarded: true, full: 6, glow: 'amber', color: 'red', broken: 4 }); }
  think(game, dt) {
    const p = game.player;
    this.wait -= dt;
    if (this.mode === 'idle') {
      this.walk(p, 50, dt);
      if (this.gap(p) < this.r + p.r - 2) hurtPlayer(game, this.x, this.y);
      if (this.wait <= 0) {
        const kind = this.turnNo++ % 3;
        if (kind === 1) this.start(game, 'cast', 0.8);
        else if (kind === 2 && this.gap(p) > 150) this.start(game, 'aim', 1);
        else this.start(game, 'lift', 0.95);
      }
    } else if (this.charge(game, dt, 370)) return;
    else if (this.mode === 'lift') {
      if (this.wait <= 0) { this.thud(game); for (const delay of [0, 0.55]) wave(game, this.x, this.y, { r: 42, color: 'amber', speed: 235, max: 360, delay }); this.mode = 'stomp'; this.wait = 1.8; }
    } else if (this.mode === 'cast') {
      if (this.wait <= 0) {
        this.thud(game);
        for (let i = 0; i < 5; i++) { const b = (i / 4) * TAU, r = i ? 78 : 0; drop(game, p.x + Math.cos(b) * r, p.y + Math.sin(b) * r * 0.8, 'slag', { r: 30, warn: 1.05, delay: i * 0.12 }); }
        this.rest(2);
      }
    } else if (this.wait <= 0) { const up = this.mode === 'broken'; if (up) this.raise(game); this.rest(up ? 0.35 : 1.1); }
  }
  hurt(game) { const third = Math.floor((1 - this.hp / this.max) * 3); if (third > this.called) { this.called = third; this.call(game, 'bot', 3, 'Der Koloss ruft die Kolonne!'); } }
}

/** Finale: Phase 1 Mond (Sturm und Wellen), Phase 2 Eis (Nova, Zapfen, glatter Boden), Phase 3 Schmiede (Laser, Schlacke, Bots). */
class Hueter extends Boss {
  constructor(s) { super(s, { hp: 420, r: 34, mass: 12, guarded: true, full: 7, glow: 'gold', color: 'ice', broken: 4, phase: 1 }); }
  reset() { super.reset(); this.phase = 1; }
  befriend() { super.befriend(); this.phase = 0; }
  crack(game) { super.crack(game); game.fields = game.fields.filter((f) => f.kind !== 'laser'); }
  think(game, dt) {
    const p = game.player, a = this.aimAt(p), n = this.turnNo;
    this.wait -= dt;
    if (this.mode === 'shift') { this.vx = clamp((this.spawn.x - this.x) * 3, -200, 200); this.vy = clamp((this.spawn.y - this.y) * 3, -200, 200); if (this.wait <= 0) { this.raise(game); this.rest(0.8); } return; }
    if (this.charge(game, dt, 430)) return;
    if (this.mode === 'idle') {
      this.walk(p, this.phase === 3 ? 34 : 56, dt);
      if (this.wait > 0) return;
      this.turnNo++;
      if (this.phase === 1) this.start(game, n % 2 ? 'lift' : 'aim', 0.9);
      else if (this.phase === 2) this.start(game, ['cast', 'lift', 'rain'][n % 3], 0.8);
      else this.start(game, ['beam', 'slag', 'lift'][n % 3], 0.8);
    } else if (this.mode === 'lift') {
      if (this.wait > 0) return;
      this.thud(game);
      const color = ['violet', 'ice', 'amber'][this.phase - 1];
      wave(game, this.x, this.y, { color, speed: 245, max: 380 });
      if (this.phase !== 2) wave(game, this.x, this.y, { color, speed: 245, max: 380, delay: 0.6 });
      else fan(game, 'ice', this.x, this.y, 12, { from: Math.random(), speed: 125, life: 2.8, r: 10 });
      this.mode = 'stomp';
      this.wait = 1.7;
    } else if (this.mode === 'cast') {
      this.face += turn(this.face, a) * Math.min(1, dt * 6);
      if (this.wait <= 0) { fan(game, 'ice', this.x, this.y, 7, { from: this.face, spread: 1.5, speed: 160, life: 2.8, r: 10 }); game.emit('sound', 'iceShot'); this.rest(1.2); }
    } else if (this.mode === 'rain') {
      if (this.wait <= 0) { for (let i = 0; i < 6; i++) drop(game, p.x + p.vx * i * 0.16 + (Math.random() - 0.5) * 50 * i, p.y + p.vy * i * 0.16 + (Math.random() - 0.5) * 40 * i, 'ice', { r: 32, warn: 0.9, delay: i * 0.2 }); this.rest(2); }
    } else if (this.mode === 'slag') {
      if (this.wait <= 0) { for (let i = 0; i < 7; i++) { const b = (i / 6) * TAU, r = i ? 92 : 0; drop(game, p.x + Math.cos(b) * r, p.y + Math.sin(b) * r * 0.8, 'slag', { r: 30, warn: 1.05, delay: i * 0.1 }); } this.rest(2); }
    } else if (this.mode === 'beam') {
      if (this.wait > 0) return;
      // Zwei Strahlen drehen sich wie ein Leuchtfeuer. Mitlaufen oder hindurchdashen.
      const dir = Math.sin(this.turnNo * 2.3) > 0 ? 1 : -1;
      for (const off of [0, Math.PI]) game.fields.push({ kind: 'laser', from: this, x: this.x, y: this.y, a: a + 1.1 * -dir + off, spin: 0.85 * dir, len: 20, max: 460, warn: 0.9, t: 0, life: 4.1, color: 'gold' });
      game.emit('sound', 'laser');
      this.mode = 'spin';
      this.wait = 4.2;
    } else if (this.wait <= 0) { const up = this.mode === 'broken'; if (up) this.raise(game); this.rest(up ? 0.35 : 1.1); }
  }
  hurt(game) {
    const phase = this.hp > this.max * 0.68 ? 1 : this.hp > this.max * 0.34 ? 2 : 3;
    if (phase === this.phase) return;
    this.phase = phase;
    this.turnNo = 0;
    this.mode = 'shift';
    this.wait = 1.8;
    game.shots = game.shots.filter((s) => s.ours);
    game.fields = [];
    game.emit('shake', 9);
    game.emit('sound', 'phase');
    game.emit('ring', { x: this.x, y: this.y, color: phase === 2 ? 'ice' : 'red', r: 380 });
    game.note(phase === 2 ? '„Dann frier eben.“ Der Boden wird glatt.' : '„Dann brenn eben.“ Letzte Phase!');
    if (phase === 3) this.call(game, 'bot', 4);
  }
}

export const BOSSES = { bollo: Bollo, kryo: Kryo, koloss: Koloss, hueter: Hueter };
