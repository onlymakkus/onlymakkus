// Die Spielwelt: Spieler, Schwarm, Geschosse, Beute und Schaden. Ohne DOM und ohne
// Zeichnen, damit sie sich in Node testen lässt. Effekte meldet sie an `fx`.
import { TYPES, MAX_ENEMIES, CAGE, SCALE, AI, ELITE, BOSS, PLAYER, SKILLS, HEADSTART, isQueenWave } from './balance.js';
import { Pool, Grid } from './pool.js';
import { newFlow, updateWaves, strength, bounty } from './waves.js';
import { think, shielded, DASH } from './enemies.js';
import { updateWeapons, newArms } from './weapons.js';
import { updateSkills, newSkills } from './skills.js';
import { refresh } from './upgrades.js';
import { emptyLab, labMods } from './meta.js';

const TAU = Math.PI * 2;
const MINI_NAMES = ['WÄCHTER', 'ZERMALMER', 'HERALD', 'TITAN', 'ÜBERMACHT', 'ABGRUND'];
const QUEEN_NAMES = ['KERNFRESSER', 'ABYSSKRONE', 'LEVIATHAN', 'SUPERNOVA-KERN'];

const newEnemy = () => ({
  id: 0, type: 'crawler', t: TYPES.crawler, x: 0, y: 0, r: 0, kx: 0, ky: 0, hp: 0, maxHp: 0, shield: 0, maxShield: 0, speed: 0, dmg: 0, power: 1, xp: 0, face: 0, anim: 0,
  flash: 0, stun: 0, chill: 0, chillFor: 0, seed: 0, clock: 0, mode: 0, dx: 0, dy: 0, sawAt: 0, chainAt: 0, drops: 0, elite: false, tier: 0, phase: 0, guard: 0, name: '', attack: 0, rank: 0, shown: 0, shownAt: 0, alive: false,
});
const newShot = () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 5, dmg: 0, pierce: 0, blast: 0, look: 0, life: 0, angle: 0, hits: new Int32Array(24), hitCount: 0 });
const newFoeShot = () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 8, dmg: 0, life: 0 });
const newOrb = () => ({ x: 0, y: 0, val: 0, tier: 0, pull: 0, seed: 0, coin: false });
const newZone = () => ({ line: false, x: 0, y: 0, r: 0, inner: 0, dx: 0, dy: 0, len: 0, t: 0, dur: 1, dmg: 0, dash: null });
const newBlast = () => ({ x: 0, y: 0, r: 0, dmg: 0, look: '' });

export class World {
  constructor(fx, rnd = Math.random) {
    this.fx = fx;
    this.rnd = rnd;
    this.enemies = new Pool(newEnemy, MAX_ENEMIES + 40);
    this.shots = new Pool(newShot, 280);
    this.foeShots = new Pool(newFoeShot, 220);
    this.orbs = new Pool(newOrb, 520);
    this.zones = new Pool(newZone, 60);
    this.blasts = new Pool(newBlast, 80);
    this.grid = new Grid(48, 72, MAX_ENEMIES + 40);
    this.viewW = 1280; this.viewH = 720;
    this.aimMode = 'auto';
    this.reset();
  }

  reset(lab = emptyLab()) {
    for (const p of [this.enemies, this.shots, this.foeShots, this.orbs, this.zones, this.blasts]) p.clear();
    const mods = labMods(lab);
    mods.crit = PLAYER.crit + mods.bonusCrit;
    this.p = {
      x: 0, y: 0, vx: 0, vy: 0, r: 14, face: Math.PI / 2, aimX: 0, aimY: 1, hp: 0, maxHp: 0, xp: 0, level: 1, safe: 0, hurt: 0,
      lab: mods, weapons: { [lab.start]: 1 }, evolved: {}, modules: {}, arms: newArms(), skills: newSkills(), shield: { hp: 0, max: 0 },
    };
    refresh(this.p);
    this.time = 0; this.kills = 0; this.wave = 0; this.splinters = 0; this.carry = 0;
    this.need = PLAYER.xp0;
    this.levelUps = (lab.tracks.luck || 0) >= HEADSTART ? 1 : 0;
    this.over = false;
    this.boss = null; this.cage = { x: 0, y: 0, on: 0 }; this.minis = 0; this.queens = 0;
    this.nextId = 1;
    this.flow = newFlow();
    this.tally = { wave: 0, elites: 0, bosses: 0, queens: 0, overloads: 0, evolutions: 0 };
  }

  // ---------- Spawnen ----------
  add(type, x, y, elite = false) {
    const t = TYPES[type];
    if (!t.boss && this.enemies.n >= MAX_ENEMIES) return null;
    const e = this.enemies.spawn();
    if (!e) return null;
    const w = this.wave, s = strength(this);
    e.id = this.nextId++; e.type = type; e.t = t; e.x = x; e.y = y; e.kx = e.ky = 0; e.elite = elite;
    e.r = t.r * (elite ? ELITE.size : 1);
    e.hp = e.maxHp = t.hp * SCALE.hp(w) * s * (elite ? ELITE.hp : 1);
    e.shield = e.maxShield = elite ? e.maxHp * ELITE.shield : 0;
    e.power = SCALE.dmg(w) * s * (elite ? ELITE.dmg : 1); e.dmg = t.dmg * e.power; e.xp = t.xp * (elite ? ELITE.xp : 1);
    e.seed = this.rnd(); e.speed = t.speed * SCALE.speed(w) * this.p.mods.haste * (elite ? ELITE.speed : 1) * (0.88 + e.seed * 0.24);
    e.face = Math.atan2(this.p.y - y, this.p.x - x); e.anim = this.rnd();
    e.flash = e.stun = e.chill = e.chillFor = e.guard = e.phase = 0; e.clock = 0.4 + this.rnd() * 1.6; e.mode = 0; e.sawAt = e.chainAt = 0; e.drops = 4; e.shown = 0; e.shownAt = 0; e.alive = true;
    return e;
  }
  /** Punkt knapp außerhalb des Bildes, in Richtung a oder irgendwo */
  edge(margin = 60, a = this.rnd() * TAU) {
    const hw = this.viewW / 2 + margin, hh = this.viewH / 2 + margin, c = Math.cos(a), s = Math.sin(a);
    const k = Math.min(hw / Math.abs(c || 1e-6), hh / Math.abs(s || 1e-6));
    this.ex = this.p.x + c * k; this.ey = this.p.y + s * k;
  }
  pack(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * TAU, d = Math.sqrt(this.rnd()) * spread;
      this.add('crawler', x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
  }
  spawnBoss() {
    const queen = isQueenWave(this.wave), tier = queen ? ++this.queens : ++this.minis;
    this.edge(110);
    const e = this.add(queen ? 'queen' : 'mech', this.ex, this.ey);
    if (!e) return;
    const names = queen ? QUEEN_NAMES : MINI_NAMES, s = strength(this);
    e.tier = tier;
    e.name = names[Math.min(tier, names.length) - 1];
    e.hp = e.maxHp = e.t.hp * BOSS.hp(tier) * s;
    e.dmg = e.t.dmg * BOSS.dmg(tier) * s;
    e.xp = e.t.xp * tier;
    e.clock = 1.6; e.attack = 0;
    this.boss = e;
    this.cage.x = this.p.x; this.cage.y = this.p.y;
    this.fx.boss(e);
  }

  // ---------- Schaden ----------
  /** kind: 'shot', 'rail', 'saw', 'chain', 'area' oder 'cold' */
  hit(e, dmg, kind, kx = 0, ky = 0) {
    if (!e.alive) return;
    const { mods } = this.p, crit = kind !== 'cold' && this.rnd() < mods.crit;
    if (crit) dmg *= mods.critDmg;
    let blocked = false;
    if (e.guard > 0) { dmg *= 0.15; blocked = true; }
    if (e.type === 'koloss') {
      if (kind === 'shot' || kind === 'rail') { if (shielded(this, e)) { dmg *= kind === 'shot' ? AI.shield.front : AI.shield.rail; blocked = true; } } else if (kind !== 'cold') dmg *= AI.shield.weak;
    }
    e.flash = blocked ? 0.03 : 0.09;
    if (!e.t.boss) { const k = e.elite || e.t.big ? 0.35 : 1; e.kx += kx * k; e.ky += ky * k; }
    if (e.shield > 0) {
      e.shield -= dmg;
      this.fx.hit(e, dmg, crit, true);
      if (e.shield <= 0) { e.shield = 0; this.fx.shieldDown(e); }
      return;
    }
    e.hp -= dmg;
    this.fx.hit(e, dmg, crit, blocked);
    if (e.hp <= 0) this.kill(e);
  }
  kill(e, eaten = false) {
    if (!e.alive) return;
    e.alive = false;
    e.hp = 0;
    this.kills++;
    const { p } = this, v = p.mods.vampire;
    if (v && this.kills % v === 0) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.01);
    if (e.t.boss) { this.bossDown(e); return; }
    this.orb(e.x, e.y, e.xp);
    if (e.elite) {
      this.tally.elites++;
      this.drop(e.x, e.y, ELITE.splinters + Math.floor(this.wave / 5), 50);
      this.fx.eliteDown(e);
    } else if (this.rnd() < e.t.drop * p.mods.drop) this.drop(e.x, e.y, 1);
    if (eaten) { this.fx.eaten(e); return; }
    this.fx.death(e);
    if (e.type === 'brueter') this.pack(e.x, e.y, 5, 28);
    // Eine abgefangene Kamikaze-Drohne reißt ihre Nachbarn mit.
    if (e.type === 'sprinter') this.blast(e.x, e.y, AI.sprinter.blast, 24 * SCALE.hp(this.wave), 'fuse');
  }
  bossDown(e) {
    const queen = e.type === 'queen';
    this.tally.bosses++;
    if (queen) this.tally.queens++;
    for (let i = 0; i < 14; i++) this.orb(e.x + (this.rnd() - 0.5) * 130, e.y + (this.rnd() - 0.5) * 100, Math.ceil(e.xp / 14));
    const before = this.carry, gain = Math.floor(BOSS.splinters(this.wave) * bounty(this) + before);
    this.drop(e.x, e.y, BOSS.splinters(this.wave), 90);
    for (let i = 0; i < this.orbs.n; i++) this.orbs.items[i].pull = Math.max(1, this.orbs.items[i].pull);
    this.boss = null;
    this.zones.clear();
    this.foeShots.clear();
    this.fx.bossDown(e, gain);
  }
  /** Die Kamikaze-Drohne ist angekommen. */
  detonate(e) {
    e.alive = false;
    const c = AI.sprinter, { p } = this;
    if (Math.hypot(p.x - e.x, p.y - e.y) < c.blast + p.r * 0.5) this.hurt(c.dmg * e.power);
    this.fx.kamikaze(e, c.blast);
  }
  /** Explosion des Spielers. Sie wird gesammelt und erst nach den Waffen ausgewertet. */
  blast(x, y, r, dmg, look) {
    const b = this.blasts.spawn();
    if (!b) return;
    b.x = x; b.y = y; b.r = r; b.dmg = dmg; b.look = look;
  }
  resolveBlasts() {
    for (let i = 0; i < this.blasts.n; i++) { // neue Explosionen hängen sich hinten an
      const { x, y, r, dmg, look } = this.blasts.items[i];
      this.fx.burst(x, y, r, look);
      for (const e of this.near(x, y, r)) this.hit(e, dmg, 'area', Math.sign(e.x - x) * 60, Math.sign(e.y - y) * 60);
    }
    this.blasts.clear();
  }
  /** contact: Dauerschaden durch Berührung, sonst ein einzelner Treffer mit kurzer Schonzeit danach */
  hurt(dmg, contact = false) {
    const { p } = this, s = p.shield;
    if (this.over) return;
    if (!contact) {
      if (p.safe > 0) return;
      p.safe = PLAYER.safe;
    }
    dmg *= p.mods.armor;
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
    p.hp = 0;
    this.over = true;
    this.fx.playerDown(p);
  }

  // ---------- Beute ----------
  orb(x, y, val, coin = false) {
    const o = this.orbs.spawn();
    if (!o) { // voll: Wert auf einen vorhandenen Kern gleicher Art legen, es geht nichts verloren
      if (coin) { this.splinters += val; return; }
      const start = Math.floor(this.rnd() * this.orbs.n);
      for (let i = 0; i < this.orbs.n; i++) {
        const q = this.orbs.items[(start + i) % this.orbs.n];
        if (!q.coin) { q.val += val; q.tier = tierOf(q.val); return; }
      }
      return;
    }
    o.x = x; o.y = y; o.val = val; o.pull = 0; o.seed = this.rnd(); o.coin = coin;
    o.tier = coin ? 3 : tierOf(val);
  }
  /** Kern-Splitter. Bruchteile aus der Überladung werden angespart. */
  drop(x, y, n, spread = 0) {
    this.carry += n * bounty(this);
    let whole = Math.floor(this.carry + 1e-9);
    this.carry -= whole;
    const pieces = Math.min(whole, 14);
    for (let i = pieces; i > 0; i--) {
      const part = Math.ceil(whole / i);
      whole -= part;
      this.orb(x + (this.rnd() - 0.5) * spread, y + (this.rnd() - 0.5) * spread, part, true);
    }
  }
  foeShot(x, y, angle, speed, dmg, r = 8) {
    const s = this.foeShots.spawn();
    if (!s) return;
    s.x = x; s.y = y; s.vx = Math.cos(angle) * speed; s.vy = Math.sin(angle) * speed; s.dmg = dmg; s.r = r; s.life = 5;
  }
  /** Bodenkreis, mit inner > 0 ein Ring. delay: so viel später erscheint er. */
  circle(x, y, r, dur, dmg, { inner = 0, delay = 0 } = {}) {
    const z = this.zones.spawn();
    if (!z) return;
    z.line = false; z.x = x; z.y = y; z.r = r; z.inner = inner; z.t = -delay; z.dur = dur; z.dmg = dmg; z.dash = null;
  }
  lane(x, y, angle, len, r, dur, dmg, dash = null) {
    const z = this.zones.spawn();
    if (!z) return;
    z.line = true; z.x = x; z.y = y; z.dx = Math.cos(angle); z.dy = Math.sin(angle); z.len = len; z.r = r; z.inner = 0; z.t = 0; z.dur = dur; z.dmg = dmg; z.dash = dash;
  }
  dropZones() { this.zones.clear(); }
  /** Lebende Gegner, die den Kreis berühren. Die Liste gilt nur bis zum nächsten Aufruf. */
  near(x, y, r) { return this.grid.query(x, y, r); }

  // ---------- Ablauf ----------
  update(dt, input) {
    if (this.over) return;
    this.time += dt;
    const { p } = this;
    p.safe -= dt;
    p.hurt = Math.max(0, p.hurt - dt * 3);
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

    updateWaves(this, dt);
    updateSkills(this, dt);
    this.grid.build(this.enemies, p.x, p.y);
    this.grid.separate(dt);
    this.moveEnemies(dt);
    if (this.over) return;
    updateWeapons(this, dt);
    this.moveShots(dt);
    this.resolveBlasts();
    this.moveFoeShots(dt);
    this.resolveZones(dt);
    this.moveOrbs(dt);
    for (let i = this.enemies.n - 1; i >= 0; i--) if (!this.enemies.items[i].alive) this.enemies.free(i);
    while (p.xp >= this.need) {
      p.xp -= this.need;
      p.level++;
      this.need = PLAYER.nextXp(this.need);
      this.levelUps++;
    }
  }

  moveEnemies(dt) {
    const { p } = this, { items } = this.enemies, n = this.enemies.n, { sog } = p.mods;
    const far = Math.hypot(this.viewW, this.viewH) / 2 + 380, fade = Math.pow(0.02, dt), field = p.skills.stasis.on > 0 ? SKILLS.stasis.radius : 0;
    let contact = 0;
    for (let i = 0; i < n; i++) {
      const e = items[i];
      if (!e.alive) continue;
      if (e.flash > 0) e.flash -= dt;
      let dx = p.x - e.x, dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d; dy /= d;
      if (d > far && !e.t.boss) { // abgehängt: vor dem Spieler wieder einsetzen
        this.edge(70, Math.hypot(p.vx, p.vy) > 40 ? Math.atan2(p.vy, p.vx) + (this.rnd() - 0.5) * 2 : undefined);
        e.x = this.ex; e.y = this.ey; e.mode = 0;
        continue;
      }
      e.x += e.kx * dt; e.y += e.ky * dt;
      e.kx *= fade; e.ky *= fade;
      if (e.chillFor > 0) { e.chillFor -= dt; if (e.chillFor <= 0) e.chill = 0; }
      if (e.stun > 0) { e.stun -= dt; continue; }
      let slow = e.chill;
      if (field && d < field) slow = Math.max(slow, SKILLS.stasis.slow);
      if (e.t.boss) slow *= 0.4; else if (e.elite) slow *= 0.75;

      const ox = e.x, oy = e.y;
      if (sog && e.type === 'crawler' && !e.elite && e.maxHp <= sog && d < 150) {
        const pull = (1 - d / 150) * 260 * dt;
        e.x += dx * pull; e.y += dy * pull;
        if (d < p.r + e.r + 4) { this.kill(e, true); continue; }
      }
      think(this, e, dt * (1 - slow), dx, dy, d);
      if (this.over) return;
      if (!e.alive) continue;
      e.anim = (e.anim + (e.t.fly ? dt * 9 : Math.hypot(e.x - ox, e.y - oy) / e.t.stride + dt * 0.12)) % 1;
      if (d < e.r + p.r) contact += e.dmg * (e.mode === DASH && !e.t.boss ? 2 : 1);
    }
    // Viele Gegner zugleich tun weh, sollen aber nicht in einem Augenblick töten
    if (contact) this.hurt((contact > 60 ? 60 + (contact - 60) * 0.35 : contact) * dt, true);
  }

  resolveZones(dt) {
    const { p } = this;
    for (let i = this.zones.n - 1; i >= 0; i--) {
      const z = this.zones.items[i];
      if ((z.t += dt) < z.dur) continue;
      const { line, x, y, r, inner, dx, dy, len, dmg, dash } = z;
      this.zones.free(i);
      if (dash) {
        if (dash.alive) { dash.mode = DASH; dash.clock = len / 880; dash.dx = dx; dash.dy = dy; this.fx.dash(dash); }
        continue;
      }
      let gone;
      if (line) {
        const along = Math.max(0, Math.min(len, (p.x - x) * dx + (p.y - y) * dy));
        gone = Math.hypot(p.x - x - dx * along, p.y - y - dy * along);
        this.fx.beam(x, y, dx, dy, len, r);
      } else {
        gone = Math.hypot(p.x - x, p.y - y);
        if (inner) this.fx.shock(x, y, r); else this.fx.blast(x, y, r);
      }
      if (gone < r + p.r * 0.5 && gone > inner - p.r * 0.5) this.hurt(dmg);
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
        this.fx.impact(s.x, s.y, s.look);
        this.hit(e, s.dmg, 'shot', s.vx * 0.12, s.vy * 0.12);
        if (s.blast) this.blast(s.x, s.y, s.blast, s.dmg * 0.8, 'nova');
        s.hits[s.hitCount++] = e.id;
        if (s.hitCount > s.pierce || s.hitCount >= s.hits.length) { gone = true; break; }
      }
      if (gone) shots.free(i);
    }
  }
  moveFoeShots(dt) {
    const { p, foeShots } = this, field = p.skills.stasis.on > 0 ? SKILLS.stasis.radius ** 2 : 0;
    for (let i = foeShots.n - 1; i >= 0; i--) {
      const s = foeShots.items[i], d2 = (p.x - s.x) ** 2 + (p.y - s.y) ** 2, k = d2 < field ? 1 - SKILLS.stasis.slow : 1;
      s.x += s.vx * dt * k; s.y += s.vy * dt * k;
      const reached = d2 < (p.r + s.r * 0.7) ** 2;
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
      if (d >= p.r + 14) continue;
      if (o.coin) this.splinters += o.val; else p.xp += o.val * p.mods.xp;
      this.fx.pickup(o);
      orbs.free(i);
    }
  }
}
const tierOf = (val) => (val >= 12 ? 2 : val >= 4 ? 1 : 0);
