// Die Spielwelt: Spieler, Schwarm, Bosse, Geschosse, XP-Kerne. Ohne DOM und ohne
// Zeichnen, damit sie sich in Node testen lässt. Effekte meldet sie an `fx`.
import { Pool, Grid } from './pool.js';
import { basePlayer, applyMeta, emptyMeta, nextXp } from './upgrades.js';
import { updateWeapons } from './weapons.js';

const TAU = Math.PI * 2;
export const WAVE = 24; // Sekunden je Welle
export const MAX_ENEMIES = 1100;
export const CAGE = 540; // Radius des Kraftfelds, das Spieler und Boss beim Kampf zusammenhält
export const HOT = 0, TOXIN = 2, VIOLET = 3, ICE = 4, RED = 5, AMBER = 6;

// share: Anteil am Nachschub ab Welle `from`, wächst je Welle um `grow`
export const TYPES = {
  crawler: { r: 9, hp: 6, speed: 118, pace: 3, dmg: 5, xp: 2, share: 60, from: 1, grow: 0, color: TOXIN, goo: 0, stride: 26 },
  drohne: { r: 10, hp: 12, speed: 150, pace: 4, dmg: 7, xp: 3, share: 12, from: 2, grow: 1, color: AMBER, goo: 2, stride: 12, fly: 14 },
  stalker: { r: 14, hp: 24, speed: 138, pace: 3, dmg: 11, xp: 7, share: 7, from: 1, grow: 1.1, color: RED, goo: 1, stride: 46 },
  panzer: { r: 14, hp: 46, speed: 92, pace: 2.4, dmg: 12, xp: 8, share: 9, from: 5, grow: 2.2, color: HOT, goo: 2, stride: 34 },
  brueter: { r: 26, hp: 95, speed: 56, pace: 1.6, dmg: 18, xp: 20, share: 3, from: 4, grow: 0.35, color: TOXIN, goo: 0, stride: 48, big: true },
  koloss: { r: 28, hp: 190, speed: 50, pace: 1, dmg: 24, xp: 32, share: 2, from: 8, grow: 0.4, color: VIOLET, goo: 1, stride: 52, big: true },
  mech: { r: 44, hp: 620, speed: 78, pace: 1, dmg: 26, xp: 90, color: RED, goo: 2, stride: 90, boss: true },
  queen: { r: 66, hp: 1900, speed: 62, pace: 0.6, dmg: 32, xp: 220, color: VIOLET, goo: 1, stride: 110, boss: true },
};
const HORDE = ['crawler', 'drohne', 'stalker', 'panzer', 'brueter', 'koloss'];
const MINI_NAMES = ['WÄCHTER', 'ZERMALMER', 'HERALD', 'TITAN', 'ÜBERMACHT', 'ABGRUND'];
const QUEEN_NAMES = ['KERNFRESSER', 'ABYSSKRONE', 'LEVIATHAN', 'SUPERNOVA-KERN'];

export const isQueenWave = (w) => w % 10 === 0;
export const isBossWave = (w) => w % 5 === 0;
/** So viele Gegner sollen in Welle w gleichzeitig leben. */
export const crowd = (w) => Math.min(1000, Math.round(24 + 13 * w + 2.4 * w * w));
export const toughness = (w) => 1 + (w - 1) * 0.19 + (w - 1) ** 2 * 0.006;

/** Kernfragmente am Laufende */
export const fragments = (time, kills, level) => Math.round(time / 28 + kills ** 0.7 * 0.12 + level * 0.8);

const newEnemy = () => ({
  id: 0, type: 'crawler', t: TYPES.crawler, x: 0, y: 0, r: 0, kx: 0, ky: 0, hp: 0, maxHp: 0, speed: 0, dmg: 0, xp: 0, face: 0, anim: 0,
  flash: 0, stun: 0, seed: 0, clock: 0, mode: 0, dx: 0, dy: 0, sawAt: 0, laserAt: 0, drops: 0, tier: 0, name: '', attack: 0, alive: false,
});
const newShot = () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 5, dmg: 0, pierce: 0, life: 0, angle: 0, hits: new Int32Array(8), hitCount: 0 });
const newFoeShot = () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 8, dmg: 0, life: 0 });
const newOrb = () => ({ x: 0, y: 0, val: 0, tier: 0, pull: 0, seed: 0 });
const newZone = () => ({ line: false, x: 0, y: 0, r: 0, dx: 0, dy: 0, len: 0, t: 0, dur: 1, dmg: 0, dash: null });

export class World {
  constructor(fx, rnd = Math.random) {
    this.fx = fx;
    this.rnd = rnd;
    this.enemies = new Pool(newEnemy, MAX_ENEMIES + 40);
    this.shots = new Pool(newShot, 260);
    this.foeShots = new Pool(newFoeShot, 220);
    this.orbs = new Pool(newOrb, 520);
    this.zones = new Pool(newZone, 40);
    this.grid = new Grid(48, 72, MAX_ENEMIES + 40);
    this.viewW = 1280; this.viewH = 720;
    this.aimMode = 'auto';
    this.reset(emptyMeta());
  }

  reset(meta) {
    for (const p of [this.enemies, this.shots, this.foeShots, this.orbs, this.zones]) p.clear();
    this.p = applyMeta(basePlayer(), meta);
    this.time = 0; this.kills = 0; this.wave = 1; this.waveLeft = WAVE;
    this.need = this.p.level > 1 ? nextXp(26) : 26;
    this.levelUps = 0; this.over = false;
    this.boss = null; this.cage = { x: 0, y: 0, on: 0 }; this.bossIn = -1; this.bossDone = false; this.minis = 0; this.queens = 0;
    this.shards = 0; this.crystals = 0;
    this.owed = 0; this.rushIn = 12; this.nextId = 1; this.taken = {};
  }

  // ---------- Spawnen ----------
  add(type, x, y) {
    const t = TYPES[type];
    if (!t.boss && this.enemies.n >= MAX_ENEMIES) return null;
    const e = this.enemies.spawn();
    if (!e) return null;
    const w = this.wave, hp = t.hp * toughness(w);
    e.id = this.nextId++; e.type = type; e.t = t; e.x = x; e.y = y; e.r = t.r; e.kx = e.ky = 0;
    e.hp = e.maxHp = hp; e.dmg = t.dmg; e.xp = t.xp;
    e.seed = this.rnd(); e.speed = (t.speed + t.pace * w) * (0.88 + e.seed * 0.24);
    e.face = Math.atan2(this.p.y - y, this.p.x - x); e.anim = this.rnd();
    e.flash = e.stun = 0; e.clock = 1 + this.rnd() * 2.5; e.mode = 0; e.sawAt = e.laserAt = 0; e.drops = 4; e.alive = true;
    return e;
  }
  /** Punkt knapp außerhalb des Bildes */
  edge(margin = 60) {
    const hw = this.viewW / 2 + margin, hh = this.viewH / 2 + margin, k = this.rnd() * (hw + hh) * 4;
    const side = k < hw * 2 ? 0 : k < hw * 4 ? 1 : k < hw * 4 + hh * 2 ? 2 : 3, u = this.rnd() * 2 - 1;
    const x = side < 2 ? u * hw : side === 2 ? -hw : hw, y = side === 0 ? -hh : side === 1 ? hh : u * hh;
    this.ex = this.p.x + x; this.ey = this.p.y + y;
  }
  pick() {
    let sum = 0;
    const share = (k) => { const t = TYPES[k]; return this.wave < t.from ? 0 : t.share + t.grow * (this.wave - t.from); };
    for (const k of HORDE) sum += share(k);
    let roll = this.rnd() * sum;
    for (const k of HORDE) if ((roll -= share(k)) <= 0) return k;
    return 'crawler';
  }
  director(dt) {
    const { wave } = this, calm = this.boss ? 0.4 : 1, goal = crowd(wave) * calm;
    if (this.enemies.n < goal) this.owed += (crowd(wave) / 13) * calm * dt;
    while (this.owed >= 1) {
      this.owed--;
      this.edge();
      this.add(this.pick(), this.ex, this.ey);
    }
    // Schwarmwelle: ein dichter Pulk aus einer Richtung
    this.rushIn -= dt;
    if (this.rushIn <= 0 && !this.boss) {
      this.rushIn = 17 + this.rnd() * 6;
      this.edge(120);
      this.pack(this.ex, this.ey, 8 + wave * 3, 30 + wave * 5);
    }
    // Bosse: Minibosse alle 5, Königinnen alle 10 Wellen. Erst der Alarm, dann der Auftritt.
    if (isBossWave(wave) && !this.bossDone && this.bossIn < 0) {
      this.bossIn = 2.4;
      this.fx.alarm(isQueenWave(wave));
    }
    if (this.bossIn > 0 && (this.bossIn -= dt) <= 0) this.spawnBoss();
    if (isBossWave(wave)) {
      if (this.bossDone && !this.boss) this.nextWave();
    } else if ((this.waveLeft -= dt) <= 0) this.nextWave();
  }
  pack(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * TAU, d = Math.sqrt(this.rnd()) * spread;
      this.add('crawler', x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
  }
  nextWave() {
    this.wave++;
    this.waveLeft = WAVE;
    this.bossDone = false;
    this.bossIn = -1;
    if (!isBossWave(this.wave)) this.fx.wave(this.wave);
  }
  spawnBoss() {
    const queen = isQueenWave(this.wave), tier = queen ? ++this.queens : ++this.minis;
    this.edge(110);
    const e = this.add(queen ? 'queen' : 'mech', this.ex, this.ey);
    this.bossDone = true;
    if (!e) return;
    const names = queen ? QUEEN_NAMES : MINI_NAMES;
    e.tier = tier;
    e.name = names[Math.min(tier, names.length) - 1];
    e.hp = e.maxHp = e.t.hp * (1 + (tier - 1) * 1.1);
    e.dmg = e.t.dmg * (1 + (tier - 1) * 0.12);
    e.xp = e.t.xp * (1 + (tier - 1) * 0.6);
    e.clock = 2; e.attack = 0;
    this.boss = e;
    this.cage.x = this.p.x; this.cage.y = this.p.y;
    this.fx.boss(e);
  }

  // ---------- Schaden ----------
  hit(e, dmg, kx = 0, ky = 0) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.flash = 0.09;
    if (!e.t.boss) { e.kx += kx; e.ky += ky; }
    if (e.hp <= 0) this.kill(e);
    else this.fx.hit(e);
  }
  kill(e, eaten = false) {
    e.alive = false;
    e.hp = 0;
    this.kills++;
    const { p } = this;
    if (eaten) p.absorbed++;
    if (p.emp.owned) p.emp.charge = Math.min(p.emp.need, p.emp.charge + (eaten ? 1 : 0.12));
    if (e.t.boss) {
      for (let i = 0; i < 14; i++) this.orb(e.x + (this.rnd() - 0.5) * 130, e.y + (this.rnd() - 0.5) * 100, Math.ceil(e.xp / 14));
      const queen = e.type === 'queen', gain = (queen ? 1 : 2) + Math.floor(e.tier / 2);
      if (queen) this.crystals += gain; else this.shards += gain;
      this.boss = null;
      this.zones.clear();
      this.foeShots.clear();
      this.fx.bossDown(e, gain, queen);
    } else {
      this.orb(e.x, e.y, e.xp);
      if (eaten) this.fx.eaten(e); else this.fx.death(e);
      if (e.type === 'brueter') this.pack(e.x, e.y, 4, 26);
    }
  }
  /** contact: Dauerschaden durch Berührung, sonst ein einzelner Treffer mit kurzer Schonzeit danach */
  hurt(dmg, contact = false) {
    const { p } = this, s = p.shield;
    if (!contact) {
      if (p.safe > 0) return;
      p.safe = 0.3;
    }
    s.wait = s.recharge;
    if (s.hp > 0) {
      const taken = Math.min(s.hp, dmg);
      s.hp -= taken;
      dmg -= taken;
      if (s.hp <= 0) this.fx.shieldBreak(p);
    }
    if (dmg <= 0) return;
    p.hp -= dmg;
    this.fx.hurt(p, contact);
    if (p.hp > 0) return;
    if (p.revive && !p.revived) {
      p.revived = true;
      p.hp = 1;
      p.safe = 1.5;
      for (const e of this.near(p.x, p.y, 230)) if (!e.t.boss) this.hit(e, 40, (e.x - p.x) * 4, (e.y - p.y) * 4);
      this.fx.revive(p);
    } else {
      p.hp = 0;
      this.over = true;
      this.fx.playerDown(p);
    }
  }
  orb(x, y, val) {
    const o = this.orbs.spawn();
    if (!o) { // voll: Wert auf einen vorhandenen Kern legen, es geht nichts verloren
      const q = this.orbs.items[Math.floor(this.rnd() * this.orbs.n)];
      q.val += val;
      q.tier = q.val >= 12 ? 2 : q.val >= 4 ? 1 : 0;
      return;
    }
    o.x = x; o.y = y; o.val = val; o.pull = 0; o.seed = this.rnd();
    o.tier = val >= 12 ? 2 : val >= 4 ? 1 : 0;
  }
  foeShot(x, y, angle, speed, dmg, r = 8) {
    const s = this.foeShots.spawn();
    if (!s) return;
    s.x = x; s.y = y; s.vx = Math.cos(angle) * speed; s.vy = Math.sin(angle) * speed; s.dmg = dmg; s.r = r; s.life = 6;
  }
  circle(x, y, r, dur, dmg) {
    const z = this.zones.spawn();
    if (!z) return;
    z.line = false; z.x = x; z.y = y; z.r = r; z.t = 0; z.dur = dur; z.dmg = dmg; z.dash = null;
  }
  lane(x, y, angle, len, r, dur, dmg, dash = null) {
    const z = this.zones.spawn();
    if (!z) return;
    z.line = true; z.x = x; z.y = y; z.dx = Math.cos(angle); z.dy = Math.sin(angle); z.len = len; z.r = r; z.t = 0; z.dur = dur; z.dmg = dmg; z.dash = dash;
  }
  /** Lebende Gegner, die den Kreis berühren. Die Liste gilt nur bis zum nächsten Aufruf. */
  near(x, y, r) { return this.grid.query(x, y, r); }
  /** Grenze, bis zu der Gegner eingesogen statt bekämpft werden */
  get appetite() { return this.p.level * 6 * this.p.crush; }
  get reach() { return (90 + this.p.level * 9) * this.p.gravity; }

  // ---------- Ablauf ----------
  update(dt, input) {
    if (this.over) return;
    this.time += dt;
    const { p } = this;
    p.safe -= dt;
    p.hurt = Math.max(0, p.hurt - dt * 3);
    if (p.regen) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
    const len = Math.hypot(input.x, input.y), k = len > 1 ? 1 / len : 1, ease = 1 - Math.exp(-dt * 13);
    p.vx += (input.x * k * p.speed - p.vx) * ease;
    p.vy += (input.y * k * p.speed - p.vy) * ease;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Ohne Kraftfeld könnte man vor jedem Boss endlos davonlaufen.
    const c = this.cage;
    c.on = Math.max(0, Math.min(1, c.on + (this.boss ? dt : -dt) * 1.6));
    if (this.boss) {
      const cx = p.x - c.x, cy = p.y - c.y, out = Math.hypot(cx, cy), max = CAGE - p.r;
      if (out > max) { p.x = c.x + (cx / out) * max; p.y = c.y + (cy / out) * max; }
    }
    if (this.aimMode === 'manual' && (input.aimX || input.aimY)) { p.aimX = input.aimX; p.aimY = input.aimY; }
    const s = p.shield;
    if (s.owned && s.hp < s.max && (s.wait -= dt) <= 0) { s.hp = Math.min(s.max, s.hp + s.max * dt * 0.8); }

    this.director(dt);
    this.grid.build(this.enemies, p.x, p.y);
    this.grid.separate(dt);
    this.moveEnemies(dt);
    if (this.over) return;
    updateWeapons(this, dt, input);
    this.moveShots(dt);
    this.moveFoeShots(dt);
    this.resolveZones(dt);
    this.moveOrbs(dt);
    for (let i = this.enemies.n - 1; i >= 0; i--) if (!this.enemies.items[i].alive) this.enemies.free(i);
    while (p.xp >= this.need) {
      p.xp -= this.need;
      p.level++;
      this.need = nextXp(this.need);
      this.levelUps++;
    }
  }

  moveEnemies(dt) {
    const { p, appetite, reach } = this, { items } = this.enemies, n = this.enemies.n;
    const far = Math.hypot(this.viewW, this.viewH) / 2 + 420;
    const fade = Math.pow(0.02, dt);
    let contact = 0;
    p.r = 13 + Math.min(5, p.level * 0.25);
    for (let i = 0; i < n; i++) {
      const e = items[i];
      if (!e.alive) continue;
      if (e.flash > 0) e.flash -= dt;
      let dx = p.x - e.x, dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d; dy /= d;
      if (d > far && !e.t.boss) { // abgehängt: vor dem Spieler wieder einsetzen
        this.edge(70);
        e.x = this.ex; e.y = this.ey;
        continue;
      }
      e.x += e.kx * dt; e.y += e.ky * dt;
      e.kx *= fade; e.ky *= fade;
      if (e.stun > 0) { e.stun -= dt; if (!e.t.boss) continue; }

      const ox = e.x, oy = e.y;
      if (e.t.boss) this.moveBoss(e, dt, dx, dy, d);
      else {
        let sx = dx, sy = dy, v = e.speed;
        if (e.type === 'stalker') {
          e.clock -= dt;
          if (e.mode === 1) { sx = e.dx; sy = e.dy; v *= 2.7; if (e.clock <= 0) { e.mode = 0; e.clock = 2 + e.seed * 2; } }
          else if (e.mode === 2) { v = 0; if (e.clock <= 0) { e.mode = 1; e.clock = 0.5; e.dx = dx; e.dy = dy; } }
          else if (d < 420) { // einkreisen: jeder hat seinen festen Platz im Ring um den Spieler
            const a = e.id * 2.39996 + this.time * 0.25, tx = p.x + Math.cos(a) * 165 - e.x, ty = p.y + Math.sin(a) * 165 - e.y, td = Math.hypot(tx, ty) || 1;
            sx = tx / td; sy = ty / td; v *= Math.min(1.25, td / 40);
            if (e.clock <= 0 && d < 230) { e.mode = 2; e.clock = 0.32; }
          }
        } else if (e.type === 'drohne') {
          const w = Math.sin(this.time * 3.2 + e.seed * 20) * 0.75;
          sx = dx - dy * w; sy = dy + dx * w;
        } else if (e.type === 'brueter') {
          if (d < 620 && e.drops > 0 && (e.clock -= dt) <= 0) { e.clock = 5; e.drops--; this.pack(e.x, e.y, 3, 30); this.fx.brood(e); }
        } else if (e.type === 'koloss') {
          e.clock -= dt;
          if (e.mode === 2) {
            v = 0;
            if (e.clock <= 0) {
              e.mode = 0; e.clock = 3.4;
              const a = Math.atan2(dy, dx);
              for (let k = -1; k <= 1; k++) this.foeShot(e.x + dx * 34, e.y + dy * 34, a + k * 0.24, 205, 13);
              this.fx.foeFire(e);
            }
          } else if (d < 360) { v *= 0.25; if (e.clock <= 0) { e.mode = 2; e.clock = 0.7; } }
        }
        e.x += sx * v * dt; e.y += sy * v * dt;
        if (e.maxHp <= appetite && d < reach) {
          const pull = (1 - d / reach) * 260 * dt;
          e.x += dx * pull; e.y += dy * pull;
          if (d < p.r + e.r + 4) { this.kill(e, true); continue; }
        }
        if (v > 0) this.turn(e, sx, sy, dt); else this.turn(e, dx, dy, dt);
      }
      e.anim = (e.anim + (e.t.fly ? dt * 9 : Math.hypot(e.x - ox, e.y - oy) / e.t.stride + dt * 0.12)) % 1;
      if (d < e.r + p.r && e.maxHp > (e.t.boss ? -1 : appetite)) contact += e.dmg * (e.mode === 1 && !e.t.boss ? 2 : 1);
    }
    // Viele Gegner zugleich tun weh, sollen aber nicht in einem Augenblick töten
    if (contact) this.hurt((contact > 45 ? 45 + (contact - 45) * 0.35 : contact) * dt, true);
  }
  turn(e, dx, dy, dt) {
    let a = Math.atan2(dy, dx) - e.face;
    a -= Math.round(a / TAU) * TAU;
    e.face += a * Math.min(1, dt * (e.t.boss ? 3 : 9));
  }

  moveBoss(e, dt, dx, dy, d) {
    const queen = e.type === 'queen', rage = e.hp < e.maxHp * 0.4 ? 0.7 : 1, { p } = this;
    e.clock -= dt;
    if (e.mode === 1) { // Sturmangriff
      e.x += e.dx * 880 * dt; e.y += e.dy * 880 * dt;
      this.turn(e, e.dx, e.dy, dt * 3);
      if (d < e.r + p.r + 8) this.hurt(e.dmg);
      if (e.clock <= 0) { e.mode = 0; e.clock = 1.7 * rage; this.fx.slam(e.x, e.y, 90); }
      return;
    }
    if (e.mode === 2) { // holt aus
      this.turn(e, dx, dy, dt * 0.4);
      if (e.clock <= 0) { e.mode = 0; e.clock = 1.8 * rage; }
      return;
    }
    const v = e.speed * (d > Math.min(this.viewW, this.viewH) * 0.6 ? 2.6 : 1) * (d < e.r + 30 ? 0.2 : 1);
    e.x += dx * v * dt; e.y += dy * v * dt;
    this.turn(e, dx, dy, dt);
    if (e.clock > 0 || d > 760) return;

    const a = Math.atan2(dy, dx), kind = e.attack++ % 4;
    e.mode = 2;
    if (queen) {
      if (kind === 0) { // Kugelkranz mit wandernder Lücke
        e.clock = 0.9;
        const n = 22 + e.tier * 3, gap = Math.floor(this.rnd() * n);
        for (let i = 0; i < n; i++) if ((i - gap + n) % n > 2) this.foeShot(e.x, e.y, (i / n) * TAU, 170, e.dmg * 0.55, 9);
        this.fx.foeFire(e);
      } else if (kind === 1) { // Säureregen auf und um den Spieler
        e.clock = 1.3;
        this.circle(p.x, p.y, 105, 1.15, e.dmg * 1.1);
        for (let i = 0; i < 4 + e.tier; i++) { const b = this.rnd() * TAU, q = 150 + this.rnd() * 190; this.circle(p.x + Math.cos(b) * q, p.y + Math.sin(b) * q, 78, 1.15 + i * 0.12, e.dmg); }
        this.fx.telegraph(e);
      } else if (kind === 2) { // Brut
        e.clock = 0.8;
        for (let i = 0; i < 3; i++) this.pack(e.x + Math.cos(a + (i - 1) * 1.3) * 90, e.y + Math.sin(a + (i - 1) * 1.3) * 90, 7 + e.tier, 40);
        this.fx.brood(e);
      } else { // Strahlenfächer
        e.clock = 1.35;
        for (let i = -1; i <= 1; i++) this.lane(e.x, e.y, a + i * 0.42, 780, 30, 1.2, e.dmg * 1.2);
        this.fx.telegraph(e);
      }
    } else if (kind === 0 || kind === 2) { // Salve
      e.clock = 0.55;
      const n = 5 + Math.min(4, e.tier);
      for (let i = 0; i < n; i++) this.foeShot(e.x + dx * 50, e.y + dy * 50, a + (i - (n - 1) / 2) * 0.2, 250, e.dmg * 0.5);
      this.fx.foeFire(e);
    } else if (kind === 1) { // Sturmangriff mit Bahn am Boden
      e.clock = 0.95;
      this.lane(e.x, e.y, a, 660, e.r, 0.9, 0, e);
      this.fx.telegraph(e);
    } else { // Mörser
      e.clock = 1.1;
      for (let i = 0; i < 3 + e.tier; i++) {
        const b = this.rnd() * TAU, q = i ? 90 + this.rnd() * 130 : 0;
        this.circle(p.x + p.vx * 0.4 + Math.cos(b) * q, p.y + p.vy * 0.4 + Math.sin(b) * q, 72, 1.05 + i * 0.14, e.dmg);
      }
      this.fx.telegraph(e);
    }
  }

  resolveZones(dt) {
    const { p } = this;
    for (let i = this.zones.n - 1; i >= 0; i--) {
      const z = this.zones.items[i];
      if ((z.t += dt) < z.dur) continue;
      const { line, x, y, r, dx, dy, len, dmg, dash } = z;
      this.zones.free(i);
      if (dash) {
        if (dash.alive) { dash.mode = 1; dash.clock = len / 880; dash.dx = dx; dash.dy = dy; this.fx.dash(dash); }
        continue;
      }
      let gone;
      if (line) {
        const along = Math.max(0, Math.min(len, (p.x - x) * dx + (p.y - y) * dy));
        gone = Math.hypot(p.x - x - dx * along, p.y - y - dy * along);
        this.fx.beam(x, y, dx, dy, len, r);
      } else {
        gone = Math.hypot(p.x - x, p.y - y);
        this.fx.blast(x, y, r);
      }
      if (gone < r + p.r * 0.5) this.hurt(dmg);
      if (this.over) return;
    }
  }

  moveShots(dt) {
    const { shots } = this;
    for (let i = shots.n - 1; i >= 0; i--) {
      const s = shots.items[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      let gone = (s.life -= dt) <= 0;
      if (!gone) for (const e of this.near(s.x, s.y, s.r)) {
        if (!e.alive) continue;
        let old = false;
        for (let k = 0; k < s.hitCount; k++) if (s.hits[k] === e.id) { old = true; break; }
        if (old) continue;
        this.fx.impact(s.x, s.y, e);
        this.hit(e, s.dmg, s.vx * 0.12, s.vy * 0.12);
        s.hits[s.hitCount++] = e.id;
        if (s.hitCount > s.pierce) { gone = true; break; }
      }
      if (gone) shots.free(i);
    }
  }
  moveFoeShots(dt) {
    const { p, foeShots } = this;
    for (let i = foeShots.n - 1; i >= 0; i--) {
      const s = foeShots.items[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      const reached = (p.x - s.x) ** 2 + (p.y - s.y) ** 2 < (p.r + s.r * 0.7) ** 2;
      if (reached) { this.fx.shotLands(s); this.hurt(s.dmg); }
      if (reached || (s.life -= dt) <= 0) foeShots.free(i);
      if (this.over) return;
    }
  }
  moveOrbs(dt) {
    const { p, orbs } = this;
    for (let i = orbs.n - 1; i >= 0; i--) {
      const o = orbs.items[i], dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy) || 1;
      if (o.pull || d < p.pickup) {
        o.pull = Math.min(900, o.pull + 1300 * dt + 6);
        const step = Math.min(d, o.pull * dt);
        o.x += (dx / d) * step; o.y += (dy / d) * step;
      }
      if (d < p.r + 14) { p.xp += o.val; this.fx.pickup(o); orbs.free(i); }
    }
  }
}
