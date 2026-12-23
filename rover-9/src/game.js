// Spielablauf ohne DOM: Zustand, Aufgaben, Interaktionen und Szenen.
// Alles Sicht- und Hörbare geht über emit() nach draußen, dadurch läuft das Spiel auch im Test.
import { POI, RELAYS, ORBS, MOSS, MOSS_NEEDED, SCANS, SPAWNS, CRATES, ZONES, depth, zoneAt, dist, TAU } from './world.js';
import { Player, Companion, enemy, updateLoot } from './entities.js';
import { updateShots, maxHp, UPGRADES } from './combat.js';
import { TALK, SCAN_TEXT, RHYMES, ENDING } from './story.js';

const NEED = 3; // Orbs je Relais
const RELAY_CUT = 3.2, BEAM_CUT = 2.4, END_CUT = 17;

export class Game {
  constructor(save, emit) {
    this.save = save;
    this.emit = emit;
    this.t = 0;
    this.mode = 'play'; // play, talk, cut, bench
    this.stop = 0;
    this.talk = null;
    this.cut = null;
    this.shots = [];
    this.loot = [];
    this.zone = null;
    this.hintNo = 0;
    this.rhymeNo = 0;
    this.saveWait = 10;
    // In der Kuppel geht es nur weiter, wenn man dort auch stehen darf und Bollo nicht mehr kämpft.
    const north = zoneAt(save.x, save.y) === 'dome' && save.y < POI.barrier.y + 20;
    const ok = save.x !== null && depth(save.x, save.y) < -14 && !(north && (this.barrier || (save.met && !save.boss)));
    const at = ok ? save : POI.spawn;
    this.player = new Player(at.x, at.y);
    this.crates = CRATES.map((c, i) => ({ ...c, i, broken: false, back: 0 }));
    this.populate();
    this.pal = save.piep === 2 ? new Companion(at.x - 40, at.y) : null;
  }

  get barrier() { return !(this.save.relays[0] && this.save.relays[1]); }
  get power() { return this.save.relays.filter(Boolean).length; }
  orbsFor(relay) { return this.save.orbs.filter((i) => ORBS[i].relay === relay).length; }
  onPad(p) { return Math.hypot((p.x - 1600) / 175, (p.y - 1610) / 105) < 1; }
  near(o, d) { return dist(o, this.player) < d; }
  rhyme() { return RHYMES[this.rhymeNo++ % RHYMES.length]; }

  populate() {
    const s = this.save;
    this.enemies = SPAWNS.filter((e) => !(e.tag === 'bed' && s.bed) && !(e.tag === 'piep' && s.piep === 2)).map(enemy);
    this.boss = enemy({ kind: 'boss', ...POI.boss });
    if (s.boss) this.boss.befriend();
    this.enemies.push(this.boss);
    // Wer hier steht, ist ansprechbar und lässt sich nicht überfahren.
    this.folk = [
      { id: 'nimbus', ...POI.nimbus, r: 15 }, { id: 'moosbert', ...POI.gardener, r: 16 },
      ...(s.piep < 2 ? [{ id: 'piep', ...POI.piep, r: 9 }] : []),
    ];
  }
  spawn(s) { const e = enemy(s); e.seen = true; this.enemies.push(e); this.emit('ring', { x: s.x, y: s.y, color: 'violet', r: 40 }); }

  // ---------- Takt ----------
  update(dt, input) {
    this.t += dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    if (this.mode === 'cut') { this.playCut(dt); return; }
    if (this.mode !== 'play') return;
    this.save.time += dt;
    const p = this.player;
    p.update(this, dt, input);
    for (const e of this.enemies) {
      if (e.dead) { if (!e.tag && (e.back -= dt) <= 0 && !this.near(e.spawn, 640)) this.revive(e); } else if (!e.calm && (this.near(e, 900) || e.kind === 'boss')) e.step(this, dt);
      if (this.mode !== 'play') return;
    }
    updateShots(this, dt);
    if (this.mode !== 'play') return;
    updateLoot(this, dt);
    this.pal?.update(this, dt);
    for (const c of this.crates) if (c.broken && (c.back -= dt) <= 0 && !this.near(c, 640)) c.broken = false;
    this.pickUp();
    this.arena();
    const z = zoneAt(p.x, p.y);
    if (z !== this.zone) { this.zone = z; this.emit('zone', z); }
    if (input.act) this.interact();
    if ((this.saveWait -= dt) <= 0) this.keep();
  }

  keep() {
    this.saveWait = 10;
    this.save.x = Math.round(this.player.x);
    this.save.y = Math.round(this.player.y);
    this.emit('save');
  }
  revive(e) { const n = enemy(e.spawn); this.enemies[this.enemies.indexOf(e)] = n; }

  // ---------- Welt ----------
  smash(c) {
    c.broken = true;
    c.back = 120;
    this.emit('sound', 'crate');
    this.emit('burst', { x: c.x, y: c.y - 10, color: 'amber', n: 14, speed: 150 });
    this.drop(c.x, c.y, 1 + (c.i % 3), 0.12);
  }
  drop(x, y, scrap, cell = 0.28) {
    const put = (kind) => { const a = Math.random() * TAU, v = 40 + Math.random() * 70; this.loot.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 8, vz: 150 + Math.random() * 90, t: 0, v: Math.floor(Math.random() * 3) }); };
    for (let i = 0; i < scrap; i++) put('scrap');
    if (Math.random() < cell || (this.save.hp <= 2 && Math.random() < 0.5)) put('cell');
  }
  fell(e) {
    const left = (tag) => this.enemies.some((o) => o.tag === tag && !o.dead);
    if (e.tag === 'bed' && !left('bed')) { this.save.bed = true; this.emit('note', 'Moosberts Beet ist schleimfrei.'); this.keep(); }
    if (e.tag === 'piep' && !left('piep')) this.emit('note', 'Die Käfer sind weg. Piep wartet auf dich.');
  }
  pickUp() {
    const p = this.player, s = this.save;
    ORBS.forEach((o, i) => {
      if (s.orbs.includes(i) || dist(o, p) > 34) return;
      s.orbs.push(i);
      const n = this.orbsFor(o.relay);
      p.joy = 1.5;
      this.emit('sound', 'orb');
      this.emit('burst', { x: o.x, y: o.y - 20, color: 'amber', n: 30, speed: 170 });
      this.emit('ring', { x: o.x, y: o.y - 14, color: 'amber', r: 70 });
      this.emit('note', n < NEED ? `Energie-Orb ${n} von ${NEED}` : 'Alle Orbs gefunden. Ab zum Relais!');
      this.keep();
    });
    MOSS.forEach((o, i) => {
      if (s.moss.includes(i) || dist(o, p) > 30) return;
      s.moss.push(i);
      this.emit('sound', 'moss');
      this.emit('burst', { x: o.x, y: o.y - 6, color: 'green', n: 14, speed: 90 });
      this.emit('note', s.garden === 2 ? 'Sternenmoos. Riecht nach Zuhause.' : `Sternenmoos ${Math.min(s.moss.length, MOSS_NEEDED)} von ${MOSS_NEEDED}`);
      this.keep();
    });
    if (s.mug < 2 && dist(POI.mug, p) < 32) {
      s.mug = 2;
      p.joy = 1.5;
      this.emit('sound', 'orb');
      this.keep();
      this.say(TALK.mug);
    }
  }
  arena() {
    const b = this.boss, p = this.player;
    if (this.save.boss) return;
    if (b.mode === 'sleep') {
      if (p.y < 620 && dist(b, p) < 250) {
        if (this.save.met) this.wakeBoss();
        else { this.save.met = true; this.say(TALK.boss, () => this.wakeBoss()); }
      }
    } else if (p.y > 760) this.calmArena();
  }
  wakeBoss() { this.boss.wake(); this.emit('boss', true); }
  /** ROVER-9 ist weg: Bollo beruhigt sich und fängt von vorn an. */
  calmArena() {
    if (this.save.boss) return;
    this.boss.reset();
    this.boss.mode = 'sleep';
    this.boss.calm = true;
    this.enemies = this.enemies.filter((e) => e.tag !== 'boss');
    this.emit('boss', false);
  }
  bossBeaten() {
    this.shots = [];
    this.enemies = this.enemies.filter((e) => e.tag !== 'boss');
    this.emit('boss', false);
    this.emit('sound', 'win');
    this.player.safe = 2;
    this.keep();
    this.say(TALK.bossDone);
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
    const s = this.save, list = [];
    const add = (o, label, id, reach = 58) => list.push({ x: o.x, y: o.y, label, id, reach });
    for (const n of this.folk) add(n, 'Reden', n.id);
    if (s.boss) add(this.boss, 'Reden', 'bollo', 74);
    add(POI.bench, 'Werkbank', 'bench', 74);
    add(POI.ship, 'Schiff', 'ship', 86);
    add({ x: POI.tower.x, y: POI.tower.y + 28 }, this.power === 3 && !s.done ? 'Leuchtturm starten' : 'Leuchtturm', 'tower', 105);
    RELAYS.forEach((r, i) => !s.relays[i] && add(r, this.ready(i) ? 'Reparieren' : 'Relais', `relay${i}`, 70));
    for (const o of SCANS) add(o, 'Scannen', `scan:${o.id}`, 52);
    return list;
  }
  spot() {
    let best = null, near = 1;
    for (const s of this.spots()) { const d = dist(s, this.player) / s.reach; if (d < near) { near = d; best = s; } }
    return best;
  }
  ready(i) { return i === 2 ? this.save.boss : this.orbsFor(i) >= NEED; }

  interact() {
    const at = this.spot(), s = this.save, p = this.player;
    if (!at) return;
    p.face = Math.atan2(at.y - p.y, at.x - p.x);
    this.emit('sound', 'click');
    const reward = (n, love = true) => { s.scrap += n; if (love) p.love = 3; this.emit('sound', 'reward'); this.emit('hearts', { x: p.x, y: p.y - 40 }); this.emit('note', `+${n} Schrottteile`); this.keep(); };
    if (at.id.startsWith('relay')) return this.useRelay(+at.id[5]);
    if (at.id.startsWith('scan:')) {
      const id = at.id.slice(5);
      p.ask = 2.5;
      this.emit('sound', 'scan');
      return this.say({ who: 'rover', pages: [SCAN_TEXT[id]] }, () => { if (!s.scans.includes(id)) { s.scans.push(id); reward(2, false); } });
    }
    const talk = {
      nimbus: () => {
        if (!s.intro) return this.say(TALK.intro, () => { s.intro = true; s.mug = Math.max(s.mug, 1); this.emit('note', 'Neue Aufgabe: Energie-Relais reparieren'); this.keep(); });
        if (s.mug === 2) return this.say(TALK.mugBack, () => { s.mug = 3; reward(12); });
        if (s.done) return this.say(TALK.nimbusDone);
        if (this.power === 3) return this.say(TALK.nimbusLate);
        if (!this.barrier) return this.say(TALK.gate);
        this.say(TALK.nimbusWait[this.hintNo++ % TALK.nimbusWait.length]);
      },
      moosbert: () => {
        if (s.garden === 0) return this.say(TALK.garden(s.bed), () => { s.garden = 1; this.emit('note', 'Neue Aufgabe: Moosberts Beet'); this.keep(); });
        if (s.garden === 2) return this.say(TALK.gardenAfter);
        if (!s.bed || s.moss.length < MOSS_NEEDED) return this.say(TALK.gardenWait(s.bed, s.moss.length));
        this.say(TALK.gardenDone, () => { s.garden = 2; reward(18); });
      },
      piep: () => {
        if (this.enemies.some((e) => e.tag === 'piep' && !e.dead)) return this.say(s.piep ? TALK.piepWait : TALK.piep, () => { s.piep = 1; this.keep(); });
        this.say(TALK.piepFree, () => {
          s.piep = 2;
          this.folk = this.folk.filter((n) => n.id !== 'piep');
          this.pal = new Companion(POI.piep.x, POI.piep.y);
          reward(8);
          this.emit('note', 'Piep begleitet dich jetzt');
        });
      },
      bollo: () => this.say(TALK.bossAfter),
      ship: () => this.say(TALK.ship),
      bench: () => { this.mode = 'bench'; this.emit('bench', true); },
      tower: () => {
        if (s.done) return this.say(TALK.towerDone);
        if (this.power < 3) return this.say(TALK.tower(this.power));
        this.startCut('end', END_CUT, { x: POI.tower.x + 40, y: POI.tower.y - 90 });
      },
    };
    talk[at.id]();
  }
  useRelay(i) {
    if (i === 2 && !this.save.boss) return this.say(TALK.relayGuard);
    if (!this.ready(i)) return this.say(TALK.relayNeed(NEED - this.orbsFor(i)));
    this.startCut('relay', RELAY_CUT, { x: RELAYS[i].x, y: RELAYS[i].y - 30 }, i);
  }

  closeBench() { this.mode = 'play'; this.emit('bench', false); }
  buy(id) {
    const u = UPGRADES.find((o) => o.id === id), s = this.save, cost = u.costs[s.up[id]];
    if (cost === undefined || s.scrap < cost) return false;
    s.scrap -= cost;
    s.up[id]++;
    if (id === 'cell') s.hp = maxHp(s);
    this.player.joy = 2;
    this.emit('sound', 'upgrade');
    this.keep();
    return true;
  }

  // ---------- Szenen ----------
  startCut(type, length, focus, i) { this.mode = 'cut'; this.cut = { type, length, focus, i, t: 0, done: new Set() }; this.shots = []; this.emit('cut', this.cut); }
  playCut(dt) {
    const c = this.cut, p = this.player, before = c.t;
    c.t += dt;
    p.vx = p.vy = p.kx = p.ky = p.dash = 0;
    for (const k of ['love', 'joy', 'ouch']) p[k] = Math.max(0, p[k] - dt);
    const at = (time, fn) => { if (before < time && c.t >= time) fn(); };
    if (c.type === 'relay') {
      const r = RELAYS[c.i];
      at(0.05, () => this.emit('sound', 'repair'));
      at(1.5, () => {
        this.save.relays[c.i] = true;
        this.save.hp = maxHp(this.save);
        p.love = 3.4;
        this.emit('sound', 'relay');
        this.emit('shake', 4);
        this.emit('burst', { x: r.x, y: r.y - 60, color: 'amber', n: 60, speed: 260 });
        this.emit('ring', { x: r.x, y: r.y - 10, color: 'amber', r: 260 });
        this.emit('hearts', { x: p.x, y: p.y - 40 });
        this.keep();
      });
      if (c.t >= c.length) {
        this.endCut();
        this.save.scrap += 10;
        this.emit('note', `${ZONES[r.zone].name}: Relais läuft wieder. +10 Schrottteile`);
        if (this.power === 3) this.emit('note', 'Alle Relais laufen. Starte den Leuchtturm!');
        else if (!this.barrier) this.emit('note', 'Die Barriere zur Alten Kuppel ist aus.');
        this.keep();
      }
    } else if (c.type === 'beam') {
      at(1.2, () => {
        p.x = POI.spawn.x;
        p.y = POI.spawn.y;
        p.face = p.look = Math.PI / 2;
        this.save.hp = maxHp(this.save);
        this.populate();
        if (this.pal) { this.pal.x = p.x - 40; this.pal.y = p.y; }
        this.emit('jump');
        this.emit('sound', 'beamIn');
        this.emit('ring', { x: p.x, y: p.y, color: 'ice', r: 90 });
      });
      if (c.t >= c.length) { this.endCut(); p.safe = 2; p.joy = 1.5; this.emit('note', 'Akku voll. Alles, was du gesammelt hast, ist noch da.'); this.keep(); }
    } else {
      at(0.7, () => this.gather());
      at(1.6, () => this.emit('sound', 'repair'));
      at(4.2, () => {
        this.save.done = true;
        for (const f of [p]) f.love = 12;
        this.emit('sound', 'finale');
        this.emit('shake', 5);
        this.emit('burst', { x: POI.tower.x, y: POI.tower.y - 268, color: 'amber', n: 90, speed: 320 });
        this.emit('ring', { x: POI.tower.x, y: POI.tower.y - 268, color: 'amber', r: 420 });
        this.keep();
      });
      for (const [time, line] of ENDING) at(time, () => this.emit('caption', line));
      for (let i = 0; i < 9; i++) at(5 + i * 1.2, () => this.emit('hearts', { x: 1500 + ((i * 73) % 200), y: 1130 + ((i * 31) % 60) }));
      if (c.t >= c.length) { this.endCut(); this.emit('end'); }
    }
  }
  /** Alle kommen zum Leuchtturm */
  gather() {
    const p = this.player;
    Object.assign(p, { x: 1540, y: 1175, face: -2.2, look: -2.2 });
    for (const n of this.folk) Object.assign(n, n.id === 'nimbus' ? { x: 1480, y: 1205 } : n.id === 'moosbert' ? { x: 1625, y: 1160 } : { x: 1580, y: 1215 });
    if (this.pal) { this.pal.x = 1580; this.pal.y = 1190; }
    Object.assign(this.boss, { x: 1700, y: 1130 });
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
    const s = this.save, p = this.player, side = [];
    if (s.mug === 1) side.push('Nimbus’ Kaffeebecher finden');
    if (s.mug === 2) side.push('Kaffeebecher zu Nimbus bringen');
    if (s.garden === 1) side.push(s.bed && s.moss.length >= MOSS_NEEDED ? 'Zurück zu Moosbert' : `Beet ${s.bed ? 'frei' : 'freiräumen'}, Sternenmoos ${Math.min(s.moss.length, MOSS_NEEDED)}/${MOSS_NEEDED}`);
    if (s.piep === 1) side.push('Piep vor den Käfern retten');
    let main, to;
    if (s.done) main = 'Der Leuchtturm leuchtet. Erkunde den Mond.';
    else if (!s.intro) { main = 'Sprich mit Nimbus auf der Landeplattform'; to = POI.nimbus; }
    else if (this.power === 3) { main = 'Starte den Leuchtturm'; to = POI.tower; }
    else if (!this.barrier) { main = s.boss ? 'Repariere das Relais in der Alten Kuppel' : 'Finde das letzte Relais in der Alten Kuppel'; to = p.y > 900 ? POI.barrier : s.boss ? RELAYS[2] : this.boss.calm ? POI.boss : null; }
    else {
      const open = [0, 1].filter((i) => !s.relays[i]);
      const i = open.sort((a, b) => dist(RELAYS[a], p) - dist(RELAYS[b], p))[0], n = this.orbsFor(i);
      if (n >= NEED) { main = `${ZONES[RELAYS[i].zone].name}: Bring die Orbs zum Relais`; to = RELAYS[i]; } else {
        main = `${ZONES[RELAYS[i].zone].name}: Energie-Orbs ${n}/${NEED}`;
        to = ORBS.filter((o, k) => o.relay === i && !s.orbs.includes(k)).sort((a, b) => dist(a, p) - dist(b, p))[0];
      }
    }
    return { main, to, side };
  }
}
