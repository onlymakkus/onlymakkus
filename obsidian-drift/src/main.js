import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/ibm-plex-mono/latin-600';
import '@fontsource/work-sans/latin-400';
import '@fontsource/work-sans/latin-500';
import '@fontsource/work-sans/latin-600';
import './style.css';
import { clear, flash, pop } from './juice.js';
import * as THREE from 'three';
import { read, Sound } from './audio.js';
import { ChaseCamera } from './camera.js';
import { CraftPose, createCraft, createGhostCraft, NOZZLES, place, TIPS } from './craft.js';
import { createSpeedLines, Sparks, Trail } from './effects.js';
import { ghostAt, ghostTimeAt, loadBest, Recorder, saveBest } from './ghost.js';
import { shared } from './glow.js';
import { Input } from './input.js';
import { createPilot, LAPS, Racer } from './physics.js';
import { Stage } from './stage.js';
import { COURSES, Track } from './tracks.js';
import { formatTime, UI } from './ui.js';

const STEP = 1 / 120;
const AUTO = 'om_drift_autogas', COURSE = 'om_drift_kurs';
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* gesperrt */ } };
const touch = matchMedia('(pointer: coarse)').matches;

class Game {
  constructor() {
    this.sound = new Sound();
    this.ui = new UI({
      start: () => this.start(), resume: () => this.resume(), pause: () => this.pause(), restart: () => this.restart(),
      menu: () => this.menu(), mute: () => { this.sound.toggle(); this.options(); },
      autoGas: () => { this.input.autoGas = !this.input.autoGas; keep(AUTO, this.input.autoGas ? '1' : '0'); this.options(); },
      quality: () => { this.stage.nextMode(); this.options(); },
      select: (i) => this.select(i),
    });
    try { this.stage = new Stage(document.getElementById('view')); } catch (e) { console.error(e); this.ui.broken(); return; }
    document.body.classList.toggle('touch', touch);
    this.input = new Input({ zone: this.ui.steer, buttons: this.ui.touchButtons, onAction: (a) => this.key(a) });
    this.input.autoGas = (read(AUTO) ?? (touch ? '1' : '0')) === '1';

    this.craft = createCraft(); this.ghost = createGhostCraft();
    this.trails = NOZZLES.map(() => new Trail('#ff6a2c', 0.26));
    this.tips = TIPS.map(() => new Trail('#45d9ff', 0.09));
    this.sparks = new Sparks(); this.lines = createSpeedLines();
    this.stage.camera.add(this.lines.mesh);
    this.stage.scene.add(this.craft.root, this.craft.under, this.craft.shadow, this.ghost.root, this.sparks.mesh, ...this.trails.map((t) => t.mesh), ...this.tips.map((t) => t.mesh));
    this.pose = new CraftPose(); this.eye = new ChaseCamera(this.stage.camera);
    this.recorder = new Recorder();
    this.time = 0;

    this.tracks = COURSES.map((c) => new Track(c));
    this.bests = COURSES.map((c) => loadBest(c.id));
    this.index = Math.max(0, COURSES.findIndex((c) => c.id === read(COURSE)));
    this.ui.courses(this.tracks, this.bests, this.index);
    this.options();

    for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => this.sound.unlock(), { capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.sound.sleep(); } else if (this.sound.ctx) this.sound.unlock(); });
    addEventListener('blur', () => this.pause());

    this.load();
    this.menu();
    this.last = performance.now();
    this.stage.renderer.setAnimationLoop((now) => this.frame(now));
  }

  options() { this.ui.options({ autoGas: this.input.autoGas, quality: this.stage.modeName, muted: this.sound.muted }); }

  // ---------- Ablauf ----------
  select(i) {
    if (i === this.index) return;
    this.index = i;
    this.sound.click();
    keep(COURSE, COURSES[i].id);
    this.ui.select(i, COURSES[i]);
    this.ui.dim(true);
    clearTimeout(this.swap);
    this.swap = setTimeout(() => this.load(), 290);
  }

  load() {
    clearTimeout(this.swap); this.swap = 0;
    this.track = this.tracks[this.index];
    this.world = this.stage.show(this.track);
    this.racer = new Racer(this.track);
    this.pilot = createPilot(this.track);
    this.#warmUp();
    this.ui.dim(false);
  }

  /** Zeichnet einmal alles, was im Rennen vorkommt. Sonst übersetzt die Grafikkarte die Shader erst beim Start und es ruckelt. */
  #warmUp() {
    this.pose.reset(); this.eye.reset();
    const pose = this.pose.update(this.racer, 0, 0);
    this.#visuals(0, pose);
    this.eye.chase(this.track, this.racer, pose, 0, 0);
    place(this.ghost.root, this.track, pose);
    this.ghost.fade(0.5);
    this.lines.update(0, 0, 0.5);
    this.#trails(0);
    for (const o of this.#actors()) o.visible = true;
    this.world.road.trace.visible = true;
    this.stage.render();
  }

  menu() {
    this.state = 'menu';
    clear();
    this.input.release();
    this.ui.count(null);
    this.ui.records(this.bests);
    this.ui.screen('menu');
  }

  start() { if (this.swap) this.load(); this.#line(0.95); }
  /** Neustart sofort: gleiche Ampel, aber schnell */
  restart() { if (['count', 'race', 'pause', 'result'].includes(this.state)) this.#line(0.42); }

  #line(beat) {
    clear();
    this.racer.reset(); this.pose.reset(); this.eye.reset(); this.recorder.reset(); this.eye.orbit = null;
    this.input.release();
    this.best = this.bests[this.index];
    this.state = 'count'; this.beat = beat; this.wait = beat * 3 + 0.25; this.shown = 4;
    this.owed = 0; this.liveDelta = null;
    this.pose.update(this.racer, 0, this.time);
    this.fresh = true;
    this.ui.count(null);
    this.ui.screen('race');
  }

  pause() {
    if (this.state !== 'race' && this.state !== 'count') return;
    this.before = this.state; this.state = 'pause';
    this.input.release();
    this.ui.screen('pause');
  }
  resume() { if (this.state === 'pause') { this.state = this.before; this.ui.screen('race'); } }

  key(action) {
    const racing = this.state === 'race' || this.state === 'count';
    if (action === 'driving') return racing;
    if (action === 'mute') { this.sound.toggle(); this.options(); }
    if (action === 'restart') this.restart();
    if (action === 'pause') { if (racing) this.pause(); else this.resume(); }
    return false;
  }

  // ---------- Bild für Bild ----------
  frame(now) {
    const ms = now - this.last;
    this.last = now;
    this.tick(Math.min(ms / 1000, 0.05)); // nach einem Hänger geht es ruhig weiter, nichts wird nachgeholt
    if (this.state !== 'pause') this.stage.measure(ms);
  }

  tick(dt) {
    if (this.state === 'pause') { this.sound.drive(this.racer, false); if (!this.frozen) { this.frozen = true; this.stage.render(); } return; }
    this.frozen = false;
    this.time += dt;
    shared.time.value = this.time % 600;
    if (this.state === 'menu') this.#menu(); else this.#race(dt);
    this.stage.render();
  }

  #menu() {
    for (const o of this.#actors()) o.visible = false;
    this.sound.drive(this.racer, false);
    this.stage.haze(0.00055);
    this.world.road.trace.visible = true;
    this.world.road.update(0.016, -1);
    this.eye.overview(this.track, this.world.city, this.time);
  }
  #actors() { return [this.craft.root, this.craft.under, this.craft.shadow, this.ghost.root, this.sparks.mesh, this.lines.mesh, ...this.trails.map((t) => t.mesh), ...this.tips.map((t) => t.mesh)]; }

  #race(dt) {
    const { racer } = this;
    this.stage.haze(0.0015);
    this.world.road.trace.visible = false;
    if (this.state === 'count') this.#countdown(dt);
    else {
      const input = this.state === 'race' ? this.input.read() : this.pilot(racer);
      // Physik in kleinen Schritten, Rest in einem kürzeren: Bild und Fahrt bleiben genau im Takt
      const n = Math.max(1, Math.ceil(dt / STEP));
      for (let i = 0; i < n; i++) {
        racer.step(dt / n, input);
        if (this.state === 'race') this.recorder.add(racer, this.pose.visRoll);
        if (racer.events.length) this.#events();
      }
    }
    if (this.state === 'race' && racer.time > 0.9) this.ui.count(null);

    const pose = this.pose.update(racer, dt, this.time);
    this.#ghost(dt);
    this.#visuals(dt, pose);
    if (this.state === 'result') this.eye.circle(this.track, racer, pose, dt, this.time - this.finishedAt);
    else this.eye.chase(this.track, racer, pose, dt, this.time);
    this.#trails(dt);
    this.world.road.update(dt, racer.done ? -1 : racer.gate % this.track.gates.length);
    this.lines.update(dt, racer.speed, this.state === 'race' && !this.eye.calm ? Math.max(0, Math.min(1, (racer.speed - 62) / 60)) + (racer.boost > 0 ? 0.25 : 0) : 0);
    this.sound.drive(racer, true);
    if (this.state !== 'result') this.ui.hud(racer, this.liveDelta);
  }

  #countdown(dt) {
    this.wait -= dt;
    const n = Math.ceil(this.wait / this.beat);
    if (this.wait <= 0) {
      this.state = 'race';
      this.recorder.add(this.racer, 0);
      this.ui.count(0); this.sound.go(); this.eye.kick(0.25); flash('#ff6a2c', 0.55, 600);
    } else if (n < this.shown && n <= 3) { this.shown = n; this.ui.count(n); this.sound.count(); }
  }

  #events() {
    const { racer, sound, eye } = this, events = racer.events.splice(0);
    for (const e of events) {
      if (e.type === 'pad') { sound.pad(); eye.kick(0.85); if (this.state === 'race') { pop('Boost', '#ffb27a', 0.5, 0.56, 38); flash('#ff6a2c', 0.6); } }
      if (e.type === 'turbo') { sound.turbo(e.power); eye.kick(0.25 + e.power * 0.5); if (this.state === 'race') { const full = e.power > 0.95; pop(full ? 'Voll-Turbo' : 'Turbo', full ? '#8fe6ff' : '#ffd9c0', 0.5, 0.56, 28 + e.power * 18); flash(full ? '#45d9ff' : '#ff6a2c', 0.3 + e.power * 0.45); } }
      if (e.type === 'hit') { sound.hit(e.power); eye.jolt(0.25 + e.power * 0.7); this.pose.bump = 0.4 + e.power; this.#burst(e.side, 10 + e.power * 26); if (e.power > 0.35) flash('#ff3048', Math.min(0.75, e.power)); }
      if (this.state !== 'race' || !['gate', 'lap', 'finish'].includes(e.type)) continue;
      this.world.road.flash(e.gate);
      const delta = this.best ? e.time - this.best.splits[e.index - 1] : null;
      if (e.type !== 'finish' && delta !== null) flash(delta <= 0 ? '#5dffb0' : '#ff5468', 0.3, 500);
      if (e.type === 'gate') { sound.gate(delta === null ? undefined : delta <= 0); if (delta !== null) this.ui.split(`Tor ${e.gate}`, delta); }
      if (e.type === 'lap') { sound.lap(); this.ui.split(`Runde ${racer.lap}: ${formatTime(racer.laps.at(-1))}`, delta); }
      if (e.type === 'finish') this.#finish();
    }
  }

  #finish() {
    const { racer } = this, id = this.track.course.id;
    this.recorder.finish();
    this.state = 'result'; this.finishedAt = this.time;
    const record = saveBest(id, racer, this.recorder, this.best);
    this.sound.finish(record);
    flash(record ? '#ffd27a' : '#ff8a4c', 0.85, 1100);
    this.input.release();
    this.ui.count(null);
    this.ui.result(racer, this.best, record);
    // Aus dem Speicher zurücklesen ginge schief, wenn er gesperrt ist: dann gilt der Rekord bis zum Schließen
    if (record) this.bests[this.index] = loadBest(id) ?? { time: racer.time, laps: [...racer.laps], splits: [...racer.splits], ghost: this.recorder.data.map((d) => Float32Array.from(d)) };
    this.ui.screen('result');
  }

  #ghost(dt) {
    const { best, racer } = this;
    if (!best || this.state === 'result') { this.ghost.fade(0); this.liveDelta = null; return; }
    const g = ghostAt(best.ghost, racer.time);
    place(this.ghost.root, this.track, g);
    // Nah am eigenen Gleiter wird er blass, damit er nichts verdeckt
    const gap = Math.hypot(g.dist - racer.dist, g.x - racer.x);
    const want = g.over ? 0 : 0.1 + 0.75 * Math.min(1, Math.max(0, (gap - 2) / 9));
    this.ghostAlpha = (this.ghostAlpha ?? 0) + (want - (this.ghostAlpha ?? 0)) * Math.min(1, dt * 8);
    this.ghost.fade(this.ghostAlpha);
    this.liveDelta = racer.dist > 5 ? racer.time - (g.over && racer.dist > g.dist ? best.time : ghostTimeAt(best.ghost, racer.dist)) : null;
  }

  #visuals(dt, pose) {
    const { racer, craft, track } = this, flame = craft.flame;
    craft.root.visible = craft.under.visible = craft.shadow.visible = true;
    pose.apply(craft.root, track);
    place(craft.under, track, { dist: pose.dist, x: pose.x, height: 0.09, nose: pose.nose });
    place(craft.shadow, track, { dist: pose.dist, x: pose.x, height: 0.05, nose: pose.nose });
    craft.root.updateMatrixWorld();
    const idle = this.state === 'count' ? 0.18 + 0.1 * Math.sin(this.time * 9) : 0;
    const k = Math.min(1, dt * 9), to = (u, v) => { u.value += (v - u.value) * k; };
    to(flame.uPower, idle || 0.2 + 0.75 * Math.min(1.15, racer.speed / 92));
    to(flame.uHot, racer.boost > 0 ? 1 : 0);
    to(flame.uDrift, racer.drifting ? 0.35 + racer.energy * 0.65 : 0);

    const f = racer.frame;
    if (racer.scrape > 0.5) {
      this.scrapeClock = (this.scrapeClock ?? 0) + dt * 150;
      while (this.scrapeClock > 1) { this.scrapeClock--; this.#spark(racer.wall, 1); }
    }
    if (racer.drifting && racer.energy > 0.05) {
      // Drift-Funken unter den Auslegern, mit voller Energie werden sie blau
      this.driftClock = (this.driftClock ?? 0) + dt * 70;
      const side = Math.sign(racer.slip) || 1, color = racer.energy > 0.97 ? [0.5, 0.9, 1.4] : [1.4, 0.55 + racer.energy * 0.3, 0.2];
      while (this.driftClock > 1) {
        this.driftClock--;
        AT.set(-side * 1.9, -0.5, 1.6).applyMatrix4(craft.root.matrixWorld);
        VEL.copy(f.t).multiplyScalar(racer.speed * 0.72).addScaledVector(f.r, -side * 9).addScaledVector(f.u, 5);
        this.sparks.emit(AT, VEL, 9, color, 0.32);
      }
    }
    this.sparks.update(dt);
  }

  #spark(side, power) {
    const { racer } = this, f = racer.frame;
    AT.copy(f.p).addScaledVector(f.r, side * (f.w / 2 - 0.1)).addScaledVector(f.u, 0.9).addScaledVector(f.t, Math.random() * 4 - 2);
    VEL.copy(f.t).multiplyScalar(racer.speed * (0.55 + Math.random() * 0.3)).addScaledVector(f.r, -side * (4 + Math.random() * 12) * power).addScaledVector(f.u, 3 + Math.random() * 9 * power);
    this.sparks.emit(AT, VEL, 7, [1.6, 0.75 + Math.random() * 0.4, 0.3], 0.55);
  }
  #burst(side, n) { for (let i = 0; i < n; i++) this.#spark(side, 1.4); }

  #trails(dt) {
    const { racer, craft } = this, eye = this.stage.camera.position, m = craft.root.matrixWorld;
    const run = Math.min(1, racer.speed / 80), rows = [
      [this.trails, NOZZLES, run * (racer.boost > 0 ? 0.8 : 0.42)],
      [this.tips, TIPS, racer.speed > 30 ? Math.min(0.9, Math.abs(racer.slip) * 2.4 + (racer.boost > 0 ? 0.35 : 0)) : 0],
    ];
    for (const [list, spots, alpha] of rows) list.forEach((t, i) => {
      AT.copy(spots[i]).applyMatrix4(m);
      if (this.fresh) t.reset(AT);
      t.update(AT, eye, dt, alpha);
    });
    this.fresh = false;
  }
}
const AT = new THREE.Vector3(), VEL = new THREE.Vector3();

// Die Schrift steht auch auf den Leuchttafeln, darum kurz auf sie warten
const font = document.fonts?.load("800 100px 'Big Shoulders Display'").catch(() => {});
Promise.race([font, new Promise((r) => setTimeout(r, 1200))]).then(() => {
  const game = new Game();
  if (import.meta.env.DEV) window.game = game; // nur beim Entwickeln: Zugriff aus der Konsole
});
