// Spielablauf ohne DOM: Zustand, Aufgaben, Interaktionen und Szenen.
// Alles Sicht- und Hörbare geht über emit() nach draußen, dadurch läuft das Spiel auch im Test.
import { World, dist, TAU } from './world.js';
import { Player, Companion, updateLoot } from './entities.js';
import { FOES } from './foes.js';
import { BOSSES } from './bosses.js';
import { updateShots, updateFields, maxHp, UPGRADES, PARTS, TOOL_NAMES, offer } from './combat.js';
import { RHYMES, LOGS, say } from './story.js';
import { SECTORS, sector } from './sectors/index.js';

const REPAIR_CUT = 3.2, BEAM_CUT = 2.4, FLY_CUT = 2.6;
const worlds = new Map();
/** Karten sind unveränderlich, deshalb reicht eine je Sektor. */
export function worldOf(id) {
  if (!worlds.has(id)) worlds.set(id, new World(sector(id)));
  return worlds.get(id);
}

export class Game {
  constructor(save, emit) {
    this.save = save;
    this.emit = emit;
    this.t = 0;
    this.mode = 'play'; // play, talk, cut, bench, ship
    this.stop = 0;
    this.hintNo = 0;
    this.rhymeNo = 0;
    this.pal = null;
    this.enter(save.currentSector, save.x === null ? null : { x: save.x, y: save.y });
  }

  // ---------- Kleine Helfer, auch für die Sektoren ----------
  flag(k) { return this.save.flags[k] || 0; }
  set(k, v = 1) { this.save.flags[k] = v; }
  has(id) { return this.save.got.includes(id); }
  note(text) { this.emit('note', text); }
  near(o, d) { return dist(o, this.player) < d; }
  onPad(p) { const [x, y, rx, ry] = this.def.pad; return Math.hypot((p.x - x) / (rx * 0.82), (p.y - y) / (ry * 0.78)) < 1; }
  left(tag) { return this.enemies.some((e) => e.tag === tag && !e.dead); }
  icy(p) { return this.world.icy(p.x, p.y) || (this.boss.phase === 2 && !this.boss.calm); }
  rhyme() { return RHYMES[this.rhymeNo++ % RHYMES.length]; }
  get lit() { return this.flag(`lit${this.def.id}`) > 0; }
  pay(n, text) { this.save.scrap += n; this.note(`${text ? `${text} ` : ''}+${n} Schrottteile`); this.keep(); }
  reward(n) { this.player.love = 3; this.emit('sound', 'reward'); this.emit('hearts', { x: this.player.x, y: this.player.y - 40 }); this.pay(n); }
  give(part) { this.save.parts[part]++; this.emit('sound', 'reward'); this.note(`Seltene Komponente: ${PARTS[part]}`); }
  unlock(tool) {
    if (this.save.tools[tool]) return;
    this.save.tools[tool] = true;
    this.player.joy = 3;
    this.emit('sound', 'unlock');
    this.emit('ring', { x: this.player.x, y: this.player.y - 10, color: 'amber', r: 150 });
    this.note(`Neues Werkzeug: ${TOOL_NAMES[tool]}`);
    this.emit('tool', tool);
    this.keep();
  }
  /** Piep schießt mit, sobald er dabei ist und sein Zielmodul hat. */
  arm() { if (this.flag('piep') === 2 && this.has('module')) this.unlock('gun'); }
  join(at) { this.folk = this.def.folk(this); this.pal = new Companion(at.x, at.y); }

  // ---------- Sektor betreten ----------
  enter(id, at) {
    const def = this.def = sector(id);
    this.world = worldOf(id);
    this.save.currentSector = id;
    this.talk = this.cut = this.zone = this.room = null;
    this.loot = [];
    this.saveWait = 10;
    const p = this.player = new Player(def.spawn.x, def.spawn.y);
    this.crates = def.crates.map((c, i) => ({ ...c, i, broken: false, back: 0 }));
    this.populate();
    if (at && this.allowed(at)) { p.x = at.x; p.y = at.y; }
    this.pal = this.flag('piep') === 2 ? new Companion(p.x - 40, p.y) : null;
    this.set(`seen${id}`);
    this.emit('sector', id);
  }
  /** Darf ein gespeicherter Ort wieder betreten werden? Nicht im Fels, nicht hinter Toren und nicht mitten im Bosskampf. */
  allowed(at) {
    if (this.world.depth(at.x, at.y) > -14 || (!this.flag(`boss${this.def.id}`) && dist(at, this.def.boss) < this.def.boss.leave)) return false;
    return this.def.rooms?.length ? true : this.world.reaches(this.def.spawn, at, this.gates);
  }
  populate() {
    const def = this.def;
    this.shots = [];
    this.fields = [];
    this.bolts = [];
    this.room = null;
    this.enemies = def.spawns.filter((s) => !def.gone(this, s)).map((s) => this.make(s));
    this.boss = new BOSSES[def.boss.kind](def.boss);
    if (this.flag(`boss${def.id}`)) this.boss.befriend();
    this.enemies.push(this.boss);
    this.items = def.items.filter((o) => !this.has(o.id)).map((o) => ({ ...o }));
    this.caches = def.caches.map((c) => ({ ...c, open: this.has(c.id) }));
    // Wer hier steht, ist ansprechbar und lässt sich nicht überfahren.
    this.folk = def.folk(this).map((n) => ({ ...n }));
    this.gateway();
  }
  /** Geschlossene Tore neu bestimmen */
  gateway() { this.gates = this.def.gates.filter((g) => !g.open(this)); }
  make(s) { return new FOES[s.kind](s, this.def.level); }
  spawn(s) { const e = this.make(s); this.world.collide(e, e.r, this.gates); e.seen = true; this.enemies.push(e); this.emit('ring', { x: s.x, y: s.y, color: 'violet', r: 40 }); }

  // ---------- Takt ----------
  update(dt, input) {
    this.t += dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    if (this.mode === 'cut') { this.playCut(dt); return; }
    if (this.mode !== 'play') return;
    this.save.time += dt;
    const p = this.player;
    this.gateway();
    p.update(this, dt, input);
    for (const e of this.enemies) {
      if (e.dead) { if (!e.tag && (e.back -= dt) <= 0 && !this.near(e.spawn, 640)) this.enemies[this.enemies.indexOf(e)] = this.make(e.spawn); } else if (!e.calm && (e.boss || this.near(e, 900))) e.step(this, dt);
      if (this.mode !== 'play') return;
    }
    updateShots(this, dt);
    if (this.mode === 'play') updateFields(this, dt);
    if (this.mode !== 'play') return;
    updateLoot(this, dt);
    this.pal?.update(this, dt);
    for (const c of this.crates) if (c.broken && (c.back -= dt) <= 0 && !this.near(c, 640)) c.broken = false;
    this.pickUp();
    this.arena();
    this.chamber(dt);
    const z = this.world.zoneAt(p.x, p.y);
    if (z !== this.zone) { this.zone = z; this.emit('zone', z); }
    if (input.act && this.mode === 'play') this.interact();
    if ((this.saveWait -= dt) <= 0) this.keep();
  }

  keep() {
    this.saveWait = 10;
    this.save.x = Math.round(this.player.x);
    this.save.y = Math.round(this.player.y);
    this.emit('save');
  }

  // ---------- Welt ----------
  smash(c) {
    c.broken = true;
    c.back = 150;
    this.emit('sound', 'crate');
    this.emit('burst', { x: c.x, y: c.y - 10, color: 'amber', n: 14, speed: 150 });
    this.drop(c.x, c.y, 1 + (c.i % 2), 0.14);
  }
  /** Eisblock um ein Fundstück abklopfen */
  chip(o) {
    if (o.wait > this.t) return;
    o.wait = this.t + 0.25;
    o.shell--;
    this.emit('sound', o.shell ? 'shield' : 'shatter');
    this.emit('burst', { x: o.x, y: o.y - 14, color: 'ice', n: o.shell ? 10 : 34, speed: 180 });
  }
  /** Schrott fällt in Stücken. Größere Mengen kommen in wertvolleren Teilen, nicht in mehr Teilen. */
  drop(x, y, scrap, cell = 0.22) {
    const put = (kind, worth = 1) => { const a = Math.random() * TAU, v = 40 + Math.random() * 70; this.loot.push({ kind, worth, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 8, vz: 150 + Math.random() * 90, t: 0, v: Math.floor(Math.random() * 3) }); };
    const pieces = Math.min(scrap, 8);
    for (let i = 0; i < pieces; i++) put('scrap', Math.floor(scrap / pieces) + (i < scrap % pieces ? 1 : 0));
    if (Math.random() < cell || (this.save.hp <= 2 && Math.random() < 0.5)) put('cell');
  }
  fell(e) { this.def.onFell(this, e); }
  pickUp() {
    const p = this.player;
    for (const o of this.items) {
      if (o.shell > 0 || dist(o, p) > 32) continue;
      o.gone = true;
      this.save.got.push(o.id);
      const small = o.kind === 'moss';
      if (!small) p.joy = 1.5;
      this.emit('sound', small ? 'moss' : 'orb');
      this.emit('burst', { x: o.x, y: o.y - 16, color: small ? 'green' : 'amber', n: small ? 14 : 30, speed: small ? 90 : 170 });
      if (!small) this.emit('ring', { x: o.x, y: o.y - 14, color: 'amber', r: 70 });
      this.keep();
      this.def.onItem(this, o);
    }
    this.items = this.items.filter((o) => !o.gone);
  }

  // ---------- Boss und Kammern ----------
  arena() {
    const b = this.boss, d = dist(this.def.boss, this.player), met = `met${this.def.id}`;
    if (b.mode === 'friend') return;
    if (b.mode === 'sleep') {
      if (d > this.def.boss.wake) return;
      if (this.flag(met)) this.wakeBoss();
      else { this.set(met); this.say(this.def.bossTalk.intro, () => this.wakeBoss()); }
    } else if (d > this.def.boss.leave + 60) this.calmArena();
  }
  wakeBoss() { this.boss.wake(); this.emit('boss', true); }
  sweep(tag) { this.enemies = this.enemies.filter((e) => e.tag !== tag); this.shots = []; this.fields = []; }
  /** ROVER-9 ist weg: Der Wächter beruhigt sich und fängt von vorn an. */
  calmArena() { this.boss.reset(); this.sweep('boss'); this.emit('boss', false); }
  bossBeaten() {
    this.set(`boss${this.def.id}`);
    this.sweep('boss');
    this.emit('boss', false);
    this.emit('sound', 'win');
    this.player.safe = 2;
    this.keep();
    this.say(this.def.bossTalk.done, () => this.def.bossReward(this));
  }
  /** Sicherheitskammern: Tore zu, Wellen besiegen, Tore auf */
  chamber(dt) {
    if (!this.def.rooms) return;
    const p = this.player;
    if (!this.room) {
      const r = this.def.rooms.find((o) => !this.flag(`room${o.id}`) && Math.hypot((p.x - o.x) / o.rx, (p.y - o.y) / o.ry) < 1);
      if (r) { this.room = { ...r, wave: -1, wait: 0.8 }; this.note('Sicherheitsprotokoll aktiv. Tore verriegelt.'); this.emit('sound', 'gate'); this.emit('shake', 4); }
      return;
    }
    const r = this.room;
    if (r.wait > 0) {
      if ((r.wait -= dt) > 0) return;
      r.wave++;
      for (const [kind, x, y] of r.waves[r.wave]) this.spawn({ kind, x, y, tag: 'wave', color: kind === 'slime' ? 'gold' : undefined });
      this.emit('sound', 'warn');
      return;
    }
    if (this.left('wave')) return;
    if (r.wave < r.waves.length - 1) { r.wait = 1.4; return; }
    this.set(`room${r.id}`);
    this.sweep('wave');
    this.room = null;
    this.emit('sound', 'gate');
    this.def.onRoom(this, r);
  }

  // ---------- Reden und Benutzen ----------
  say(talk, then) { this.mode = 'talk'; this.talk = { ...talk, i: 0, then }; this.emit('talk', this.talk); }
  /** Nächste Seite oder Ende des Gesprächs */
  advance() {
    const t = this.talk;
    if (!t) return;
    if (++t.i < t.pages.length) { this.emit('talk', t); return; }
    this.talk = null;
    this.mode = 'play';
    this.emit('talk', null);
    t.then?.();
  }

  spots() {
    const { def } = this, list = [], add = (o, label, reach, use) => list.push({ x: o.x, y: o.y, label, reach, use });
    for (const n of this.folk) add(n, 'Reden', 58, () => def.talk[n.id](this));
    if (this.boss.mode === 'friend') add(this.boss, 'Reden', 74, () => def.talk[def.boss.kind](this));
    add(def.bench, 'Werkbank', 74, () => { this.mode = 'bench'; this.emit('bench', true); });
    add(def.ship, 'Schiff', 86, () => { this.mode = 'ship'; this.emit('ship', true); });
    add({ x: def.tower.x, y: def.tower.y + 28 }, !this.lit && def.light.ready(this) ? 'Leuchtturm starten' : 'Leuchtturm', 105, () => this.useTower());
    for (const m of def.machines) { const label = def.label(this, m); if (label) add(m, label, 70, () => def.use(this, m)); }
    for (const c of this.caches) if (!c.open) add(c, 'Öffnen', 54, () => this.openCache(c));
    for (const o of def.logs) add(o, 'Log lesen', 54, () => this.readLog(o));
    for (const o of def.scans) add(o, 'Scannen', 52, () => this.scan(o));
    return list;
  }
  spot() {
    let best = null, near = 1;
    for (const s of this.spots()) { const d = dist(s, this.player) / s.reach; if (d < near) { near = d; best = s; } }
    return best;
  }
  interact() {
    const at = this.spot(), p = this.player;
    if (!at) return;
    p.face = Math.atan2(at.y - p.y, at.x - p.x);
    this.emit('sound', 'click');
    at.use();
  }
  openCache(c) {
    c.open = true;
    this.save.got.push(c.id);
    this.player.joy = 2;
    this.emit('sound', 'chest');
    this.emit('burst', { x: c.x, y: c.y - 16, color: 'gold', n: 34, speed: 190 });
    this.drop(c.x, c.y + 14, c.scrap, 0.5);
    this.note('Versteckte Truhe geöffnet');
    if (c.part) this.give(c.part);
    this.keep();
  }
  readLog({ id }) {
    const log = LOGS[id];
    this.player.ask = 2.5;
    this.emit('sound', 'scan');
    this.say({ ...say('log', log.text), title: log.title }, () => {
      if (this.save.logs.includes(id)) return;
      this.save.logs.push(id);
      this.pay(5, `Kodex ${this.save.logs.length} von ${Object.keys(LOGS).length}.`);
    });
  }
  scan(o) {
    const id = `scan:${o.id}`;
    this.player.ask = 2.5;
    this.emit('sound', 'scan');
    this.say(say('rover', o.text), () => { if (!this.has(id)) { this.save.got.push(id); this.pay(3); } });
  }
  useTower() {
    const { light, tower } = this.def;
    if (this.lit) return this.say(light.after);
    if (!light.ready(this)) return this.say(light.wait(this));
    this.startCut('light', light.length, { x: tower.x + 30, y: tower.y - 90 });
  }

  // ---------- Werkbank und Schiff ----------
  closeBench() { this.mode = 'play'; this.emit('bench', false); }
  buy(id) {
    const u = UPGRADES.find((o) => o.id === id), s = this.save, o = offer(s, u);
    if (!o.ok) return false;
    s.scrap -= o.cost;
    if (o.part) s.parts[o.part]--;
    s.upgradeTiers[id]++;
    if (id === 'cell') s.hp = maxHp(s);
    this.player.joy = 2;
    this.emit('sound', 'upgrade');
    this.keep();
    return true;
  }
  closeShip() { this.mode = 'play'; this.emit('ship', false); }
  travel(id) {
    if (id > this.save.unlockedSectors || id === this.def.id) return false;
    this.emit('ship', false);
    this.emit('sound', 'launch');
    this.startCut('fly', FLY_CUT, null, { to: id });
    return true;
  }

  // ---------- Szenen ----------
  startCut(type, length, focus, more) { this.mode = 'cut'; this.cut = { type, length, focus, t: 0, ...more }; this.shots = []; this.emit('cut', this.cut); }
  repair(m, then) { this.startCut('repair', REPAIR_CUT, { x: m.x, y: m.y - 30 }, { machine: m, then }); }
  playCut(dt) {
    const c = this.cut, p = this.player, before = c.t;
    c.t += dt;
    p.vx = p.vy = p.kx = p.ky = p.dash = 0;
    for (const k of ['love', 'joy', 'ouch']) p[k] = Math.max(0, p[k] - dt);
    const at = (time, fn) => { if (before < time && c.t >= time) fn(); }, over = c.t >= c.length;
    this[`${c.type}Cut`](c, at, over);
  }
  repairCut({ machine: m, then }, at, over) {
    const p = this.player;
    at(0.05, () => this.emit('sound', 'repair'));
    at(1.5, () => {
      this.set(m.id);
      this.save.hp = maxHp(this.save);
      p.love = 3.4;
      this.emit('sound', 'relay');
      this.emit('shake', 4);
      this.emit('burst', { x: m.x, y: m.y - 60, color: 'amber', n: 60, speed: 260 });
      this.emit('ring', { x: m.x, y: m.y - 10, color: 'amber', r: 260 });
      this.emit('hearts', { x: p.x, y: p.y - 40 });
      this.keep();
    });
    if (over) { this.endCut(); then(); }
  }
  beamCut(c, at, over) {
    const p = this.player, home = this.def.spawn;
    at(1.2, () => {
      Object.assign(p, { ...home, face: Math.PI / 2, look: Math.PI / 2, slow: 0, hammer: 0 });
      this.save.hp = maxHp(this.save);
      this.populate();
      if (this.pal) { this.pal.x = p.x - 40; this.pal.y = p.y; }
      this.emit('jump');
      this.emit('sound', 'beamIn');
      this.emit('ring', { x: p.x, y: p.y, color: 'ice', r: 90 });
    });
    if (over) { this.endCut(); p.safe = 2; p.joy = 1.5; this.note('Akku voll. Alles, was du gesammelt hast, ist noch da.'); this.keep(); }
  }
  flyCut(c, at, over) {
    at(1.3, () => {
      this.enter(c.to, null);
      this.mode = 'cut';
      this.cut = c;
      this.save.hp = maxHp(this.save);
      this.keep();
    });
    if (over) { this.endCut(); this.player.joy = 1.5; this.emit('arrive', this.def.id); }
  }
  /** Leuchtturm-Szene: Alle kommen zusammen, das Licht geht an, der nächste Sektor antwortet. */
  lightCut(c, at, over) {
    const { light, tower, id } = this.def, p = this.player, top = { x: tower.x, y: tower.y - 268 };
    at(0.7, () => {
      const [[x, y], folk, [bx, by]] = light.places;
      Object.assign(p, { x, y, face: -1.2, look: -1.2 });
      for (const n of this.folk) if (folk[n.id]) [n.x, n.y] = folk[n.id];
      if (this.pal) { this.pal.x = x + 40; this.pal.y = y + 15; }
      Object.assign(this.boss, { x: bx, y: by });
    });
    at(1.4, () => this.emit('sound', 'repair'));
    at(light.end ? 4.2 : 2.4, () => {
      this.set(`lit${id}`);
      if (id < SECTORS.length) this.save.unlockedSectors = Math.max(this.save.unlockedSectors, id + 1);
      p.love = 12;
      this.emit('sound', light.end ? 'finale' : 'beacon');
      this.emit('shake', 5);
      this.emit('burst', { ...top, color: 'amber', n: 90, speed: 320 });
      this.emit('ring', { ...top, color: 'amber', r: 420 });
      this.keep();
    });
    for (const [time, line] of light.lines) at(time, () => this.emit('caption', line));
    for (let i = 0; i < Math.floor(c.length / 1.5) - 2; i++) at(4.6 + i * 1.2, () => this.emit('hearts', { x: tower.x - 80 + ((i * 73) % 200), y: tower.y + 40 + ((i * 31) % 60) }));
    if (!over) return;
    this.endCut();
    if (light.end) { this.emit('end'); return; }
    this.pay(light.pay, 'Leuchtturm entzündet.');
    this.note(`Neuer Sektor: ${sector(id + 1).name}. Ab zum Schiff!`);
  }
  endCut() { this.mode = 'play'; this.cut = null; this.emit('cut', null); }
  beamHome() {
    this.save.hp = 0;
    this.save.beams++;
    this.emit('sound', 'beamOut');
    this.emit('boss', false);
    this.startCut('beam', BEAM_CUT, null);
  }

  // ---------- Aufgaben ----------
  /** Hauptziel mit Zielpunkt für den Wegweiser, dazu offene Nebenaufgaben */
  goals() {
    const { def, save } = this, g = def.goals(this);
    if (!this.lit) return g;
    if (this.flag(`lit${SECTORS.length}`)) return { main: 'Alle Lichter brennen. Erkunde die Sektoren.', to: null, side: g.side };
    const next = sector(save.unlockedSectors);
    if (def.id < next.id) return { main: `Flieg mit dem Schiff weiter: ${next.name}`, to: def.ship, side: g.side };
    return g;
  }
  marks() { return this.folk.map((n) => ({ ...n, sign: this.def.mark(this, n.id) })).filter((n) => n.sign); }
}
