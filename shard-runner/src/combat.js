// Kampfregeln: Wächter, Boss, Warnzonen, Wellen, Strahlen, Projektile. Kennt kein DOM und kein Bild,
// meldet alles über `events`. So kann `npm test` ganze Kämpfe ohne Browser durchspielen.
//
// Boden ist die Ebene x/z. Winkel 0 zeigt nach +z, also dir = (sin a, cos a).

/** Alle Werte des Wächters an einem Ort */
export const TUNING = {
  arena: 21,
  hp: 100, energy: 100, energyStart: 50,
  speed: 7.8, accel: 16,
  dashes: 3, dashRefill: 0.95, dashTime: 0.3, dashSpeed: 25, dashSafe: 0.27, perfect: 0.2, perfectRest: 0.9,
  parryFrom: 0.02, parryTo: 0.24, parryTime: 0.44,
  slash: [
    { time: 0.36, hit: 0.11, dmg: 11, energy: 6 },
    { time: 0.36, hit: 0.11, dmg: 13, energy: 6 },
    { time: 0.58, hit: 0.22, dmg: 27, energy: 13, heavy: true },
  ],
  reach: 2.9, arc: 1.35, comboWait: 0.5,
  lanceCost: 25, lanceTime: 0.38, lanceHit: 0.13, lanceDmg: 24, lanceSpeed: 46,
  counter: 2.2, counterTime: 2.6, staggerBonus: 1.5, staggerTime: 3,
  hurtSafe: 0.95, phaseHeal: 30, parryHeal: 3,
  buffer: 0.2,
};
const T = TUNING;
export const STEP = 1 / 90;

const TAU = Math.PI * 2;
export const wrap = (a) => a - TAU * Math.round(a / TAU);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Dreht a mit höchstens `rate` in Richtung b */
const steer = (a, b, rate) => a + clamp(wrap(b - a), -rate, rate);
const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const gapTo = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

class Player {
  constructor() {
    Object.assign(this, {
      x: 0, z: 13, vx: 0, vz: 0, dir: Math.PI, hp: T.hp, energy: T.energyStart, dashes: T.dashes, refill: 0,
      state: 'move', t: 0, stage: 0, combo: 0, struck: false, safe: 0, counter: 0, perfectRest: 0,
      dashX: 0, dashZ: 0, dashDir: 0, dashPerfect: false, moveX: 0, moveZ: 0, want: null, wantAge: 0, serial: 0,
    });
  }
  enter(state) { this.state = state; this.t = 0; this.struck = false; this.serial++; }
  get dashing() { return this.state === 'dash' && this.t <= T.dashSafe; }
  get parrying() { return this.state === 'parry' && this.t >= T.parryFrom && this.t <= T.parryTo; }
}

/** Boss samt den Befehlen, aus denen bosses.js die Angriffe zusammensetzt. */
class Boss {
  constructor(fight, def) {
    this.fight = fight; this.def = def; this.rand = fight.rand;
    Object.assign(this, {
      x: 0, z: -4, y: 0, dir: 0, turn: 0, walk: 0, near: 5, phase: 0, state: 'intro', t: 0, wait: 0,
      poise: 0, flinch: 0, serial: 0, last: null, glide: null, script: null, bag: {},
    });
    this.hp = this.phaseData.hp;
    this.anim = { id: 0, name: 'idle', wind: 0, hit: 0, rest: 0, t: 0 };
    this.limbs = Array.from({ length: def.limbs ?? 0 }, () => ({ x: 0, y: 6, z: 0, tx: 0, ty: 6, tz: 0, busy: 0, rate: 6, down: false }));
    this.parts = {};
    def.setup?.(this);
    for (const [i, l] of this.limbs.entries()) { this.def.limbHome(this, i, l); l.x = l.tx; l.y = l.ty; l.z = l.tz; }
  }
  get phaseData() { return this.def.phases[this.phase]; }
  get tempo() { return this.phaseData.tempo ?? 1; }
  get player() { return this.fight.player; }
  get dist() { return gapTo(this, this.player); }
  get toPlayer() { return angleTo(this, this.player); }
  at(ahead, side = 0, dir = this.dir) {
    return { x: this.x + Math.sin(dir) * ahead + Math.cos(dir) * side, z: this.z + Math.cos(dir) * ahead - Math.sin(dir) * side };
  }

  // ---------- Bausteine für Angriffe. Zeiten in Sekunden bei Tempo 1 ----------
  play(name, wind, hit = 0.13, rest = 0.5) {
    const k = 1 / this.tempo;
    this.anim = { id: this.anim.id + 1, name, wind: wind * k, hit: hit * k, rest: rest * k, t: 0 };
  }
  /** Warnzone. Schlägt nach `warn` ein. shape: sector | line. `parry` = bernstein, sonst rot */
  zone(o) {
    const z = { shape: 'sector', half: Math.PI, r: 4, r0: 0, len: 0, w: 0, dmg: 14, parry: false, follow: false, offset: 0, ...o, t: 0, done: false };
    z.warn = (o.warn ?? 0.8) / this.tempo;
    if (z.follow) this.#pin(z);
    this.fight.zones.push(z);
    return z;
  }
  #pin(z) { const p = this.at(0); z.x = p.x; z.z = p.z; z.dir = this.dir + z.offset; }
  pin() { for (const z of this.fight.zones) if (z.follow && z.t < z.warn) this.#pin(z); }
  /** Schockwelle am Boden: immer rot, nur per Dash zu durchqueren */
  wave(o = {}) {
    this.fight.waves.push({ x: this.x, z: this.z, r: 0.8, v: 9.5, max: 27, w: 0.5, dmg: 12, done: false, ...o });
    this.fight.emit('wave', { x: o.x ?? this.x, z: o.z ?? this.z });
  }
  /** Drehender Strahl, erst als dünne Linie angekündigt */
  beam(o) {
    const b = { x: this.x, z: this.z, dir: 0, spin: 0.6, len: 30, w: 0.9, dur: 3, dmg: 16, top: 0, follow: true, ...o, t: 0, rest: 0 };
    b.warn = (o.warn ?? 0.9) / this.tempo; b.spin *= this.tempo; b.dur /= this.tempo;
    this.fight.beams.push(b);
    return b;
  }
  shoot(x, z, dir, o = {}) {
    if (this.fight.bullets.length > 420) return;
    const v = o.speed ?? 8;
    this.fight.bullets.push({ x, z, y: o.y ?? 1, vx: Math.sin(dir) * v, vz: Math.cos(dir) * v, r: 0.34, dmg: 10, parry: false, life: 7, mine: false, dodged: false, home: 0, ...o, speed: v });
  }
  /** Gleitet in `dur` nach (x, z), mit `arc` als Sprung */
  moveTo(x, z, dur, arc = 0) {
    const l = Math.hypot(x, z), max = this.def.roam ?? 17, k = l > max ? max / l : 1;
    this.glide = { x0: this.x, z0: this.z, x: x * k, z: z * k, t: 0, dur: dur / this.tempo, arc };
  }
  sound(name, power = 1) { this.fight.emit('cue', { name, power, x: this.x, z: this.z }); }

  step(dt) {
    const { fight, def } = this;
    this.t += dt; this.anim.t += dt; this.flinch = Math.max(0, this.flinch - dt * 4);
    if (this.glide) {
      const g = this.glide; g.t += dt;
      const u = Math.min(1, g.t / g.dur), e = u * u * (3 - 2 * u);
      this.x = g.x0 + (g.x - g.x0) * e; this.z = g.z0 + (g.z - g.z0) * e;
      this.y = g.arc * 4 * u * (1 - u);
      if (u >= 1) { this.glide = null; this.y = 0; }
    }
    if (this.state === 'act') {
      if (this.turn > 0) this.dir = steer(this.dir, this.toPlayer, this.turn * this.tempo * dt);
      if (this.walk > 0 && this.dist > this.near) {
        const v = this.walk * this.tempo * dt, max = def.roam ?? 17;
        const x = this.x + Math.sin(this.dir) * v, z = this.z + Math.cos(this.dir) * v;
        if (Math.hypot(x, z) < max) { this.x = x; this.z = z; }
      }
      this.pin();
      this.wait -= dt;
      for (let guard = 0; this.wait <= 0 && guard < 20; guard++) {
        this.script ??= def.next(this);
        const r = this.script.next();
        if (r.done) this.script = null; else this.wait += r.value / this.tempo;
      }
    } else if (this.state === 'stagger' && this.t > T.staggerTime) this.resume(0.35);
    else if (this.state === 'shift' && this.t > 2.4) { this.resume(0.2); fight.emit('phaseStart', { phase: this.phase }); }

    for (const [i, l] of this.limbs.entries()) {
      l.busy -= dt;
      if (l.busy <= 0) { l.down = false; l.rate = 5; def.limbHome(this, i, l); }
      const k = 1 - Math.exp(-l.rate * dt);
      l.x += (l.tx - l.x) * k; l.y += (l.ty - l.y) * k; l.z += (l.tz - l.z) * k;
    }
  }
  halt() {
    this.script = null; this.wait = 0; this.turn = 0; this.walk = 0; this.y = 0; this.glide = null;
    for (const l of this.limbs) l.busy = 0;
  }
  resume(wait) { this.state = 'act'; this.t = 0; this.halt(); this.wait = wait; this.anim = { id: this.anim.id + 1, name: 'idle', wind: 0, hit: 0, rest: 0, t: 0 }; }
  stagger() {
    if (this.state !== 'act') return;
    this.halt(); this.state = 'stagger'; this.t = 0; this.poise = 0;
    this.play('stagger', 0.35 * this.tempo, 0.1, T.staggerTime * this.tempo * 1.1);
    this.fight.clear(false);
    this.fight.emit('stagger', { x: this.x, z: this.z });
  }

  /** Trefferflächen: jede mit Lage, Höhe, Radius und Faktor */
  targets() { return this.def.targets ? this.def.targets(this) : [{ x: this.x, z: this.z, y: this.def.focus, r: this.def.radius, mult: 1 }]; }
  /** Kreise, durch die der Wächter nicht laufen kann */
  solids() { return this.y > 1.5 ? [] : this.def.solids ? this.def.solids(this) : [{ x: this.x, z: this.z, r: this.def.radius }]; }
}

export class Fight {
  constructor(def, { rand = Math.random, intro = 1.5 } = {}) {
    this.rand = rand; this.def = def;
    this.zones = []; this.waves = []; this.beams = []; this.bullets = []; this.events = [];
    this.state = 'intro'; this.intro = intro; this.time = 0; this.clock = 0;
    this.player = new Player(); this.boss = new Boss(this, def);
    this.freeze = 0; this.slow = 0; this.owed = 0;
    this.count = { parry: 0, perfect: 0, hurt: 0, dealt: 0 };
    this.lock = true;
    this.input = { x: 0, z: 0 };
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }

  /** Knopfdruck: slash | lance | dash | parry. Wird kurz gemerkt, falls gerade etwas läuft. */
  press(action) { this.player.want = action; this.player.wantAge = 0; }

  /** Ein Bild weiter. Zeitlupe bremst den Boss stärker als den Wächter. */
  update(dt) {
    if (this.freeze > 0) { this.freeze -= dt; return; }
    this.owed += dt;
    while (this.owed >= STEP) { this.owed -= STEP; this.#step(STEP); if (this.freeze > 0) { this.owed = 0; break; } }
  }

  #step(dt) {
    this.clock += dt;
    if (this.state === 'intro') { this.intro -= dt; if (this.intro <= 0) { this.state = 'fight'; this.boss.resume(0.4); this.emit('fight'); } }
    else if (this.state === 'fight') this.time += dt;
    this.slow = Math.max(0, this.slow - dt);
    const ended = this.state === 'won' || this.state === 'lost';
    const world = this.slow > 0 ? (this.state === 'won' ? 0.35 : 0.24) : 1, own = this.slow > 0 && !ended ? 0.62 : world;
    this.#player(dt * own);
    if (this.state !== 'won') this.boss.step(dt * world);
    if (this.state !== 'intro') this.#hazards(dt * world);
  }

  // ---------- Wächter ----------
  #player(dt) {
    const p = this.player, b = this.boss;
    p.t += dt; p.wantAge += dt;
    p.safe = Math.max(0, p.safe - dt); p.counter = Math.max(0, p.counter - dt); p.perfectRest = Math.max(0, p.perfectRest - dt);
    if (p.dashes < T.dashes) { p.refill += dt; if (p.refill >= T.dashRefill) { p.refill = 0; p.dashes++; } } else p.refill = 0;
    if (p.wantAge > T.buffer) p.want = null;
    const mx = this.input.x, mz = this.input.z, ml = Math.hypot(mx, mz), k = ml > 1 ? 1 / ml : 1;
    p.moveX = mx * k; p.moveZ = mz * k;

    if (p.want && this.state !== 'lost' && this.state !== 'won') this.#act(p.want);

    let tx = 0, tz = 0, grip = T.accel;
    if (p.state === 'move') {
      tx = p.moveX * T.speed; tz = p.moveZ * T.speed;
      if (ml > 0.1) p.dir = steer(p.dir, Math.atan2(mx, mz), 14 * dt);
      p.combo -= dt;
    } else if (p.state === 'dash') {
      const u = p.t / T.dashTime, v = T.dashSpeed * (1 - u * u * 0.75);
      p.vx = Math.sin(p.dashDir) * v; p.vz = Math.cos(p.dashDir) * v; grip = 0;
      if (p.t >= T.dashTime) { p.vx *= 0.35; p.vz *= 0.35; p.enter('move'); }
    } else if (p.state === 'slash') {
      const s = T.slash[p.stage];
      if (p.t < s.hit + 0.03) { const v = this.lunge ?? 0; tx = Math.sin(p.dir) * v; tz = Math.cos(p.dir) * v; grip = 30; }
      if (!p.struck && p.t >= s.hit) { p.struck = true; this.#cut(s); }
      if (p.t >= s.time) { p.combo = T.comboWait; p.stage = (p.stage + 1) % 3; p.enter('move'); }
    } else if (p.state === 'lance') {
      if (!p.struck && p.t >= T.lanceHit) {
        p.struck = true;
        const x = p.x + Math.sin(p.dir) * 0.9, z = p.z + Math.cos(p.dir) * 0.9;
        this.bullets.push({ x, z, y: 1.3, vx: Math.sin(p.dir) * T.lanceSpeed, vz: Math.cos(p.dir) * T.lanceSpeed, speed: T.lanceSpeed, r: 0.5, dmg: T.lanceDmg, parry: false, life: 1.2, mine: true, lance: true, home: 6 });
        this.emit('lance', { x, z, dir: p.dir });
      }
      if (p.t >= T.lanceTime) p.enter('move');
    } else if (p.state === 'parry') { if (p.t >= T.parryTime) p.enter('move'); }
    else if (p.state === 'hurt') { grip = 7; if (p.t >= 0.34) p.enter('move'); }
    else if (p.state === 'dead') grip = 5;

    const g = 1 - Math.exp(-grip * dt);
    if (grip) { p.vx += (tx - p.vx) * g; p.vz += (tz - p.vz) * g; }
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (this.state !== 'won') for (const s of b.solids()) {
      const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1e-4, min = s.r + 0.45;
      if (d < min) { p.x = s.x + (dx / d) * min; p.z = s.z + (dz / d) * min; }
    }
    const l = Math.hypot(p.x, p.z);
    if (l > T.arena) { p.x *= T.arena / l; p.z *= T.arena / l; }
  }

  #act(action) {
    const p = this.player;
    // Ausweichen und Parieren brechen Schläge ab, Schläge warten aufeinander
    const free = p.state === 'move';
    const cut = free || p.state === 'slash' || p.state === 'lance' || (p.state === 'parry' && p.t > T.parryTo);
    if (action === 'dash') {
      if (!(cut || (p.state === 'dash' && p.t > T.dashTime * 0.75))) return;
      p.want = null;
      if (p.dashes <= 0) { this.emit('empty'); return; }
      p.dashes--;
      const still = Math.hypot(p.moveX, p.moveZ) < 0.15;
      p.dashDir = still ? p.dir + Math.PI : Math.atan2(p.moveX, p.moveZ);
      if (!still) p.dir = p.dashDir;
      p.dashX = p.x; p.dashZ = p.z; p.dashPerfect = false; p.back = still;
      p.enter('dash');
      this.emit('dash', { x: p.x, z: p.z, dir: p.dashDir });
    } else if (action === 'parry') {
      if (!cut) return;
      p.want = null; this.#aim(); p.enter('parry'); this.emit('guard');
    } else if (action === 'slash') {
      const follow = p.state === 'slash' && p.struck && p.t > T.slash[p.stage].time - 0.1;
      if (!free && !follow) return;
      p.want = null;
      if (follow) p.stage = (p.stage + 1) % 3; else if (p.combo <= 0) p.stage = 0;
      const t = this.#aim(), gap = t ? gapTo(p, t) - t.r : 99, s = T.slash[p.stage];
      // Vorwärts-Schwung: bis in Reichweite, aber nicht in den Boss hinein
      this.lunge = gap < 7 ? clamp((gap - 1) / s.hit, 0, 26) : 7;
      p.enter('slash');
      this.emit('swing', { stage: p.stage });
    } else if (action === 'lance') {
      if (!free && !(p.state === 'slash' && p.struck)) return;
      p.want = null;
      if (p.energy < T.lanceCost) { this.emit('empty'); return; }
      p.energy -= T.lanceCost; this.#aim(); p.enter('lance');
    }
  }

  /** Dreht den Wächter zum Ziel und liefert es */
  #aim() {
    const p = this.player, t = this.target(), ml = Math.hypot(p.moveX, p.moveZ);
    if (!t) return null;
    const dir = angleTo(p, t);
    if (this.lock || Math.abs(wrap(dir - (ml > 0.2 ? Math.atan2(p.moveX, p.moveZ) : p.dir))) < 0.9) { p.dir = dir; return t; }
    if (ml > 0.2) p.dir = Math.atan2(p.moveX, p.moveZ);
    return null;
  }
  /** Lohnendstes Ziel: nah und verwundbar */
  target() {
    const p = this.player;
    let best = null, score = 1e9;
    for (const t of this.boss.targets()) { const s = Math.max(0, gapTo(p, t) - t.r) - t.mult * 3; if (s < score) { score = s; best = t; } }
    return best;
  }

  #cut(s) {
    const p = this.player;
    let best = null, score = -1;
    for (const t of this.boss.targets()) {
      const gap = gapTo(p, t) - t.r;
      if (gap > T.reach || (gap > 0.6 && Math.abs(wrap(angleTo(p, t) - p.dir)) > T.arc)) continue;
      const v = t.mult * 10 - gap; if (v > score) { score = v; best = t; }
    }
    if (!best) return;
    p.energy = Math.min(T.energy, p.energy + s.energy);
    this.#damage(best, s.dmg, { heavy: s.heavy, melee: true });
  }

  #damage(target, base, { heavy = false, melee = false } = {}) {
    const p = this.player, b = this.boss;
    if (this.state !== 'fight') return;
    const at = { x: target.x + (p.x - target.x) * 0.35, z: target.z + (p.z - target.z) * 0.35, y: melee ? 1.5 : Math.min(target.y, 3) };
    if (b.state === 'shift') { this.emit('ward', at); return; }
    const counter = melee && p.counter > 0;
    let dmg = base * target.mult * (counter ? T.counter : 1) * (b.state === 'stagger' ? T.staggerBonus : 1);
    if (counter) p.counter = 0;
    dmg = Math.min(dmg, b.hp);
    b.hp -= dmg; this.count.dealt += dmg; b.flinch = Math.min(1, b.flinch + (heavy || counter ? 0.9 : 0.35));
    if (heavy || counter) this.freeze = counter ? 0.07 : 0.05;
    this.emit('hit', { ...at, dmg, heavy: heavy || counter, counter, weak: target.mult > 1.1, dull: target.mult < 0.8, melee });
    if (b.hp <= 0) return this.#broken();
    if (target.part && b.parts[target.part].hp > 0) {
      const part = b.parts[target.part]; part.hp -= dmg;
      if (part.hp <= 0) { this.emit('part', { x: target.x, z: target.z, y: 2 }); b.stagger(); return; }
    }
    this.#poise(heavy ? 7 : melee ? 2 : 4);
  }
  #poise(v) { const b = this.boss; if (b.state !== 'act') return; b.poise += v; if (b.poise >= 100) b.stagger(); }

  #broken() {
    const b = this.boss, p = this.player;
    this.clear(true);
    if (b.phase < b.def.phases.length - 1) {
      b.phase++; b.hp = b.phaseData.hp; b.poise = 0;
      b.halt(); b.state = 'shift'; b.t = 0; b.play('roar', 0.7 * b.tempo, 0.3 * b.tempo, 1.4 * b.tempo);
      b.def.onPhase?.(b);
      p.hp = Math.min(T.hp, p.hp + T.phaseHeal); p.safe = Math.max(p.safe, 0.6);
      this.freeze = 0.07;
      this.emit('phase', { phase: b.phase, x: b.x, z: b.z });
    } else {
      b.halt(); b.state = 'dead'; b.t = 0; this.state = 'won'; this.slow = 1.1; this.freeze = 0.12;
      this.emit('won', { x: b.x, z: b.z });
    }
  }

  // ---------- Angriffe auf den Wächter ----------
  /** Entscheidet, was ein Angriff bewirkt: none | dodge | parry | hurt */
  strike(dmg, parry, from, kind) {
    const p = this.player;
    if (this.state !== 'fight' || p.state === 'dead') return 'none';
    if (parry && p.parrying) { this.#parried(from, kind); return 'parry'; }
    if (p.dashing) {
      if (p.t <= T.perfect && !p.dashPerfect && p.perfectRest <= 0) {
        p.dashPerfect = true; p.perfectRest = T.perfectRest;
        p.dashes = T.dashes; p.refill = 0; p.energy = T.energy;
        this.slow = 0.42; this.count.perfect++;
        this.emit('perfect', { x: p.x, z: p.z });
      }
      return 'dodge';
    }
    if (p.safe > 0) return 'none';
    p.hp = Math.max(0, p.hp - dmg); p.safe = T.hurtSafe; this.count.hurt++;
    const a = angleTo(from, p);
    p.vx = Math.sin(a) * 11; p.vz = Math.cos(a) * 11; p.combo = 0; p.counter = 0;
    this.freeze = dmg >= 14 ? 0.055 : 0.03;
    this.emit('hurt', { x: p.x, z: p.z, dmg, kind });
    if (p.hp <= 0) { p.enter('dead'); this.state = 'lost'; this.slow = 0.7; this.emit('lost', { x: p.x, z: p.z }); } else p.enter('hurt');
    return 'hurt';
  }

  #parried(from, kind) {
    const p = this.player, b = this.boss, melee = kind !== 'bullet';
    p.energy = Math.min(T.energy, p.energy + (melee ? 30 : 12));
    p.hp = Math.min(T.hp, p.hp + (melee ? T.parryHeal : 1));
    p.counter = T.counterTime; p.safe = Math.max(p.safe, melee ? 0.4 : 0.12);
    p.t = Math.min(p.t, T.parryTo - 0.1); // wer trifft, darf gleich weiter abwehren
    this.freeze = melee ? 0.07 : 0.04; this.count.parry++;
    this.emit('parry', { x: p.x + Math.sin(p.dir) * 0.8, z: p.z + Math.cos(p.dir) * 0.8, melee });
    if (melee) { b.flinch = 1; this.#poise(30); } else this.#poise(5);
  }

  #hazards(dt) {
    const p = this.player, pr = 0.25;
    for (const z of this.zones) {
      z.t += dt;
      if (z.t < z.warn) continue;
      if (!z.fired) { z.fired = true; this.emit('strike', { zone: z }); }
      if (z.done || z.t > z.warn + 0.1) continue;
      const hot = inZone(z, p, pr);
      // Wer im letzten Moment aus der Zone herausgedasht ist, zählt auch als ausgewichen
      if (!hot && !(p.dashing && inZone(z, { x: p.dashX, z: p.dashZ }, pr))) continue;
      const r = this.strike(z.dmg, z.parry, z, 'zone');
      if (r !== 'none') z.done = true;
      if (r === 'parry') z.onParry?.();
    }
    this.zones = this.zones.filter((z) => z.t < z.warn + 0.35);

    for (const w of this.waves) {
      w.r += w.v * dt;
      if (w.done || Math.abs(gapTo(w, p) - w.r) > w.w + pr) continue;
      if (this.strike(w.dmg, false, w, 'wave') !== 'none') w.done = true;
    }
    this.waves = this.waves.filter((w) => w.r < w.max);

    for (const b of this.beams) {
      b.t += dt; b.rest -= dt;
      if (b.follow) { b.x = this.boss.x; b.z = this.boss.z; }
      if (b.t < b.warn) continue;
      if (!b.fired) { b.fired = true; this.emit('beam'); }
      const age = b.t - b.warn;
      b.dir += b.spin * Math.min(1, age / 0.45) * dt;
      if (b.rest > 0 || age > b.dur) continue;
      const dx = p.x - b.x, dz = p.z - b.z, f = dx * Math.sin(b.dir) + dz * Math.cos(b.dir), s = Math.abs(dx * Math.cos(b.dir) - dz * Math.sin(b.dir));
      if (f < 0 || f > b.len || s > b.w / 2 + pr) continue;
      if (this.strike(b.dmg, false, { x: p.x - Math.cos(b.dir), z: p.z + Math.sin(b.dir) }, 'beam') !== 'none') b.rest = 0.4;
    }
    this.beams = this.beams.filter((b) => b.t < b.warn + b.dur + 0.2);

    for (const s of this.bullets) this.#bullet(s, dt);
    this.bullets = this.bullets.filter((s) => s.life > 0);
  }

  #bullet(s, dt) {
    const p = this.player, b = this.boss;
    s.life -= dt; s.x += s.vx * dt; s.z += s.vz * dt;
    s.y += (1.1 - s.y) * Math.min(1, dt * 5);
    if (Math.hypot(s.x, s.z) > T.arena + 7) { s.life = 0; return; }
    if (s.mine) {
      const t = this.target();
      if (s.home && t) { const d = steer(Math.atan2(s.vx, s.vz), angleTo(s, t), s.home * dt); s.vx = Math.sin(d) * s.speed; s.vz = Math.cos(d) * s.speed; }
      if (b.state !== 'dead') for (const q of b.targets()) if (gapTo(s, q) < q.r + 0.5) { s.life = 0; this.#damage(q, s.dmg, { heavy: false }); return; }
      return;
    }
    const d = gapTo(s, p);
    if (s.dodged || d > s.r + (s.parry && p.parrying ? 1.1 : 0.3)) return;
    const r = this.strike(s.dmg, s.parry, { x: s.x - s.vx, z: s.z - s.vz }, 'bullet');
    if (r === 'dodge') s.dodged = true;
    else if (r === 'hurt') s.life = 0;
    else if (r === 'parry') {
      const a = angleTo(s, b);
      Object.assign(s, { mine: true, speed: 30, vx: Math.sin(a) * 30, vz: Math.cos(a) * 30, life: 2, dmg: 15, home: 9, r: 0.4 });
    }
  }

  /** Räumt die Arena: `all` auch Projektile und Strahlen */
  clear(all) {
    this.zones = this.zones.filter((z) => z.fired);
    this.beams = [];
    if (all) {
      for (const s of this.bullets) if (!s.mine) this.emit('fade', { x: s.x, y: s.y, z: s.z });
      this.zones = []; this.waves = []; this.bullets = [];
    }
  }
}

export function inZone(z, p, pr) {
  const dx = p.x - z.x, dz = p.z - z.z;
  if (z.shape === 'line') {
    const f = dx * Math.sin(z.dir) + dz * Math.cos(z.dir), s = Math.abs(dx * Math.cos(z.dir) - dz * Math.sin(z.dir));
    return f > -pr && f < z.len + pr && s < z.w / 2 + pr;
  }
  const d = Math.hypot(dx, dz);
  if (d > z.r + pr || d < z.r0 - pr) return false;
  return z.half >= Math.PI || d < 0.6 || Math.abs(wrap(Math.atan2(dx, dz) - z.dir)) < z.half + Math.asin(Math.min(1, pr / d));
}
