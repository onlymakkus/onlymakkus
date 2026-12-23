import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { cellsOf, idx, shipType } from '../game/board.js';
import { createOcean } from './ocean.js';
import { createParticles, KIND } from './particles.js';
import { createReticle } from './reticle.js';
import { buildShip } from './ships.js';
import { createSky, EMBER, FOG_COLOR, FOG_DENSITY, MOON } from './sky.js';
import { waveHeight } from './waves.js';

export const OWN = 0;
export const ENEMY = 1;
const CENTERS = [new THREE.Vector2(-8, 0), new THREE.Vector2(8, 0)];

const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export class World {
  constructor({ canvas, insets, sound }) {
    this.insets = insets;
    this.sound = sound;
    this.time = 0;
    this.speed = 1;
    this.jobs = new Set();
    this.ships = [[], []];
    this.fires = [];
    this.shake = 0;
    this.flash = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.touch = matchMedia('(pointer: coarse)').matches;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1200);

    scene.add(new THREE.HemisphereLight(0x9db4d8, 0x142630, 1.9));
    const moon = new THREE.DirectionalLight(0xd3e0f5, 3.6);
    moon.position.copy(MOON).multiplyScalar(20).add(new THREE.Vector3(-3, 9, 9));
    const ember = new THREE.DirectionalLight(0xff7a3c, 3.2);
    ember.position.set(EMBER.x * 20, 3.2, EMBER.y * 20);
    this.blast = new THREE.PointLight(0xff8a3a, 0, 14, 1.6);
    scene.add(moon, ember, this.blast);

    this.sky = createSky();
    this.ocean = createOcean({ centers: CENTERS, detail: this.touch ? 150 : 220 });
    this.particles = createParticles();
    this.reticle = createReticle();
    this.rocket = this.#makeRocket();
    this.labels = [this.#makeLabels('#a9c0e0'), this.#makeLabels('#62e6cf')];
    this.labels.forEach((m, i) => m.position.set(CENTERS[i].x, 0.16, CENTERS[i].y));
    scene.add(this.sky.mesh, this.ocean.mesh, this.particles.points, this.reticle.group, ...this.labels);

    this.level = this.touch ? 1 : 2;
    this.#pipeline();
    this.view = 'menu';
    this.cam = this.#shot('menu');
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  // ---------- Bildaufbau ----------
  #pipeline() {
    this.composer?.dispose();
    this.composer = null;
    if (this.level > 0) {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 0.92));
      this.composer.addPass(new OutputPass());
    }
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, [1, 1.5, 2][this.level]);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(dpr);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.particles.setScale((h * dpr) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
    this.cam = this.#shot(this.view);
    this.move = null;
  }

  /** Läuft das Gerät zu langsam, erst Auflösung, dann Bloom reduzieren. */
  #adapt(ms) {
    this.slow = (this.slow ?? 16) * 0.96 + Math.min(ms, 120) * 0.04;
    this.frames = (this.frames ?? 0) + 1;
    if (this.frames < 45 || this.slow < 27 || this.level === 0) return;
    this.level--;
    this.frames = 0;
    this.slow = 16;
    this.#pipeline();
    this.resize();
  }

  start() {
    let last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const ms = now - last;
      last = now;
      if (ms < 500) this.#adapt(ms);
      this.tick(Math.min(ms / 1000, 0.1));
      this.render();
    });
  }

  stop() { this.renderer.setAnimationLoop(null); }

  render() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  tick(real) {
    const dt = real * this.speed;
    this.time += dt;
    const t = this.time;
    for (const job of [...this.jobs]) {
      job.t += dt;
      const k = Math.min(1, job.t / job.seconds);
      job.step?.(k, dt);
      if (k === 1) { this.jobs.delete(job); job.done(); }
    }
    this.sky.update(t);
    this.ocean.update(t);
    this.#float(dt);
    this.#burn(dt);
    this.particles.update(dt);
    this.reticle.update(real, t);

    this.flash *= Math.exp(-dt * 4.5);
    this.blast.intensity = this.flash * 60;
    this.ocean.uniforms.uFlash.value = this.flash * 3;
    this.#aimCamera(real);
  }

  /** Animation über `seconds`; Promise ist fertig, wenn sie durchgelaufen ist. */
  run(seconds, step) {
    return new Promise((done) => this.jobs.add({ t: 0, seconds: Math.max(seconds, 0.001), step, done }));
  }

  // ---------- Kamera ----------
  /** Wählt Abstand und Versatz so, dass das Board genau in den freien Bereich passt. */
  #shot(view) {
    const w = innerWidth, h = innerHeight;
    const ins = this.insets(view);
    const free = { x: (ins.left + w - ins.right) / 2, y: (ins.top + h - ins.bottom) / 2 };
    if (view === 'menu') {
      const tall = w / h < 0.9;
      return {
        pos: new THREE.Vector3(-0.6, tall ? 1.9 : 1.25, tall ? 11 : 7.4),
        look: new THREE.Vector3(0, tall ? 0.5 : 0.55, 0),
        ox: w / 2 - free.x, oy: h / 2 - free.y,
      };
    }
    const c = CENTERS[view === 'own' ? OWN : ENEMY];
    const look = new THREE.Vector3(c.x, 0, c.y);
    const aw = w - ins.left - ins.right, ah = h - ins.top - ins.bottom;
    const pitch = THREE.MathUtils.degToRad(aw / ah < 0.95 ? 66 : 52);
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const cam = new THREE.PerspectiveCamera(this.camera.fov, w / h, 0.1, 100);
    const box = (d) => {
      cam.position.copy(look).addScaledVector(dir, d);
      cam.lookAt(look);
      cam.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const p = new THREE.Vector3(look.x + sx * 5.65, 0.1, look.z + sz * 5.65).project(cam);
        const px = (p.x * 0.5 + 0.5) * w, py = (0.5 - p.y * 0.5) * h;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      return { x0, x1, y0, y1 };
    };
    let near = 9, far = 70;
    for (let i = 0; i < 24; i++) {
      const d = (near + far) / 2, b = box(d);
      if (b.x1 - b.x0 > aw || b.y1 - b.y0 > ah) near = d; else far = d;
    }
    const b = box(far);
    return {
      pos: cam.position.clone(), look,
      ox: (b.x0 + b.x1) / 2 - free.x, oy: (b.y0 + b.y1) / 2 - free.y,
    };
  }

  /** Weiche Fahrt zu 'menu' | 'own' | 'enemy'. */
  async goTo(view, seconds = 1.35) {
    // Andere Bildschirmansicht heißt anderer freier Platz, also neu einpassen.
    const layout = document.body.dataset.screen;
    if (view === this.view && layout === this.layout && !this.move) return;
    if (view === this.view && layout === this.layout) return this.move.promise;
    this.view = view;
    this.layout = layout;
    const from = { ...this.cam, pos: this.cam.pos.clone(), look: this.cam.look.clone() };
    const to = this.#shot(view);
    const move = {};
    this.move = move;
    const lift = this.calm ? 0 : from.pos.distanceTo(to.pos) * 0.08;
    move.promise = this.run(this.calm ? 0.01 : seconds, (k) => {
      if (this.move !== move) return;
      const e = easeInOut(k);
      this.cam = {
        pos: from.pos.clone().lerp(to.pos, e),
        look: from.look.clone().lerp(to.look, e),
        ox: from.ox + (to.ox - from.ox) * e,
        oy: from.oy + (to.oy - from.oy) * e,
      };
      this.cam.pos.y += Math.sin(Math.PI * e) * lift;
      if (k === 1) this.move = null;
    });
    return move.promise;
  }

  #aimCamera(dt) {
    const { camera, cam, time: t } = this;
    const w = innerWidth, h = innerHeight;
    camera.position.copy(cam.pos);
    const look = cam.look.clone();
    const sway = this.calm ? 0 : this.view === 'menu' ? 1 : 0.12;
    camera.position.x += Math.sin(t * 0.11) * 1.5 * sway;
    camera.position.y += Math.sin(t * 0.17) * 0.16 * sway;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    if (this.shake && !this.calm) {
      const s = this.shake ** 2 * 0.55;
      for (const v of [camera.position, look]) {
        v.x += Math.sin(t * 71) * s;
        v.y += Math.sin(t * 83 + 1) * s;
        v.z += Math.sin(t * 59 + 2) * s;
      }
    }
    camera.lookAt(look);
    camera.setViewOffset(w, h, cam.ox, cam.oy, w, h);
    camera.updateMatrixWorld();
  }

  /** Bildschirmpunkt auf Feldkoordinaten; free = auch außerhalb des Boards. */
  pick(px, py, board, free = false) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.camera);
    const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!p) return null;
    const x = Math.floor(p.x - CENTERS[board].x + 5), y = Math.floor(p.z - CENTERS[board].y + 5);
    return free || (x >= 0 && y >= 0 && x < 10 && y < 10) ? { x, y } : null;
  }

  cellPos(board, x, y) {
    return new THREE.Vector3(CENTERS[board].x - 4.5 + x, 0, CENTERS[board].y - 4.5 + y);
  }

  // ---------- Spielfelder ----------
  #makeLabels(color) {
    const S = 1024, U = S / 12;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const draw = () => {
      const g = cv.getContext('2d');
      g.clearRect(0, 0, S, S);
      g.fillStyle = color;
      g.font = `500 ${U * 0.42}px "IBM Plex Mono", monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let i = 0; i < 10; i++) {
        g.fillText('ABCDEFGHIJ'[i], U * (i + 1.5), U * 0.58);
        g.fillText(String(i + 1), U * 0.56, U * (i + 1.5));
      }
      tex.needsUpdate = true;
    };
    draw();
    document.fonts?.load('500 40px "IBM Plex Mono"').then(draw, () => {});
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, opacity: 0, fog: false }));
    m.renderOrder = 2;
    return m;
  }

  /** Raster ein- oder ausblenden. */
  showBoards(own, enemy) {
    const goal = [own, enemy];
    const g = this.ocean.uniforms.uGrid.value;
    const from = [...g];
    this.run(0.9, (k) => goal.forEach((v, i) => {
      g[i] = from[i] + (v - from[i]) * smooth(k);
      this.labels[i].material.opacity = g[i] * 0.8;
    }));
  }

  #addShip(board, id, x, z, yaw) {
    const ship = { id, ...buildShip(id), x, z, yaw, tx: x, tz: z, tyaw: yaw, y: 0, roll: 0, pitch: 0, foam: 1, list: 0 };
    ship.root = new THREE.Group();
    ship.root.rotation.order = 'YXZ';
    ship.root.add(ship.group);
    this.scene.add(ship.root);
    this.ships[board].push(ship);
    return ship;
  }

  #place(board, s) {
    const half = (shipType(s.id).size - 1) / 2;
    const p = this.cellPos(board, s.x + (s.dir ? 0 : half), s.y + (s.dir ? half : 0));
    return { x: p.x, z: p.z, yaw: (s.dir ? -Math.PI / 2 : 0) + (board === ENEMY ? Math.PI : 0) };
  }

  #clearShips(board) {
    for (const s of this.ships[board]) this.scene.remove(s.root);
    this.ships[board] = [];
  }

  /** Alles abräumen und die Schau-Formation fürs Menü zeigen. */
  showMenu() {
    this.resetRound();
    for (const [id, x, z, yaw] of [
      ['battleship', -0.3, 0.9, 0.42], ['carrier', 1.6, -3.4, 0.3], ['destroyer', 3.1, 0.9, 0.5],
      ['cruiser', -4.2, -2.6, 0.36], ['submarine', -3.0, 2.3, 0.5]])
      this.#addShip(OWN, id, x, z, yaw);
  }

  resetRound() {
    this.#clearShips(OWN);
    this.#clearShips(ENEMY);
    this.fires = [];
    this.ocean.clear(OWN);
    this.ocean.clear(ENEMY);
    this.reticle.hide();
  }

  /** Eigene Flotte setzen; vorhandene Schiffe gleiten an die neue Stelle. */
  setFleet(fleet) {
    for (const s of fleet) {
      const { x, z, yaw } = this.#place(OWN, s);
      const ship = this.ships[OWN].find((o) => o.id === s.id) ?? this.#addShip(OWN, s.id, x, z, yaw);
      Object.assign(ship, { tx: x, tz: z, tyaw: yaw });
    }
  }

  /** Umriss des bewegten Schiffs einfärben (null = aus). */
  highlight(cells, ok) {
    this.ocean.clear(OWN, 3);
    for (const c of cells ?? [])
      if (c.x >= 0 && c.y >= 0 && c.x < 10 && c.y < 10) this.ocean.mark(OWN, idx(c.x, c.y), 3, ok ? 80 : 255);
  }

  /** Überlebende Schiffe des Gegners am Ende auftauchen lassen. */
  reveal(fleet) {
    for (const s of fleet) {
      if (this.ships[ENEMY].some((o) => o.id === s.id)) continue;
      const { x, z, yaw } = this.#place(ENEMY, s);
      const ship = this.#addShip(ENEMY, s.id, x, z, yaw);
      ship.sinking = true;
      this.run(2.2, (k) => { ship.y = -1.1 * (1 - smooth(k)); ship.foam = k; }).then(() => { ship.sinking = false; });
    }
  }

  #float(dt) {
    const hulls = [];
    const k = 1 - Math.exp(-dt * 13);
    for (const list of this.ships) for (const s of list) {
      s.x += (s.tx - s.x) * k;
      s.z += (s.tz - s.z) * k;
      s.yaw += (s.tyaw - s.yaw) * k;
      const L = s.size * 0.35, cx = Math.cos(s.yaw), cz = -Math.sin(s.yaw), t = this.time;
      const h = waveHeight(s.x, s.z, t);
      const fore = waveHeight(s.x + cx * L, s.z + cz * L, t), aft = waveHeight(s.x - cx * L, s.z - cz * L, t);
      const port = waveHeight(s.x + cz * 0.3, s.z - cx * 0.3, t), star = waveHeight(s.x - cz * 0.3, s.z + cx * 0.3, t);
      s.root.position.set(s.x, h * 0.75 + s.y, s.z);
      s.root.rotation.y = s.yaw;
      s.group.rotation.set(s.roll + s.list + (port - star) * 0.7, 0, s.pitch + Math.atan2(fore - aft, 2 * L) * 0.8);
      if (s.radar) s.radar.rotation.y = t * 1.6;
      s.root.updateMatrixWorld();
      if (s.foam > 0.01) {
        const len = s.size * 0.465, along = Math.abs(cx);
        hulls.push({ x: s.x, z: s.z, foam: s.foam, hx: len * along + s.halfWidth * (1 - along), hz: len * (1 - along) + s.halfWidth * along });
      }
    }
    this.ocean.hulls(hulls);
  }

  // ---------- Effekte ----------
  #makeRocket() {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0xc8d2da, roughness: 0.4, metalness: 0.4, flatShading: true });
    const red = new THREE.MeshStandardMaterial({ color: 0xd8372c, roughness: 0.5, flatShading: true });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2, 0.7) });
    const add = (geo, mat, z) => { const m = new THREE.Mesh(geo.rotateX(Math.PI / 2), mat); m.position.z = z; g.add(m); };
    add(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 10), body, 0);
    add(new THREE.ConeGeometry(0.075, 0.2, 10), red, 0.35);
    add(new THREE.ConeGeometry(0.06, 0.32, 8).rotateX(Math.PI), glow, -0.4);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.14), red);
      fin.position.set(Math.sin(i * Math.PI / 2) * 0.1, Math.cos(i * Math.PI / 2) * 0.1, -0.2);
      fin.rotation.z = -i * Math.PI / 2;
      g.add(fin);
    }
    g.scale.setScalar(1.5);
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  /** Rakete im Bogen auf ein Feld von `target` schießen. */
  async launch(target, x, y) {
    const to = this.cellPos(target, x, y);
    let from;
    if (target === ENEMY) {
      const alive = this.ships[OWN].filter((s) => !s.sinking);
      const s = alive[Math.floor(Math.random() * alive.length)];
      from = new THREE.Vector3(s?.x ?? CENTERS[OWN].x, (s?.deckY ?? 0.3) + 0.1, s?.z ?? 0);
    } else from = new THREE.Vector3(CENTERS[ENEMY].x, 0.4, CENTERS[ENEMY].y); // verrät keine Position
    const P = this.particles;
    for (let i = 0; i < 16; i++)
      P.spawn(KIND.SMOKE, from.x, from.y, from.z, rand(-0.8, 0.8), rand(0.1, 0.9), rand(-0.8, 0.8), rand(0.8, 1.6), 0.2, rand(0.6, 1.1), 0, 1.6);
    for (let i = 0; i < 8; i++)
      P.spawn(KIND.FIRE, from.x, from.y, from.z, rand(-0.7, 0.7), rand(0.4, 1.8), rand(-0.7, 0.7), 0.35, 0.35, 0.1);
    this.#flashAt(from, 0.5);
    this.sound.launch();

    const peak = 6.4 + Math.random();
    const at = (k) => new THREE.Vector3(
      from.x + (to.x - from.x) * k,
      from.y * (1 - k) + 4 * peak * k * (1 - k),
      from.z + (to.z - from.z) * k + Math.sin(Math.PI * k) * 0.5);
    this.rocket.visible = true;
    let trail = 0;
    await this.run(1.45, (raw, dt) => {
      const k = raw * (0.72 + 0.28 * raw);
      const p = at(k);
      this.rocket.position.copy(p);
      this.rocket.lookAt(at(Math.min(k + 0.01, 1.01)));
      for (trail += dt * 85; trail > 1; trail--) {
        const b = at(Math.max(0, k - Math.random() * 0.018));
        P.spawn(KIND.SMOKE, b.x, b.y, b.z, rand(-0.12, 0.12), rand(-0.12, 0.12), rand(-0.12, 0.12), rand(0.7, 1.4), 0.12, rand(0.35, 0.6));
        P.spawn(KIND.FIRE, b.x, b.y, b.z, 0, 0, 0, 0.22, 0.26, 0.05);
      }
    });
    this.rocket.visible = false;
  }

  #flashAt(p, power) {
    this.flash = Math.max(this.flash, power);
    this.blast.position.set(p.x, p.y + 0.7, p.z);
    this.ocean.uniforms.uFlashPos.value.set(p.x, p.y + 0.6, p.z);
  }

  splash(board, x, y) {
    const p = this.cellPos(board, x, y);
    const P = this.particles;
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 6.283, s = Math.random() ** 2 * 0.75;
      P.spawn(KIND.WATER, p.x, 0, p.z, Math.cos(a) * s, rand(2.2, 6.2) * (1 - s * 0.45), Math.sin(a) * s, rand(0.9, 1.6), 0.13, rand(0.2, 0.42), 7.2, 0.25);
    }
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * 6.283, s = rand(1, 2.1);
      P.spawn(KIND.WATER, p.x, 0.05, p.z, Math.cos(a) * s, rand(1.1, 2.3), Math.sin(a) * s, 0.8, 0.08, 0.17, 6.5);
    }
    this.ocean.ripple(p.x, p.z, 1);
    this.ocean.mark(board, idx(x, y), 1);
    this.sound.splash();
  }

  #boom(p, power = 1) {
    const P = this.particles;
    for (let i = 0; i < 55 * power; i++) {
      const a = Math.random() * 6.283, s = Math.random() * 2.1 * power;
      P.spawn(KIND.FIRE, p.x, p.y + 0.1, p.z, Math.cos(a) * s, rand(0.3, 3) * power, Math.sin(a) * s, rand(0.35, 0.95), rand(0.4, 0.75), 0.12, 0, 2.2);
    }
    for (let i = 0; i < 34 * power; i++) {
      const a = Math.random() * 6.283, s = Math.random() * 1.1;
      P.spawn(KIND.SMOKE, p.x, p.y + 0.2, p.z, Math.cos(a) * s, rand(0.5, 2.1), Math.sin(a) * s, rand(1.5, 3.2), 0.35, rand(1, 1.9), 0, 1.2);
    }
    for (let i = 0; i < 55 * power; i++) {
      const a = Math.random() * 6.283, s = rand(1, 4.6);
      P.spawn(KIND.SPARK, p.x, p.y + 0.1, p.z, Math.cos(a) * s, rand(1.5, 5.5), Math.sin(a) * s, rand(0.5, 1.3), 0.11, 0.03, 7, 0.4);
    }
    this.#flashAt(p, 1.1 * power);
    this.ocean.ripple(p.x, p.z, 0.7);
    this.shake = Math.min(1, this.shake + 0.62 * power);
  }

  hit(board, x, y) {
    const p = this.cellPos(board, x, y);
    const i = idx(x, y);
    const ship = board === OWN && this.ships[OWN].find((s) => {
      const r = p.clone().applyMatrix4(s.root.matrixWorld.clone().invert());
      return Math.abs(r.x) < s.size / 2 && Math.abs(r.z) < 0.5;
    });
    const fire = { i, board, x: p.x, y: 0.08, z: p.z, acc: 0, power: 1 };
    if (ship) {
      const local = p.clone().applyMatrix4(ship.root.matrixWorld.clone().invert());
      Object.assign(fire, { ship, local: new THREE.Vector3(local.x, ship.deckY * 0.85, 0) });
      ship.list += (Math.random() < 0.5 ? -1 : 1) * 0.035;
    }
    this.fires.push(fire);
    this.ocean.mark(board, i, 0);
    this.#boom(new THREE.Vector3(p.x, ship ? ship.deckY : 0.1, p.z));
    this.sound.boom();
  }

  #burn(dt) {
    const P = this.particles;
    const v = new THREE.Vector3();
    for (const f of this.fires) {
      if (f.ship) {
        v.copy(f.local).applyMatrix4(f.ship.group.matrixWorld);
        f.x = v.x; f.y = v.y; f.z = v.z;
        if (v.y < 0) f.power = 0;
      }
      for (f.acc += dt * 13 * f.power; f.acc > 1; f.acc--) {
        P.spawn(KIND.FIRE, f.x + rand(-0.1, 0.1), f.y, f.z + rand(-0.1, 0.1), rand(-0.05, 0.05), rand(0.35, 0.95), rand(-0.05, 0.05), rand(0.4, 0.85), rand(0.24, 0.38), 0.06);
        if (Math.random() < 0.4)
          P.spawn(KIND.SMOKE, f.x, f.y + 0.3, f.z, rand(0.05, 0.3), rand(0.4, 0.8), rand(-0.1, 0.1), rand(1.4, 2.6), 0.18, rand(0.55, 0.95));
        if (Math.random() < 0.08)
          P.spawn(KIND.SPARK, f.x, f.y + 0.2, f.z, rand(-0.4, 0.4), rand(0.9, 1.9), rand(-0.4, 0.4), 0.9, 0.05, 0.02, 0.6);
      }
    }
  }

  /** Schiff kentert und geht langsam unter. */
  async sink(board, s) {
    let ship = this.ships[board].find((o) => o.id === s.id);
    const cells = cellsOf(s).map((c) => idx(c.x, c.y));
    if (!ship) {
      const { x, z, yaw } = this.#place(board, s);
      ship = this.#addShip(board, s.id, x, z, yaw);
      ship.foam = 0;
      this.#float(0);
    }
    ship.sinking = true;
    // Die Brände hängen ab jetzt am kippenden Rumpf und verlöschen mit ihm.
    const inv = ship.root.matrixWorld.clone().invert();
    for (const f of this.fires) if (f.board === board && cells.includes(f.i)) {
      const local = new THREE.Vector3(f.x, 0, f.z).applyMatrix4(inv);
      Object.assign(f, { ship, local: new THREE.Vector3(local.x, ship.deckY * 0.85, 0) });
    }
    this.sound.sink();
    const P = this.particles;
    const side = Math.random() < 0.5 ? -1 : 1, nose = Math.random() < 0.5 ? -1 : 1;
    const roll0 = ship.list;
    const cx = Math.cos(ship.yaw), cz = -Math.sin(ship.yaw);
    const blasts = [0.1, 0.24].map((k) => ({ k, off: rand(-0.35, 0.35) * ship.size }));
    let acc = 0;
    await this.run(5, (k, dt) => {
      const tilt = smooth(Math.min(1, k * 1.25));
      ship.list = roll0 * (1 - tilt);
      ship.roll = side * 1.22 * tilt;
      ship.pitch = nose * 0.17 * smooth(k);
      ship.y = -0.12 * tilt - 1.55 * k ** 2.6;
      ship.foam = k < 0.12 ? k / 0.12 : 1 - smooth(Math.max(0, (k - 0.55) / 0.45));
      while (blasts[0] && k > blasts[0].k) {
        const { off } = blasts.shift();
        this.#boom(new THREE.Vector3(ship.x + cx * off, 0.25, ship.z + cz * off), 0.65);
        this.sound.boom(0.6);
      }
      // Luftblasen und Gischt am Rumpf
      for (acc += dt * 60 * (k > 0.25 ? 1 - k * 0.6 : 0.2); acc > 1; acc--) {
        const o = rand(-0.48, 0.48) * ship.size, w = rand(-0.35, 0.35);
        P.spawn(KIND.WATER, ship.x + cx * o + cz * w, 0.02, ship.z + cz * o - cx * w, rand(-0.2, 0.2), rand(0.4, 1.3), rand(-0.2, 0.2), rand(0.4, 0.8), 0.08, rand(0.16, 0.34), 3);
      }
    });
    this.scene.remove(ship.root);
    ship.foam = 0;
    this.fires = this.fires.filter((f) => f.ship !== ship);
    for (const i of cells) { this.ocean.mark(board, i, 0, 40); this.ocean.mark(board, i, 2); }
    for (const c of cells) if (c % 2) { const q = this.cellPos(board, c % 10, Math.floor(c / 10)); this.ocean.ripple(q.x, q.z, 0.5); }
  }
}

