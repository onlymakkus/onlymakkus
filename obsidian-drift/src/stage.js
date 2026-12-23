// Bühne: Renderer, Licht, Nachleuchten und die automatische Anpassung an den Rechner.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { read } from './audio.js';
import { buildCity, buildReflections } from './city.js';
import { shared } from './glow.js';
import { buildRoad } from './road.js';

// Vom schönsten zum schnellsten Bild. px = Pixeldichte höchstens, samples = Kantenglättung
const LEVELS = [
  { px: 1.75, bloom: true, samples: 4 },
  { px: 1.25, bloom: true, samples: 4 },
  { px: 1, bloom: true, samples: 2 },
  { px: 0.8, bloom: true, samples: 0 },
  { px: 0.75, bloom: false },
  { px: 0.55, bloom: false },
];
const MODES = { auto: 'Auto', hoch: 'Hoch', niedrig: 'Niedrig' };
const KEY = 'om_drift_grafik';
const store = (v) => { try { localStorage.setItem(KEY, v); } catch { /* gesperrt */ } };

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 3200);
    this.scene.add(this.camera);
    this.scene.add(new THREE.HemisphereLight(0x8fa2d0, 0x1a1012, 0.9));
    this.sun = new THREE.DirectionalLight(0xffffff, 0.55);
    this.fill = new THREE.DirectionalLight(0x9db8ff, 0.6);
    this.fill.position.set(-0.4, 0.7, 0.9);
    this.scene.add(this.sun, this.fill);

    const [mode, level] = (read(KEY) ?? 'auto:1').split(':');
    this.mode = MODES[mode] ? mode : 'auto';
    this.level = this.mode === 'auto' ? Math.max(0, Math.min(LEVELS.length - 1, +level || 0)) : this.mode === 'hoch' ? 0 : 4;
    this.worlds = new Map();
    this.watch = { sum: 0, n: 0, bad: 0, skip: 40 };
    this.apply();
    addEventListener('resize', () => this.resize());
  }

  get modeName() { return MODES[this.mode]; }
  nextMode() {
    const names = Object.keys(MODES);
    this.mode = names[(names.indexOf(this.mode) + 1) % names.length];
    this.level = { auto: 1, hoch: 0, niedrig: 4 }[this.mode];
    store(`${this.mode}:${this.level}`);
    this.apply();
  }

  apply() {
    const L = LEVELS[this.level];
    this.composer?.passes.forEach((p) => p.dispose?.());
    this.composer?.dispose();
    this.composer = null;
    if (L.bloom) {
      this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: L.samples }));
      const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.45, 0.9);
      // Das Leuchten ist ohnehin weich. In halber Auflösung kostet es nur ein Viertel.
      const setSize = bloom.setSize.bind(bloom);
      bloom.setSize = (w, h) => setSize(w / 2, h / 2);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(bloom);
      this.composer.addPass(new OutputPass());
    }
    this.watch.skip = 40;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio || 1, LEVELS[this.level].px);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    shared.pixel.value = h * ratio;
  }

  /** Misst die Bildzeiten und nimmt Auflösung weg, bis es flüssig läuft. Hoch geht es nie von selbst. */
  measure(ms) {
    const W = this.watch;
    if (this.mode !== 'auto' || ms > 250) return;
    if (W.skip > 0) { W.skip--; return; }
    W.sum += ms; W.n++;
    if (W.n < 45) return;
    const mean = W.sum / W.n;
    W.sum = W.n = 0;
    W.bad = mean > 19.5 ? W.bad + (mean > 30 ? 2 : 1) : 0;
    if (W.bad >= 2 && this.level < LEVELS.length - 1) {
      this.level++; W.bad = 0;
      store(`auto:${this.level}`);
      this.apply();
    }
  }

  /** Baut eine Strecke beim ersten Mal auf und merkt sie sich. */
  show(track) {
    const { course } = track;
    if (!this.worlds.has(course.id)) {
      const road = buildRoad(track), city = buildCity(track), group = new THREE.Group();
      group.add(city.group, road.group);
      this.worlds.set(course.id, { road, city, group, env: buildReflections(this.renderer, course) });
    }
    if (this.world) this.scene.remove(this.world.group);
    this.world = this.worlds.get(course.id);
    this.scene.add(this.world.group);
    this.scene.environment = this.world.env;
    this.scene.fog = new THREE.FogExp2(this.world.city.fog, 0.0015);
    this.sun.color.set(course.sky.corona).lerp(new THREE.Color(1, 1, 1), 0.35);
    this.sun.position.copy(this.world.city.sun);
    this.watch.skip = 40;
    return this.world;
  }

  /** Nebel: im Rennen dicht, im Überblick dünn, damit man die ganze Strecke sieht */
  haze(density) { this.scene.fog.density = density; shared.fog.value = density; }

  render() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
}
