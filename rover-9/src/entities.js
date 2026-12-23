// ROVER-9, sein Sidekick und herumliegender Schrott.
import { lerp } from './world.js';
import { pulse, shootEmp, throwFrost, slam, spark, assist, turn, maxHp, REACH, GUN, DASH_WAIT, HAMMER_WAIT } from './combat.js';
import { damp, push } from './foes.js';

const DASH_TIME = 0.17, DASH_SPEED = 640, SPEED = 205, WINDUP = 0.24;

export class Player {
  constructor(x, y) {
    Object.assign(this, {
      x, y, r: 13, vx: 0, vy: 0, kx: 0, ky: 0, face: Math.PI / 2, look: Math.PI / 2,
      safe: 0, ouch: 0, focus: 0, love: 0, ask: 0, joy: 0, swing: 0, pulseWait: 0, empWait: 0, frostWait: 0, hammerWait: 0, hammer: 0, slow: 0, dash: 0, dashWait: 0, dashQueue: 0, pulseQueue: 0, empQueue: 0, frostQueue: 0, hammerQueue: 0, roll: 0, charge: 0, trail: 0, nag: 0,
    });
  }

  update(game, dt, input) {
    for (const k of ['safe', 'ouch', 'focus', 'love', 'ask', 'joy', 'swing', 'pulseWait', 'empWait', 'dashWait', 'frostWait', 'hammerWait', 'slow', 'nag']) this[k] = Math.max(0, this[k] - dt);
    // Gemerkte Tastendrücke verfallen nicht, während ROVER-9 zum Hammerschlag ausholt.
    if (!this.hammer) for (const k of ['dashQueue', 'pulseQueue', 'empQueue', 'frostQueue', 'hammerQueue']) this[k] = Math.max(0, this[k] - dt);
    const l = Math.hypot(input.mx, input.my), amount = Math.min(1, l), nx = l ? input.mx / l : 0, ny = l ? input.my / l : 0;

    if (input.aim) this.face = Math.atan2(input.aim.y - (this.y - 10), input.aim.x - this.x);
    else if (l > 0.15) this.face = Math.atan2(ny, nx);
    this.look += turn(this.look, this.face) * (1 - Math.exp(-14 * dt));

    if (input.dash) this.dashQueue = 0.14;
    const { upgradeTiers: tiers, tools } = game.save;
    if (this.dashQueue && !this.dashWait && !this.dash && !this.hammer) {
      this.dashQueue = 0;
      this.dash = DASH_TIME;
      this.dashWait = DASH_WAIT[tiers.dash];
      if (tiers.dash > 1) spark(game, this.x, this.y);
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
      if (!this.dash && tiers.dash > 2) spark(game, this.x, this.y);
    } else {
      // Auf Eis greifen die Ketten schlechter: langsamer in Fahrt, langsamer zum Stehen.
      const ice = game.icy(this), k = 1 - Math.exp(-(ice ? (l ? 3.4 : 2.1) : l ? 13 : 16) * dt), v = amount * SPEED * (this.slow ? 0.55 : 1) * (this.hammer ? 0.35 : 1);
      this.vx = lerp(this.vx, nx * v, k);
      this.vy = lerp(this.vy, ny * v, k);
    }
    this.kx = damp(this.kx, 9, dt);
    this.ky = damp(this.ky, 9, dt);
    const ox = this.x, oy = this.y;
    this.x += (this.vx + this.kx) * dt;
    this.y += (this.vy + this.ky) * dt;
    game.world.collide(this, this.r, game.gates);
    for (const c of game.crates) push(this, c, c.broken ? 0 : 15);
    for (const o of game.items) if (o.shell > 0) push(this, o, 15);
    for (const n of game.folk) push(this, n, n.r);
    const went = Math.hypot(this.x - ox, this.y - oy);
    this.roll += went;
    if (went > 1.2 && !this.dash && Math.random() < dt * 14) game.emit('dust', { x: this.x - nx * 10, y: this.y + 2 });

    // Kurz vor Ende eines Dashs gedrückt zählt auch.
    if (input.pulse) this.pulseQueue = 0.16;
    if (input.emp) this.empQueue = 0.16;
    if (input.frost) this.frostQueue = 0.16;
    if (input.hammer) this.hammerQueue = 0.16;
    const free = !this.dash && !this.hammer;
    const ready = (queue, wait) => { const yes = this[queue] && !this[wait] && free; if (yes) this[queue] = 0; return yes; };
    const missing = (text) => { if (!this.nag) { this.nag = 2.5; game.note(text); } };
    if (ready('pulseQueue', 'pulseWait')) {
      if (!input.aim) this.face = this.look = assist(game, 130, 1.2);
      pulse(game);
    }
    if (ready('empQueue', 'empWait')) {
      if (!tools.emp) missing('EMP-Blaster fehlt noch. Moosbert im Kristallwald hat einen.');
      else { if (!input.aim) this.face = this.look = assist(game, 420, 0.6); shootEmp(game); }
    }
    if (ready('frostQueue', 'frostWait')) {
      if (!tools.frost) missing('Frost-Granate fehlt noch. Im Eis soll es eine geben.');
      else { if (!input.aim) this.face = this.look = assist(game, 260, 0.9); throwFrost(game, input.aim); }
    }
    if (ready('hammerQueue', 'hammerWait')) {
      if (!tools.hammer) missing('Der Überladungs-Hammer fehlt noch. So etwas baut nur eine Schmiede.');
      else { this.hammer = WINDUP; this.hammerWait = HAMMER_WAIT(game.save); game.emit('sound', 'windup'); }
    }
    if (this.hammer && !(this.hammer = Math.max(0, this.hammer - dt))) slam(game);

    // Auf der Landeplattform lädt der Akku von allein.
    const max = maxHp(game.save);
    if (game.onPad(this) && game.save.hp < max) {
      this.charge += dt;
      if (this.charge > 0.7) { this.charge = 0; game.save.hp++; game.emit('sound', 'charge'); game.emit('burst', { x: this.x, y: this.y - 16, color: 'green', n: 8, speed: 60 }); }
    } else this.charge = 0;
  }
}

// ---------- Sidekick ----------
export class Companion {
  constructor(x, y) { Object.assign(this, { x, y, vx: 0, vy: 0, wait: 3, gun: 1, zap: null, zapT: 0, chat: 12, line: '', lineT: 0 }); }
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
      const e = game.enemies.find((o) => !o.dead && !o.calm && o.seen && !o.boss && !o.armor && Math.hypot(o.x - this.x, o.y - this.y) < 170);
      if (e) { this.wait = 4.5; e.stun = 0.9; e.flash = 0.1; this.zap = { x: e.x, y: e.y - 10 }; this.zapT = 0.18; game.emit('sound', 'zap'); } else this.wait = 0.3;
    }
    if (game.save.tools.gun && (this.gun -= dt) <= 0) {
      const spec = GUN[game.save.upgradeTiers.gun], seen = (o) => { const d = Math.hypot(o.x - this.x, o.y - this.y); return d < 260 ? d : Infinity; };
      const e = game.enemies.filter((o) => !o.dead && !o.calm && o.seen && !o.shield).sort((m, n) => seen(m) - seen(n))[0];
      if (e && seen(e) < 260) {
        const b = Math.atan2(e.y - this.y, e.x - this.x);
        this.gun = spec.wait;
        game.shots.push({ kind: 'gun', ours: true, x: this.x, y: this.y, vx: Math.cos(b) * 400, vy: Math.sin(b) * 400, r: 5, life: 0.75, damage: spec.damage, hit: new Set() });
        game.emit('sound', 'gun');
      } else this.gun = 0.2;
    }
    this.chat -= dt;
    if (this.chat <= 0) { this.chat = 38 + Math.random() * 25; this.line = game.rhyme(); this.lineT = 4.2; game.emit('sound', 'chirp'); }
  }
}

// ---------- Loot ----------
export function updateLoot(game, dt) {
  const p = game.player, reach = REACH[game.save.upgradeTiers.magnet];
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
      game.world.collide(o, 6, game.gates);
    }
    if (o.t > 0.35 && d < 20) {
      if (o.kind === 'cell') {
        if (game.save.hp >= maxHp(game.save)) continue;
        game.save.hp = Math.min(maxHp(game.save), game.save.hp + 1);
        game.emit('sound', 'charge');
        game.emit('burst', { x: p.x, y: p.y - 16, color: 'green', n: 8, speed: 70 });
      } else { game.save.scrap += o.worth; game.emit('sound', 'loot'); }
      o.gone = true;
    } else if (o.t > 60) o.gone = true;
  }
  game.loot = game.loot.filter((o) => !o.gone);
}
