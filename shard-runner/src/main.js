import '@fontsource/saira-extra-condensed/latin-800.css';
import '@fontsource/saira-extra-condensed/latin-600.css';
import '@fontsource/saira/latin-400.css';
import '@fontsource/saira/latin-500.css';
import '@fontsource/saira/latin-600.css';
import './style.css';
import { clear, flash, pop } from './juice.js';
import * as THREE from 'three';
import { Arena } from './arena.js';
import { Sound } from './audio.js';
import { BOSSES } from './bosses.js';
import { FightCamera } from './camera.js';
import { Fight } from './combat.js';
import { createFigure } from './figures.js';
import { shared } from './glass.js';
import { Hazards } from './hazards.js';
import { Input } from './input.js';
import { BladeTrail, Debris, Flashes, Shots, Sparks } from './particles.js';
import { Hero } from './player.js';
import { Stage } from './stage.js';
import { read, save } from './store.js';
import { formatTime, UI } from './ui.js';

const CYAN = '#35cfff', AMBER = '#ffb347', RED = '#ff3a3a', WHITE = '#ffffff';
const AT = new THREE.Vector3();
const bestOf = (id) => +read(`zeit_${id}`) || 0;

class Game {
  constructor() {
    this.sound = new Sound();
    this.ui = new UI(BOSSES, {
      start: () => { this.rush = null; this.start(this.index); }, rush: () => this.startRush(), next: () => { this.select(Math.min(2, this.index + 1)); this.start(this.index); },
      resume: () => this.resume(), pause: () => this.pause(), restart: () => this.restart(), menu: () => this.menu(),
      mute: () => { this.sound.toggle(); this.options(); }, quality: () => { this.stage.nextMode(); this.options(); }, lock: () => this.key('lock'),
      select: (i) => { if (i !== this.index) { this.sound.click(); this.select(i); this.#exhibit(); } },
    });
    try { this.stage = new Stage(document.getElementById('view')); } catch (e) { console.error(e); this.ui.broken(); return; }
    const { scene, camera, renderer } = this.stage;
    document.body.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
    this.arena = new Arena(renderer, scene); this.stage.useFloor(this.arena);
    this.hero = new Hero(); this.hazards = new Hazards(); this.shots = new Shots();
    this.sparks = new Sparks(); this.debris = new Debris(this.arena.stone); this.flashes = new Flashes();
    this.edge = new BladeTrail('#35cfff', 0.5); this.arcs = new BladeTrail('#ff8a1e', 0.9);
    scene.add(this.hero.root, this.hazards.group, this.shots.group, this.sparks.mesh, this.debris.mesh, this.flashes.group, this.edge.mesh, this.arcs.mesh);
    this.eye = new FightCamera(camera);
    this.input = new Input({
      view: renderer.domElement, stick: this.ui.stick, buttons: this.ui.touchButtons,
      onAction: (a) => this.key(a), fighting: () => this.state === 'fight', onLook: (x, y) => { if (!this.fight.lock) this.eye.turn(x, y); },
    });

    this.time = 0; this.rush = null; this.lock = true;
    this.index = Math.max(0, BOSSES.findIndex((b) => b.id === read('boss')));
    this.options();
    for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => this.sound.unlock(), { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.sound.sleep(); } else if (this.sound.ctx) this.sound.unlock(); });
    addEventListener('blur', () => this.pause());
    // Esc gibt bei freier Kamera zuerst nur die Maus frei. Das soll auch die Pause sein.
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.state === 'fight' && !this.fight.lock) this.pause(); });

    this.menu();
    this.last = performance.now();
    renderer.setAnimationLoop((now) => this.frame(now));
  }

  options() { this.ui.options({ quality: this.stage.modeName, muted: this.sound.muted, lock: this.lock }); }
  select(i) { this.index = i; save('boss', BOSSES[i].id); this.ui.select(i, BOSSES.map((b) => bestOf(b.id)), bestOf('rush')); }

  // ---------- Ablauf ----------
  /** Stellt Boss und Arena auf. Zeichnet einmal alles, damit die Shader nicht erst im Kampf entstehen. */
  #setUp(def, intro) {
    this.fight = new Fight(def, { intro }); this.fight.lock = this.lock;
    if (this.figure) { this.stage.scene.remove(this.figure.root); this.figure.dispose(); }
    this.figure = createFigure(def); this.stage.scene.add(this.figure.root);
    this.arena.theme(def); this.hero.reset(); this.arcs.fresh = this.edge.fresh = true; this.arcs.alpha = this.edge.alpha = 0;
    this.arcs.u.uTone.value.set(def.heat);
    this.sparks.life.fill(0); for (const d of this.debris.list) d.life = 0; for (const f of this.flashes.list) f.t = 1;
    if (!this.warm) this.#warmUp();
  }
  #warmUp() {
    this.warm = true;
    const { scene } = this.stage, hidden = [];
    scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    this.eye.showcase(this.fight.def, 0, 0); this.stage.render();
    for (const o of hidden) o.visible = false;
  }

  #exhibit() {
    this.ui.dim(true); clearTimeout(this.swap);
    this.swap = setTimeout(() => { this.#setUp(BOSSES[this.index], 99); this.fight.boss.z = 0; this.eye.fresh = true; this.ui.dim(false); }, this.figure ? 170 : 0);
  }
  menu() {
    this.state = 'menu'; clear(); this.rush = null; this.pending = null; this.input.release(); this.#freeMouse();
    clearTimeout(this.ending);
    this.select(this.index); this.ui.screen('menu');
    clearTimeout(this.swap); this.#setUp(BOSSES[this.index], 99); this.fight.boss.z = 0; this.eye.fresh = true; this.ui.dim(false);
  }

  startRush() { this.rush = { i: 0, time: 0, tries: 1, parry: 0, perfect: 0, hurt: 0 }; this.select(0); this.start(0); }
  start(i, quick = false) {
    clearTimeout(this.swap); clearTimeout(this.ending); this.ui.dim(false);
    const def = BOSSES[i]; this.pending = null; clear();
    this.#setUp(def, quick ? 0.45 : 1.9);
    this.eye.reset(); this.quick = quick; this.state = 'fight'; this.input.release();
    this.ui.begin(def); this.ui.entry(!quick); this.ui.screen('fight');
    if (!quick) this.sound.horn(0);
    if (!this.lock) this.#grabMouse();
  }
  /** Sofort neu. Im Boss-Rush zählt die Zeit des Versuchs weiter mit. */
  restart() {
    if (!['fight', 'pause', 'result'].includes(this.state)) return;
    if (this.rush?.done) return this.startRush();
    if (this.rush) { this.#bank(); this.rush.tries++; this.start(this.rush.i, true); } else this.start(this.index, true);
  }
  #bank() { const r = this.rush, c = this.fight.count; if (this.fight.banked) return; this.fight.banked = true; r.time += this.fight.time; r.parry += c.parry; r.perfect += c.perfect; r.hurt += c.hurt; }

  pause() { if (this.state !== 'fight') return; this.state = 'pause'; this.input.release(); this.#freeMouse(); this.ui.screen('pause'); }
  resume() { if (this.state !== 'pause') return; this.state = 'fight'; this.ui.screen('fight'); if (!this.lock) this.#grabMouse(); if (this.pending) { this.ending = setTimeout(this.pending, 500); this.pending = null; } }
  #grabMouse() { if (!document.body.classList.contains('touch')) { try { this.stage.renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch { /* dann eben ohne */ } } }
  #freeMouse() { if (document.pointerLockElement) document.exitPointerLock(); }

  key(a) {
    if (a === 'mute') { this.sound.toggle(); this.options(); }
    else if (a === 'restart') this.restart();
    else if (a === 'pause') { if (this.state === 'fight') this.pause(); else this.resume(); }
    else if (this.state !== 'fight') return;
    else if (a === 'lock') {
      this.lock = this.fight.lock = !this.lock; this.options(); this.sound.click();
      if (this.lock) this.#freeMouse(); else this.#grabMouse();
      this.ui.call(this.lock ? 'Lock-On' : 'Freie Kamera');
    } else this.fight.press(a);
  }

  #end(won) {
    const f = this.fight, def = f.def, c = f.count;
    if (won && !this.rush) { const old = bestOf(def.id); if (!old || f.time < old) save(`zeit_${def.id}`, f.time.toFixed(2)); f.record = !old || f.time < old; }
    if (this.rush) this.#bank();
    clearTimeout(this.ending);
    const finish = () => {
      if (this.state === 'pause') { this.pending = finish; return; } // erst nach der Pause weiter
      this.#freeMouse(); this.input.release();
      const stats = (o) => [['Paraden', o.parry], ['Perfekt ausgewichen', o.perfect], ['Treffer kassiert', o.hurt]];
      if (won && this.rush && this.rush.i < 2) { this.rush.i++; this.select(this.rush.i); this.start(this.rush.i); return; }
      this.state = 'result';
      if (won && this.rush) {
        const r = this.rush, old = bestOf('rush'), record = !old || r.time < old; r.done = true;
        if (record) save('zeit_rush', r.time.toFixed(2));
        this.ui.result({ title: 'Alle drei gefallen', text: `${formatTime(r.time)}${record ? ', deine neue Bestzeit.' : `, Bestzeit ${formatTime(old)}.`}`, stats: [['Versuche', r.tries], ...stats(r)], again: 'Boss-Rush neu starten' });
      } else if (won) {
        this.ui.result({ title: `${def.name} zerschlagen`, text: `${formatTime(f.time)}${f.record ? ', deine neue Bestzeit.' : `, Bestzeit ${formatTime(bestOf(def.id))}.`}`, stats: stats(c), next: this.index < 2 ? `Weiter zu ${BOSSES[this.index + 1].name}` : null, again: 'Nochmal kämpfen' });
      } else {
        const all = def.phases.reduce((s, p) => s + p.hp, 0), left = f.boss.hp + def.phases.slice(f.boss.phase + 1).reduce((s, p) => s + p.hp, 0);
        this.ui.result({ title: 'Gefallen', text: `${def.name} hatte noch ${Math.max(1, Math.round((left / all) * 100))} % Leben, Phase ${f.boss.phase + 1} von ${def.phases.length}.`, stats: stats(c), again: 'Nochmal versuchen' });
      }
    };
    this.ending = setTimeout(finish, won ? 3100 : 1900);
  }

  // ---------- Bild für Bild ----------
  frame(now) {
    const ms = now - this.last; this.last = now;
    this.tick(Math.min(ms / 1000, 0.05)); // nach einem Hänger geht es ruhig weiter, nichts wird nachgeholt
    if (this.state !== 'pause') this.stage.measure(ms);
  }

  tick(dt) {
    if (this.state === 'pause') { this.sound.play(0); if (!this.still) { this.still = true; this.stage.render(); } return; }
    this.still = false;
    const f = this.fight, frozen = f.freeze > 0;
    if (this.state === 'menu') { this.time += dt; shared.time.value = this.time % 900; this.#showcase(dt); this.stage.render(); return; }

    if (this.state === 'fight') {
      const [x, y] = this.input.axis(), s = Math.sin(this.eye.yaw), c = Math.cos(this.eye.yaw);
      f.input.x = s * y - c * x; f.input.z = c * y + s * x;
      if (this.input.slashing && !f.player.want) f.press('slash');
    } else f.input.x = f.input.z = 0;

    const intro = f.state === 'intro';
    f.update(dt);
    // Bei Hit-Stop steht alles, in der Zeitlupe laufen auch Figuren und Funken langsamer
    const flow = frozen ? 0 : dt * (f.slow > 0 ? (f.state === 'fight' ? 0.35 : 0.4) : 1);
    this.time += dt; shared.time.value = this.time % 900;
    this.#events();

    this.hero.update(frozen ? 0 : dt * (f.slow > 0 ? 0.6 : 1), f);
    this.figure.update(flow, f.boss);
    this.#trails(flow, f);
    this.hazards.update(f); this.shots.update(f.bullets);
    this.sparks.update(flow); this.debris.update(flow); this.flashes.update(dt * (f.slow > 0 ? 0.6 : 1), this.stage.camera);
    if (intro && !this.quick && f.intro > 0.75) this.eye.entrance(f, 1.9 - f.intro, dt, this.time);
    else { if (intro || f.clock < 2.6) this.ui.entry(intro && !this.quick && f.intro > 0.2); this.eye.follow(f, dt, this.time); }
    const p = f.player, b = f.boss, gone = f.state === 'won';
    this.arena.update(dt, { x: p.x, z: p.z, glow: p.counter > 0 ? 1.7 : 1 }, { x: b.x, z: b.z, glow: gone ? 0 : 0.7 + b.phase * 0.25, size: gone ? 0.01 : f.def.id === 'titan' ? 4 : 2.2 }, b.phase / 2, this.sound.pulse);
    this.sound.play(this.state === 'result' || f.state === 'lost' || f.state === 'won' ? 1 : intro ? 1 : 2 + b.phase);
    if (this.state === 'fight') this.ui.hud(f, f.time + (this.rush && !f.banked ? this.rush.time : 0), dt);
    this.stage.render();
  }

  #showcase(dt) {
    const f = this.fight, b = f.boss; f.clock += dt; b.dir = 0.15; b.state = 'intro'; b.step(dt);
    this.figure.update(dt, b); this.hero.root.visible = false;
    this.eye.showcase(f.def, this.time, dt);
    this.arena.update(dt, { x: 0, z: 40, glow: 0 }, { x: 0, z: 0, glow: 1, size: f.def.id === 'titan' ? 4 : 2.2 }, 0.3, 0, 0);
    this.edge.mesh.visible = this.arcs.mesh.visible = false; this.shots.update([]); this.hazards.update(f);
    this.sound.play(1);
  }

  #trails(dt, f) {
    this.hero.root.visible = true;
    const p = f.player, a = f.boss.anim;
    this.edge.update(dt, this.hero.blade, p.state === 'slash' || p.state === 'lance');
    if (this.figure.blade && !this.figure.pieces) this.arcs.update(dt, this.figure.blade, a.hit > 0 && a.t > a.wind * 0.86 && a.t < a.wind + a.hit + 0.12 && !['stagger', 'roar'].includes(a.name));
    else this.arcs.mesh.visible = false;
  }

  #events() {
    const { sound, eye, sparks, debris, flashes, ui, fight: f } = this;
    for (const e of f.events.splice(0)) switch (e.type) {
      case 'fight': ui.entry(false); break;
      case 'swing': sound.swing(e.stage); this.hero.arc.fire(e.stage, f.player.counter > 0); break;
      case 'lance': sound.lance(); eye.kick(0.25); flashes.fire('star', { x: e.x, y: 1.3, z: e.z }, 1.3, CYAN, 0.2); sparks.burst({ x: e.x, y: 1.3, z: e.z }, 14, CYAN, { speed: 6, push: { x: Math.sin(e.dir) * 12, z: Math.cos(e.dir) * 12 } }); break;
      case 'dash': sound.dash(); eye.kick(0.35); sparks.burst({ x: e.x, y: 0.9, z: e.z }, 26, CYAN, { speed: 4, up: 1.5, life: 0.5, fall: 3, spread: 0.7, push: { x: Math.sin(e.dir) * 7, z: Math.cos(e.dir) * 7 } }); break;
      case 'perfect':
        sound.perfect(); ui.flash('perfectVeil'); ui.call('Perfekt', 'cyan'); eye.kick(1);
        flashes.fire('floor', e, 5.5, '#1b8fc4', 0.55);
        sparks.burst({ x: e.x, y: 1.1, z: e.z }, 46, CYAN, { speed: 11, up: 2, life: 0.8, fall: 2, spread: 0.9 }); break;
      case 'guard': sound.guard(); break;
      case 'parry': {
        if (e.melee) flash('#ffb347', 0.55);
        const at = { x: e.x, y: 1.35, z: e.z }; sound.clang(e.melee); eye.jolt(e.melee ? 0.55 : 0.2); eye.kick(e.melee ? 0.7 : 0.2);
        flashes.fire('star', at, e.melee ? 3.4 : 1.7, AMBER, e.melee ? 0.32 : 0.2); if (e.melee) { flashes.fire('ring', at, 2.4, WHITE, 0.32); ui.call('Pariert', 'amber'); }
        sparks.burst(at, e.melee ? 90 : 24, AMBER, { speed: e.melee ? 15 : 8, up: 4, life: 0.7 }); break;
      }
      case 'hit': {
        sound.hit(e.heavy, e.counter, e.dull); eye.jolt(e.counter ? 0.55 : e.heavy ? 0.32 : 0.08);
        this.#damage(e);
        if (e.counter) flash('#ffb347', 0.4, 300);
        const c = e.dull ? '#aab4cc' : e.counter ? AMBER : CYAN;
        flashes.fire('star', e, e.counter ? 3 : e.heavy ? 2 : 1.1, c, e.heavy ? 0.24 : 0.16);
        sparks.burst(e, e.counter ? 70 : e.heavy ? 42 : 16, c, { speed: e.heavy ? 12 : 8, up: 3 });
        if (!e.dull) debris.burst(e, e.counter ? 9 : e.heavy ? 5 : 2, { speed: 5, size: 0.17 });
        break;
      }
      case 'ward': sparks.burst(e, 8, '#8a93a8', { speed: 6 }); sound.empty(); break;
      case 'part': sound.shatter(); eye.jolt(0.7); debris.burst(e, 22, { speed: 9, size: 0.34, up: 8 }); sparks.burst(e, 80, f.def.heat, { speed: 15, life: 0.9 }); flashes.fire('star', e, 5, f.def.accent, 0.4); break;
      case 'stagger': sound.stagger(); eye.jolt(0.5); ui.call(f.def.id === 'titan' ? 'Der Kern liegt frei' : 'Gebrochen', 'amber'); flashes.fire('floor', e, 7, AMBER, 0.6); break;
      case 'phase': sound.horn(e.phase); eye.jolt(0.8); ui.call(`Phase ${e.phase + 1}`, 'boss'); debris.burst({ x: e.x, y: f.def.focus, z: e.z }, 26, { speed: 10, size: 0.36, up: 9 }); sparks.burst({ x: e.x, y: f.def.focus, z: e.z }, 120, f.def.heat, { speed: 18, life: 1.1, fall: 6 }); flashes.fire('floor', e, 15, f.def.accent, 0.9); break;
      case 'phaseStart': sound.slam(1.2); eye.jolt(0.9); flashes.fire('floor', f.boss, 21, f.def.accent, 0.8); break;
      case 'hurt': sound.hurt(); ui.flash('hurtVeil'); eye.jolt(0.4 + e.dmg / 40); sparks.burst({ x: e.x, y: 1.2, z: e.z }, 34, RED, { speed: 9 }); break;
      case 'empty': sound.empty(); break;
      case 'wave': eye.jolt(0.22); break;
      case 'strike': this.#impact(e.zone); break;
      case 'beam': sound.beam(); eye.jolt(0.2); break;
      case 'cue': if (e.name === 'slam') eye.jolt(0.35 * e.power); sound[e.name]?.(e.power); break;
      case 'fade': sparks.burst(e, 2, AMBER, { speed: 3, up: 1, life: 0.4 }); break;
      case 'won':
        sound.shatter(); sound.win(); this.figure.shatter(); eye.jolt(1.1); ui.flash('perfectVeil'); ui.call('Zerschlagen', 'cyan');
        for (const y of [1, f.def.focus, f.def.focus * 1.5]) { sparks.burst({ x: e.x, y, z: e.z }, 120, f.def.heat, { speed: 20, life: 1.4, fall: 9 }); debris.burst({ x: e.x, y, z: e.z }, 28, { speed: 10, size: 0.42, up: 8 }); }
        flashes.fire('star', { x: e.x, y: f.def.focus, z: e.z }, 12, f.def.accent, 0.7); flashes.fire('floor', e, 20, f.def.accent, 1); this.#end(true); break;
      case 'lost': sound.lose(); this.#end(false); break;
    }
  }

  /** Schadenszahl an der Trefferstelle. Grau heißt: prallt fast ab. */
  #damage(e) {
    AT.set(e.x, e.y ?? 1.4, e.z).project(this.stage.camera);
    if (AT.z > 1 || Math.abs(AT.x) > 1 || Math.abs(AT.y) > 1) return;
    const color = e.dull ? '#aab4cc' : e.counter ? '#ffd083' : e.heavy ? '#ffffff' : '#a5ebff';
    pop(String(Math.max(1, Math.round(e.dmg))), color, (AT.x + 1) / 2 + (Math.random() - 0.5) * 0.04, (1 - AT.y) / 2 + (Math.random() - 0.5) * 0.04, e.counter ? 48 : e.heavy ? 38 : 26);
  }

  /** Einschlag einer Warnzone: Funken dort, wo die Waffe trifft */
  #impact(z) {
    const { sound, eye, sparks, debris } = this, line = z.shape === 'line', far = line ? z.len * 0.7 : z.half < 3 ? z.r * 0.6 : 0;
    const at = { x: z.x + Math.sin(z.dir ?? 0) * far, y: 0.2, z: z.z + Math.cos(z.dir ?? 0) * far };
    if (z.half < 3 && !line) { sound.swing(2); sparks.burst(at, 20, this.fight.def.heat, { speed: 9, up: 3, spread: 2.5 }); eye.jolt(0.15); return; }
    sound.slam(z.rain ? 0.5 : 0.9); eye.jolt(z.rain ? 0.14 : 0.4);
    sparks.burst(at, z.rain ? 22 : 46, this.fight.def.heat, { speed: 12, up: 7, spread: 0.8 }); debris.burst(at, z.rain ? 3 : 8, { speed: 6, size: 0.2, up: 7 });
    this.flashes.fire('floor', at, z.rain ? 3 : 5, this.fight.def.accent, 0.35);
  }
}

const game = new Game();
if (import.meta.env.DEV) window.game = game; // nur beim Entwickeln: Zugriff aus der Konsole
if (import.meta.env.DEV) window.THREE = THREE;
