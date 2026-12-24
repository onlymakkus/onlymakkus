import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700-italic.css';
import '@fontsource/martian-mono/latin-500.css';
import './style.css';
import { clear, flash, pop } from './juice.js';
import * as THREE from 'three';
import { Sound } from './audio.js';
import { ChaseCamera } from './camera.js';
import { createSpeedLines, Sparks, Trail, Waves } from './effects.js';
import { ghostAt, loadBest, loadOpen, modeOf, read, Recorder, saveBest, saveOpen, write } from './ghost.js';
import { shared } from './glow.js';
import { Input } from './input.js';
import { COURSES } from './levels.js';
import { Sim, STEP } from './physics.js';
import { Marker, Runner } from './player.js';
import { Stage } from './stage.js';
import { UI } from './ui.js';
import { createSky, World } from './world.js';

const FOLLOW = 'om_signal_kamera', MOUSE = 'om_signal_maus', COURSE = 'om_signal_kurs';
const SPEEDS = [['normal', 1], ['schnell', 1.6], ['langsam', 0.6]];
const CYAN = new THREE.Color('#38dcff'), AMBER = new THREE.Color('#ffab2e'), RED = new THREE.Color('#ff3546'), BLUE = new THREE.Color('#5a9dff'), PALE = new THREE.Color('#bff3ff');
const NECK = new THREE.Vector3();

class Game {
  constructor() {
    this.sound = new Sound();
    this.ui = new UI({
      start: () => this.start(), resume: () => this.resume(), pause: () => this.pause(), restart: () => this.restart(), menu: () => this.menu(), next: () => this.next(),
      select: (i) => this.select(i), mute: () => { this.sound.toggle(); this.options(); },
      follow: () => { this.eye.follow = !this.eye.follow; write(FOLLOW, this.eye.follow ? '1' : '0'); this.options(); },
      mouse: () => { this.speed = (this.speed + 1) % 3; this.input.mouse = SPEEDS[this.speed][1]; write(MOUSE, SPEEDS[this.speed][0]); this.options(); },
      quality: () => { this.stage.nextMode(); this.options(); },
    });
    try { this.stage = new Stage(this.ui.view); } catch (e) { console.error(e); this.ui.broken(); return; }
    this.input = new Input({
      canvas: this.ui.view, stick: this.ui.stick, jump: this.ui.jumpBtn, dash: this.ui.dashBtn,
      running: () => this.playing, onAction: (a) => this.action(a),
      onLock: (on) => { if (!on && this.playing) this.pause(); },
    });
    this.eye = new ChaseCamera(this.stage.camera);
    this.eye.follow = read(FOLLOW) !== '0';
    this.speed = Math.max(0, SPEEDS.findIndex(([n]) => n === read(MOUSE))); this.input.mouse = SPEEDS[this.speed][1];

    this.sky = createSky();
    this.runner = new Runner(); this.ghost = new Runner({ ghost: true }); this.marker = new Marker();
    this.scarf = new Trail(0.13, 1.6); this.heel = new Trail(0.035);
    this.sparks = new Sparks(); this.waves = new Waves(); this.lines = createSpeedLines();
    this.stage.camera.add(this.lines.mesh);
    this.actors = [this.runner.root, this.marker.ring, this.marker.line, this.scarf.mesh, this.heel.mesh, this.sparks.mesh, this.waves.mesh];
    this.stage.scene.add(this.sky, this.ghost.root, ...this.actors);
    this.recorder = new Recorder();
    this.clock = 0; this.pose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vy: 0, mode: 'ground', spin: 0 };

    this.open = Math.min(COURSES.length, loadOpen());
    this.bests = COURSES.map((c) => loadBest(c.id));
    this.index = Math.min(this.open - 1, Math.max(0, COURSES.findIndex((c) => c.id === read(COURSE))));
    this.options();

    for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => this.sound.unlock(), { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.sound.sleep(); } else if (this.sound.ctx) this.sound.unlock(); });
    addEventListener('blur', () => this.pause());

    this.load(); this.menu();
    this.last = performance.now();
    this.stage.renderer.setAnimationLoop((now) => this.frame(now));
  }

  get playing() { return this.state === 'ready' || this.state === 'run'; }
  get course() { return COURSES[this.index]; }
  options() { this.ui.options({ follow: this.eye.follow, mouse: SPEEDS[this.speed][0], quality: this.stage.modeName, muted: this.sound.muted }); }

  // ---------- Ablauf ----------
  select(i) {
    if (i === this.index || i >= this.open) return;
    this.index = i; this.sound.click(); write(COURSE, this.course.id);
    this.ui.select(i, this.course, this.bests[i]);
    this.ui.dim(true); clearTimeout(this.swap);
    this.swap = setTimeout(() => this.load(), 200);
  }

  load() {
    clearTimeout(this.swap); this.swap = 0;
    if (this.world) { this.stage.scene.remove(this.world.group); this.world.dispose(); }
    this.world = new World(this.course); this.sim = new Sim(this.course);
    this.stage.scene.add(this.world.group); this.stage.mood(this.course.sky);
    this.spots = new Map(this.course.route.map((p, i) => [p.block, i]).filter(([b]) => b !== undefined));
    this.rings = new Map(this.course.route.map((p, i) => [p.ring, i]).filter(([r]) => r !== undefined));
    // Einmal alles zeichnen, damit die Shader nicht erst mitten im Lauf übersetzt werden
    this.#place(); this.#draw(0, 1);
    for (const o of [...this.actors, this.ghost.root]) o.visible = true;
    this.lines.update(0, 0.5); this.sparks.mesh.visible = this.waves.mesh.visible = true;
    this.stage.render();
    this.ui.dim(false);
  }

  menu() {
    this.state = 'menu'; clear(); this.input.release(); this.input.unlock();
    this.ui.courses(COURSES, this.bests, this.open, this.index);
    this.ui.screen('menu');
  }
  start() { if (this.swap) this.load(); this.input.lock(); this.begin(); }
  next() {
    if (this.state !== 'result' || this.index + 1 >= this.open || this.index + 1 >= COURSES.length) return;
    this.index++; write(COURSE, this.course.id); this.load(); this.input.lock(); this.begin();
  }
  restart() {
    if (this.playing) this.begin();
    else if (this.state === 'pause' || this.state === 'result') { this.input.lock(); this.begin(); }
  }

  /** Alles auf Anfang. Gebaut wird nichts neu, deshalb gibt es keine Ladezeit. */
  begin() {
    this.sim.reset(); this.recorder.reset(); clear();
    this.best = this.bests[this.index];
    const held = this.playing ? [...this.input.held] : [];
    this.input.release(); held.forEach((c) => this.input.held.add(c)); // wer W hält, läuft nach dem Neustart sofort weiter
    this.state = 'ready'; this.owed = 0;
    this.ui.newTargets(); this.ui.begin(this.course, this.best);
    this.#place(); this.world.arrive(false);
    this.ui.screen('run'); this.#hint(0);
  }
  #place() {
    const { sim } = this;
    this.from = { x: sim.x, y: sim.y, z: sim.z }; this.at = 0;
    this.runner.reset(sim.yaw); this.ghost.reset(sim.yaw); this.eye.reset(sim);
    this.sparks.clear(); this.waves.clear(); this.fresh = true; this.ghostAlpha = 0; this.dashLine = 0; this.flash = 0;
  }

  pause() {
    if (!this.playing) return;
    this.before = this.state; this.state = 'pause';
    this.input.release(); this.input.unlock(); this.ui.screen('pause');
  }
  resume() { if (this.state === 'pause') { this.state = this.before; this.input.lock(); this.ui.screen('run'); } }
  action(name) {
    if (name === 'mute') { this.sound.toggle(); this.options(); }
    if (name === 'restart') this.restart();
    if (name === 'next') this.next();
    if (name === 'pause') { if (this.playing) this.pause(); else this.resume(); }
  }

  // ---------- Bild für Bild ----------
  frame(now) {
    const ms = now - this.last; this.last = now;
    this.tick(Math.min(ms / 1000, 0.05)); // nach einem Hänger geht es ruhig weiter, nichts wird nachgeholt
    if (this.state !== 'pause') this.stage.measure(ms);
  }

  tick(dt) {
    if (this.state === 'pause') { this.sound.drive(0, false); if (!this.frozen) { this.frozen = true; this.stage.render(); } return; }
    this.frozen = false; this.clock += dt; shared.uTime.value = this.clock % 900;
    if (this.state === 'menu') this.#menu();
    else {
      this.stage.haze(0.0085);
      this.#run(dt); this.#draw(dt, this.state === 'run' ? this.owed / STEP : 1);
    }
    this.sky.position.copy(this.stage.camera.position);
    this.stage.render();
  }

  #menu() {
    for (const o of [...this.actors, this.ghost.root, this.lines.mesh]) o.visible = false;
    this.sound.drive(0, false); this.stage.haze(0.0032);
    this.world.update(this.sim, this.clock, this.clock);
    const wide = innerWidth > 860;
    this.eye.overview(this.world, this.course, this.clock, wide ? [0.2, 0] : [0, 0.2]);
  }

  #run(dt) {
    const { sim, input, eye } = this;
    const look = input.takeLook();
    if (this.playing) eye.turn(look.x, look.y);
    const { x, y } = input.move, s = Math.sin(eye.yaw), c = Math.cos(eye.yaw);
    const now = { mx: x * c - y * s, mz: -x * s - y * c, jump: input.jumping, hop: false, dash: false };
    if (this.state === 'ready' && (x || y || input.hop || input.burst)) { this.state = 'run'; this.recorder.add(sim); }
    if (this.state !== 'run') return;
    this.owed += dt;
    while (this.owed >= STEP && this.state === 'run') {
      this.owed -= STEP;
      this.from.x = sim.x; this.from.y = sim.y; this.from.z = sim.z;
      now.hop = input.hop; now.dash = input.burst; input.hop = input.burst = false;
      sim.step(now);
      this.recorder.add(sim);
      if (sim.block && this.spots.has(sim.block.id)) this.at = this.spots.get(sim.block.id);
      if (sim.events.length) this.#events();
    }
  }

  #events() {
    const { sim, sound, sparks, waves, eye, runner } = this, { x, y, z } = sim, back = [sim.vx * 0.25, 0, sim.vz * 0.25];
    for (const e of sim.events.splice(0)) switch (e.type) {
      case 'jump': sound.jump(); waves.add(x, y, z, 1.1, 0.3); sparks.burst(8, x, y, z, { color: PALE, spread: 4, lift: 2, life: 0.3 }); break;
      case 'double': sound.double(); waves.add(x, y, z, 1.7, 0.38); sparks.burst(16, x, y + 0.3, z, { color: CYAN, spread: 6, lift: -3, life: 0.35, pull: 6 }); break;
      case 'dash':
        sound.dash(); eye.kick(1); this.dashLine = 1; this.flash = 1; flash('#ffab2e', 0.28, 280);
        for (let i = 0; i < 22; i++) sparks.emit(x + (Math.random() - 0.5) * 0.7, y + 0.3 + Math.random() * 1.2, z + (Math.random() - 0.5) * 0.7, sim.vx * (0.1 + Math.random() * 0.5), 0, sim.vz * (0.1 + Math.random() * 0.5), i % 3 ? AMBER : PALE, 0.3, 0);
        break;
      case 'land': {
        const p = Math.min(1, e.impact / 34);
        runner.land(e.impact); sound.land(p);
        if (p > 0.25) { waves.add(x, y, z, 0.9 + p * 1.4, 0.35); sparks.burst(Math.round(4 + p * 14), x, y, z, { color: PALE, spread: 5, lift: 2.5, life: 0.3, base: back }); }
        if (p > 0.6) eye.jolt(p * 0.5);
        this.#hint(e.block.id);
        break;
      }
      case 'pad':
        this.at = this.spots.get(e.pad.block); this.world.padHit(e.pad, this.clock);
        sound.pad(); eye.kick(0.55); runner.land(20); waves.add(x, y, z, 3, 0.5);
        pop('Schub', '#8ff0ff'); flash('#38dcff', 0.5);
        sparks.burst(46, x, y, z, { color: CYAN, spread: 3.5, lift: 17, life: 0.75, ring: 1.1, pull: 24 });
        this.#hint(e.pad.block); break;
      case 'ring': {
        const r = this.course.rings[e.index]; this.at = this.rings.get(e.index);
        sound.ring(); eye.kick(0.3); this.flash = 1; pop('Dash bereit', '#9cc4ff'); flash('#5a9dff', 0.45);
        const rx = Math.cos(r.yaw), rz = -Math.sin(r.yaw);
        for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.2832, c = Math.cos(a), s = Math.sin(a); sparks.emit(r.x + rx * c * 1.75, r.y + s * 1.75, r.z + rz * c * 1.75, rx * c * 5 + sim.vx * 0.3, s * 5, rz * c * 5 + sim.vz * 0.3, i % 2 ? BLUE : PALE, 0.5, 3); }
        break;
      }
      case 'crack': sound.crack(); break;
      case 'break': { const b = e.block; if (Math.hypot(b.x - x, b.z - z) < 45) { sound.shatter(); sparks.burst(26, b.x, b.y - 0.4, b.z, { color: AMBER, spread: 5, lift: 1, life: 0.6, ring: b.hx }); } break; }
      case 'gate': {
        const g = this.course.gates[e.index], old = this.best?.splits[e.index];
        sound.gate(); waves.add(g.x, g.y, g.z, 4, 0.6);
        flash(old === undefined || old === null ? '#38dcff' : e.time < old ? '#5dffb0' : '#ff6a78', 0.45, 550);
        sparks.burst(30, g.x, g.y, g.z, { color: CYAN, spread: 2, lift: 8, life: 0.7, ring: g.half, pull: 8 });
        this.ui.split(e.index, e.time, old === undefined || old === null ? null : e.time - old);
        break;
      }
      case 'die': flash('#ff3546', 0.75, 600); pop(e.cause === 'laser' ? 'Laser' : 'Absturz', '#ff8a94', 0.5, 0.42, 42); sound.die(e.cause === 'laser'); eye.jolt(e.cause === 'laser' ? 1 : 0.3); sparks.burst(60, x, y + 0.8, z, { color: e.cause === 'laser' ? RED : CYAN, spread: 9, lift: 5, life: 0.5 }); break;
      case 'spawn':
        this.from.x = x; this.from.y = y; this.from.z = z; this.fresh = true;
        this.at = sim.gate < 0 ? 0 : this.spots.get(this.course.gates[sim.gate].block);
        runner.reset(sim.yaw); eye.jump(sim); sound.spawn(); waves.add(x, y, z, 1.6, 0.4); this.flash = 1;
        break;
      case 'finish': this.#finish(); break;
    }
  }

  #finish() {
    const { sim, index, course, best } = this, f = course.finish;
    this.state = 'result'; this.finishedAt = this.clock; this.input.release(); this.input.unlock();
    this.recorder.add({ ...sim, t: 1e9, dashing: 0, spin: 0 });
    const run = saveBest(course.id, sim, this.recorder, best);
    if (run) this.bests[index] = run;
    let unlocked = null;
    if (index + 2 > this.open && index + 1 < COURSES.length) { this.open = index + 2; saveOpen(this.open); unlocked = COURSES[index + 1]; }
    flash(run ? '#ffd27a' : '#38dcff', 0.85, 1100);
    this.sound.finish(!!run); this.eye.kick(0.8); this.world.arrive(true); this.ui.hint(null);
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 6.2832, c = Math.cos(a), s = Math.sin(a), rx = Math.cos(f.yaw), rz = -Math.sin(f.yaw);
      this.sparks.emit(f.x + rx * c * 2.5, f.y + 2.75 + s * 2.5, f.z + rz * c * 2.5, rx * c * 7 + (Math.random() - 0.5) * 9, s * 7 + 2, rz * c * 7 + (Math.random() - 0.5) * 9, i % 3 ? CYAN : AMBER, 1.1, 5);
    }
    this.ui.result({ course, time: sim.time, before: best, record: !!run, deaths: sim.deaths, next: index + 1 < Math.min(this.open, COURSES.length) ? COURSES[index + 1] : null, unlocked });
    this.ui.screen('result');
  }

  /** Hinweise nur, solange es für den Kurs noch keine Zeit gibt */
  #hint(block) {
    if (this.best) return;
    const h = this.course.hints.find((o) => o.block === block);
    if (h) { this.ui.hint(h); this.hintUntil = this.clock + 7; }
  }

  #draw(dt, blend) {
    const { sim, from, pose, runner, eye, state } = this, live = !sim.dead;
    const x = from.x + (sim.x - from.x) * blend, y = from.y + (sim.y - from.y) * blend, z = from.z + (sim.z - from.z) * blend;
    const time = Math.max(0, sim.t - STEP * (1 - blend)), done = state === 'result';
    const speed = state === 'run' && live ? Math.hypot(sim.vx, sim.vz) : 0;
    Object.assign(pose, { x, y, z, yaw: sim.yaw, speed, vy: sim.vy, mode: done ? 'ground' : modeOf(sim), spin: 1 - sim.spin / 0.42 });
    if (done) { const g = sim.below(x, y, z); if (g !== null) pose.y = from.y = sim.y = Math.max(g, y - 14 * dt); }

    this.world.update(sim, time, this.clock);
    runner.root.visible = live; this.scarf.mesh.visible = this.heel.mesh.visible = true;
    runner.update(dt, pose, this.clock);
    this.flash *= Math.exp(-7 * dt);
    const u = runner.material.uniforms, tint = sim.dashes > 0 ? CYAN : AMBER; // Leuchtfarbe zeigt, ob der Dash bereit ist
    u.uTint.value.lerp(tint, 1 - Math.exp(-18 * dt)); u.uFlash.value = this.flash;
    this.marker.update(x, pose.y, z, live && !done ? sim.below(x, y, z) : null);

    runner.root.updateMatrixWorld(true);
    NECK.setFromMatrixPosition(runner.bones[2].matrixWorld);
    if (this.fresh) { this.scarf.reset(NECK); this.heel.reset(NECK); }
    const cam = this.stage.camera.position, run = Math.min(1, speed / 11);
    const heat = sim.dashing > 0 ? AMBER : tint;
    this.scarf.update(NECK, cam, dt, live ? 0.45 + run * 0.5 : 0, heat, this.clock);
    NECK.setFromMatrixPosition(runner.bones[8].matrixWorld);
    this.heel.update(NECK, cam, dt, live ? run * 0.7 : 0, heat, this.clock);
    this.fresh = false;

    this.#ghost(dt, x, y, z);
    this.sparks.update(dt); this.waves.update(dt);
    this.dashLine *= Math.exp(-5.5 * dt);
    this.lines.update(dt, done || eye.calm ? 0 : Math.max(this.dashLine, Math.min(0.22, Math.max(0, speed - 14) * 0.03)));
    this.sound.drive(speed + Math.max(0, -sim.vy - 12) * 0.5, this.playing);

    if (done) { eye.circle(dt, { x, y: pose.y, z }, this.clock - this.finishedAt, innerWidth > 860 ? [0.17, 0] : [0, 0.2]); return; }
    eye.chase(dt, { x, y, z }, { grounded: sim.grounded, vy: sim.vy, speed, keys: this.input.turning, goal: eye.heading(this.course.route, this.at, sim), clock: this.clock, blocks: sim.blocks });
    if (this.hintUntil && this.clock > this.hintUntil) { this.hintUntil = 0; this.ui.hint(null); }
    if (this.ui.course) this.ui.hud({ time, gate: sim.gate + 1, gates: this.course.gates.length, dash: sim.dashes > 0 && live, double: sim.jumps > 0 && live, ready: state === 'ready' });
  }

  #ghost(dt, x, y, z) {
    const { best, ghost, sim } = this;
    let want = 0;
    if (best && this.state !== 'result') {
      const g = ghostAt(best.ghost, sim.t), gap = Math.hypot(g.x - x, g.y - y, g.z - z);
      if (g.jump) ghost.reset(g.yaw);
      ghost.update(dt, g, this.clock);
      want = g.over ? 0 : 0.75 * Math.min(1, Math.max(0, (gap - 0.8) / 3)); // dicht beim Runner wird er blass
    }
    this.ghostAlpha += (want - this.ghostAlpha) * (1 - Math.exp(-9 * dt));
    ghost.material.uniforms.uAlpha.value = this.ghostAlpha; ghost.root.visible = this.ghostAlpha > 0.01;
  }
}

const game = new Game();
if (import.meta.env.DEV) window.game = game; // nur beim Entwickeln: Zugriff aus der Konsole
