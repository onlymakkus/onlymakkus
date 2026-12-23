// Die Arena: Spiegelboden aus Obsidian-Platten, Runenband, schwebender Fels, Himmel und zerbrochener Ring.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { TUNING } from './combat.js';
import { Forge, FX_LAYER, glow, obsidian, seeded, shared, v3 } from './glass.js';

const EDGE = TUNING.arena + 1.2;

const FLOOR = {
  name: 'Obsidianboden',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
    void main() { vUv = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec3 uAccent; uniform vec4 uHero, uFoe; uniform float uTime, uMirror, uHeat, uPulse, uCalm;
    varying vec4 vUv; varying vec3 vW;
    float h1(float n) { return fract(sin(n * 91.345) * 47453.545); }
    float h2(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
    float line(float d, float w, float px) { return 1.0 - smoothstep(w, w + px, abs(d)); }
    void main() {
      vec2 p = vW.xz; float r = length(p), a = atan(p.x, p.y), px = max(fwidth(p.x), fwidth(p.y)) * 1.3;
      // Platten: Ringe, je Ring versetzt geteilt
      const float W = 2.35;
      float ri = floor(r / W), n = floor(ri * 5.0 + 6.0), s = (a / 6.28318 + 0.5 + h1(ri)) * n;
      vec2 id = vec2(ri, mod(floor(s), n));
      float dr = min(fract(r / W), 1.0 - fract(r / W)) * W, da = min(fract(s), 1.0 - fract(s)) / n * 6.28318 * r, e = min(dr, da);
      float tone = h2(id), groove = 1.0 - smoothstep(0.018, 0.018 + px, e), bevel = 1.0 - smoothstep(0.0, 0.14, e);
      vec2 tilt = (vec2(h2(id + 3.1), h2(id + 7.7)) - 0.5) * 0.05;

      vec3 V = normalize(cameraPosition - vW);
      float fres = pow(1.0 - max(V.y, 0.0), 3.0);
      vec3 col = vec3(0.0085, 0.0098, 0.0145) * (0.55 + tone * 1.1) + vec3(0.03, 0.034, 0.045) * bevel * 0.5;

      vec4 uv = vUv; uv.xy += tilt * uv.w;
      float blur = (0.0016 + tone * 0.004) * uv.w;
      vec3 mir = texture2DProj(tDiffuse, uv).rgb * 0.4;
      mir += texture2DProj(tDiffuse, uv + vec4(blur, blur * 1.7, 0.0, 0.0)).rgb * 0.2 + texture2DProj(tDiffuse, uv + vec4(-blur, blur * 1.7, 0.0, 0.0)).rgb * 0.2 + texture2DProj(tDiffuse, uv + vec4(0.0, blur * 4.0, 0.0, 0.0)).rgb * 0.2;
      col += min(mir, 2.5) * (0.16 + 0.62 * fres) * (0.55 + tone * 0.6) * (1.0 - groove * 0.8) * uMirror;
      col += vec3(0.05, 0.06, 0.085) * fres * (0.4 + tone) * (1.0 - uMirror);

      // Schatten unter den Figuren, ihr Licht auf dem Glas
      vec2 dh = p - uHero.xy, df = p - uFoe.xy;
      float lh = dot(dh, dh), lf = dot(df, df);
      col *= 1.0 - 0.75 * exp(-lh * 2.6); col *= 1.0 - 0.7 * exp(-lf / (uFoe.w * uFoe.w));
      vec3 cy = vec3(0.16, 0.78, 1.0);
      float gh = exp(-lh * 0.16) * uHero.z, gf = exp(-lf / (uFoe.w * uFoe.w * 7.0)) * uFoe.z;
      col += (cy * gh * 0.03 + uAccent * gf * 0.055) * (0.5 + tone);

      // Im Kampf treten die Linien zurück, damit nur Warnzonen in Bernstein und Rot leuchten
      vec3 ink = mix(uAccent, vec3(0.2, 0.27, 0.4), uCalm);
      // Fugen glimmen, in der Nähe der Kämpfer stärker
      float wave = 0.5 + 0.5 * sin(uTime * 0.7 - r * 0.45);
      col += ink * groove * (0.03 + 0.07 * wave * uHeat + gf * (0.55 - 0.3 * uCalm)) + cy * groove * gh * 0.6;

      // Kreise und Stern in der Mitte
      float fine = max(line(r - 4.7, 0.022, px), line(r - 11.75, 0.03, px));
      float seg = abs(fract(a / 6.28318 * 9.0) - 0.5); fine = max(fine, line(r - 5.1, 0.05, px) * step(0.2, seg));
      vec2 q = p; float star = 0.0;
      for (int i = 0; i < 3; i++) { float an = 1.0472 * float(i) + 0.26; vec2 d = vec2(cos(an), sin(an)); star = max(star, line(abs(dot(q, d)) - 2.35, 0.02, px) * step(r, 4.7)); }
      fine = max(fine, star * 0.8);
      col += ink * fine * (0.2 + 0.4 * uPulse);

      // Runenband: je Zelle ein Zeichen aus wenigen Strichen
      float bu = (a / 6.28318 + 0.5) * 60.0, cell = floor(bu); vec2 g = vec2((fract(bu) - 0.5) * 1.55, (r - 15.5) / 0.62);
      if (abs(g.y) < 1.0 && abs(g.x) < 0.5) {
        float gp = px / 0.62, m = 0.0, k = h1(cell + 5.0), k2 = h1(cell + 17.0), k3 = h1(cell + 31.0);
        m = max(m, line(g.x - (k < 0.5 ? -0.3 : 0.3), 0.045, gp) * step(abs(g.y), 0.8));
        m = max(m, line(g.y - (k2 - 0.5) * 1.3, 0.045, gp) * step(abs(g.x), 0.3));
        if (k3 > 0.35) m = max(m, line(g.y - g.x * (k > 0.5 ? 1.7 : -1.7) - 0.2, 0.07, gp * 1.8) * step(abs(g.x), 0.3) * step(abs(g.y), 0.8));
        if (k2 > 0.6) m = max(m, line(g.x + (k < 0.5 ? -0.3 : 0.3), 0.045, gp) * step(abs(g.y - 0.4), 0.4));
        float run = pow(max(0.0, cos((bu / 60.0 - uTime * 0.035) * 6.28318 * 2.0)), 10.0);
        col += mix(ink, vec3(1.0), 0.15) * m * (0.12 + run * 0.9 + 0.35 * uPulse + 0.25 * uHeat) * (1.0 - 0.45 * uCalm);
      }
      col += ink * max(line(r - 14.45, 0.018, px), line(r - 16.55, 0.018, px)) * 0.35;
      // Rand der Arena
      col += mix(uAccent, vec3(1.0, 0.95, 0.9), 0.25) * (line(r - ${TUNING.arena.toFixed(1)} - 0.45, 0.05, px) * 1.5 + 0.05 * smoothstep(3.5, 0.0, abs(r - ${TUNING.arena.toFixed(1)} - 0.45)));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export class Arena {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    this.accent = new THREE.Color('#ffab2e');
    const mirror = (this.mirror = new Reflector(new THREE.CircleGeometry(EDGE, 96), { shader: FLOOR, textureWidth: 64, textureHeight: 64, multisample: 0 }));
    mirror.rotation.x = -Math.PI / 2;
    const u = (this.u = mirror.material.uniforms);
    Object.assign(u, { uTime: shared.time, uAccent: { value: this.accent }, uHero: { value: new THREE.Vector4(0, 13, 1, 1) }, uFoe: { value: new THREE.Vector4(0, 0, 1, 2) }, uMirror: { value: 1 }, uHeat: { value: 0 }, uPulse: { value: 0 }, uCalm: { value: 0 } });
    const reflect = mirror.onBeforeRender;
    mirror.onBeforeRender = (r, s, camera) => {
      if (!u.uMirror.value) return;
      mirror.getReflectionCamera(camera).layers.set(0);
      reflect.call(mirror, r, s, camera);
    };

    this.stone = obsidian('#8a97b8', { rough: 0.35, rimPower: 0.5 });
    this.group = new THREE.Group();
    this.group.add(mirror, this.#rock(), this.#drift(), this.#halo(), this.#embers());
    scene.add(this.group);
    this.#sky();
  }

  setMirror(scale, w, h, samples) {
    const target = this.mirror.getRenderTarget();
    this.u.uMirror.value = scale ? 1 : 0;
    if (target.samples !== samples) { target.samples = samples; target.dispose(); }
    target.setSize(Math.max(64, Math.round(w * scale)), Math.max(64, Math.round(h * scale)));
  }

  /** Rand aus Blöcken und der Fels darunter: ein Mesh */
  #rock() {
    const f = new Forge(), rand = seeded(7), n = 48;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 6.2832, w = (6.2832 * (EDGE + 0.4)) / n, h = 1 + rand() * 0.9, big = i % 6 === 0;
      f.ink('#14161d').slab([Math.sin(a) * (EDGE + 0.55), -h / 2 + 0.14, Math.cos(a) * (EDGE + 0.55)], [w * 0.97, h, 1.3], { turn: [0, a, 0], bottom: 0.8, bevel: 0.1 });
      if (big) {
        f.slab([Math.sin(a) * (EDGE + 1.3), -0.35, Math.cos(a) * (EDGE + 1.3)], [1.5, 2.3, 0.9], { turn: [0, a, 0], top: 0.45, lean: [0, 0] });
        f.ink('#ff7a2a', 1.6).slab([Math.sin(a) * (EDGE + 0.83), 0.3, Math.cos(a) * (EDGE + 0.83)], [0.1, 0.55, 0.1], { turn: [0, a, 0] });
      }
    }
    const rings = [[0, EDGE + 0.2], [-1.6, EDGE - 0.6], [-4, EDGE * 0.78], [-9, EDGE * 0.42], [-17, EDGE * 0.12]].map(([y, r]) => Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * 6.2832, k = r * (y ? 0.86 + rand() * 0.28 : 1); return v3(Math.sin(a) * k, y - (y ? rand() * 1.5 : 0.02), Math.cos(a) * k);
    }));
    f.ink('#0c0d12').hull(rings);
    // Glutadern im Fels
    f.ink('#ff5a1f', 0.8);
    for (let i = 0; i < 14; i++) { const a = rand() * 6.2832, r = EDGE * (0.45 + rand() * 0.42); f.slab([Math.sin(a) * r, -3 - (1 - r / EDGE) * 11, Math.cos(a) * r], [0.12, 2 + rand() * 3, 0.12], { turn: [0.5, a, 0.3 * rand()] }); }
    return new THREE.Mesh(f.geometry(), this.stone);
  }

  /** Brocken, die um die Arena treiben: ein Zeichenaufruf */
  #drift() {
    const f = new Forge(), rand = seeded(21);
    f.ink('#15171f').gem([0, 0, 0], [1, 1.7, 0.75], { sides: 5, up: 0.62 });
    const n = 70, mesh = (this.rocks = new THREE.InstancedMesh(f.geometry(), this.stone, n)), o = new THREE.Object3D();
    this.rockData = [];
    for (let i = 0; i < n; i++) {
      const a = rand() * 6.2832, r = 31 + rand() * 45, s = 0.5 + rand() ** 3 * 5;
      o.position.set(Math.sin(a) * r, -14 + rand() * 24 - (r < 40 ? 6 : 0), Math.cos(a) * r); o.rotation.set(rand() * 0.8, rand() * 6, rand() * 0.8); o.scale.setScalar(s); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Zerbrochener Ring am Himmel */
  #halo() {
    const f = new Forge(), rand = seeded(5), n = 40;
    for (let i = 0; i < n; i++) {
      if (i % 13 > 10) continue;
      const a = (i / n) * 6.2832, loose = rand() < 0.2 ? 4 + rand() * 5 : 0, r = 118 + loose, len = (6.2832 * r) / n;
      const at = [Math.sin(a) * r, loose * (rand() - 0.5) * 3, Math.cos(a) * r], turn = [rand() * 0.12 * (loose ? 4 : 1), a, rand() * 0.1 * (loose ? 4 : 1)];
      f.ink('#191c26').slab(at, [len * (0.8 + rand() * 0.18), 5 + rand() * 4, 5], { turn, cut: 0.4 });
      if (!loose) { f.ink('#ff8a3c', 1.1); f.slab([Math.sin(a) * (r - 2.7), 0.4, Math.cos(a) * (r - 2.7)], [len * 0.7, 0.35, 0.3], { turn: [0, a, 0] }); }
    }
    const m = new THREE.Mesh(f.geometry(), obsidian('#7f8db3', { rough: 0.5, rimPower: 0.9 }));
    m.material.fog = false;
    m.rotation.set(0.42, 0, 0.3); m.position.set(0, 24, 0);
    return (this.halo = m);
  }

  /** Aufsteigende Glut: Bewegung rechnet die Grafikkarte */
  #embers() {
    const rand = seeded(3), n = 260, pos = [], seed = [];
    for (let i = 0; i < n; i++) { const a = rand() * 6.2832, r = Math.sqrt(rand()) * 34; pos.push(Math.sin(a) * r, rand() * 26, Math.cos(a) * r); seed.push(rand()); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.time, uAccent: { value: this.accent } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed; uniform float uTime; varying float vA;
        void main() { vec3 p = position; p.y = mod(p.y + uTime * (0.25 + seed * 0.9), 26.0) - 7.0; p.x += sin(uTime * 0.5 + seed * 40.0) * 0.8;
          vec4 mv = viewMatrix * vec4(p, 1.0); vA = smoothstep(-7.0, -2.0, p.y) * smoothstep(19.0, 8.0, p.y) * (0.4 + 0.6 * sin(uTime * 2.0 + seed * 60.0)) * smoothstep(1.0, 4.0, -mv.z);
          gl_PointSize = clamp((14.0 + seed * 34.0) / -mv.z, 1.0, 6.0) * 1.6; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uAccent; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(uAccent, vec3(1.0, 0.9, 0.8), 0.25), vA * smoothstep(0.5, 0.05, d));
          #include <colorspace_fragment>
        }`,
    }));
    m.frustumCulled = false; m.layers.set(FX_LAYER);
    return m;
  }

  /** Himmel und Spiegelungen werden je Boss einmal gerechnet und dann nur noch gelesen */
  #sky() {
    this.skyU = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uA, uB; varying vec3 vD;
        float h(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float ns(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float fbm(vec3 p) { float v = 0.0, k = 0.5; for (int i = 0; i < 6; i++) { v += ns(p) * k; p = p * 2.03 + 7.1; k *= 0.5; } return v; }
        void main() {
          vec3 d = normalize(vD); vec3 q = d * 2.2 + 11.0;
          float w = fbm(q + fbm(q * 1.6) * 1.7), band = exp(-pow((d.y - 0.12 + d.x * 0.35) * 2.0, 2.0));
          float cloud = smoothstep(0.42, 0.8, w) * (0.25 + band * 1.2), fine = fbm(q * 5.0 + 3.0);
          vec3 c = vec3(0.0035, 0.004, 0.0075) + uA * cloud * (0.35 + fine) * 0.62 + uB * smoothstep(0.35, 0.75, fbm(q * 0.9 + 20.0)) * 0.3;
          c *= smoothstep(-0.95, 0.1, d.y) * 0.85 + 0.15;
          for (int k = 0; k < 2; k++) { float s = k == 0 ? 130.0 : 240.0; vec3 g = d * s, i = floor(g); float r = h(i + float(k) * 57.0);
            float on = step(0.988, r), z = length(fract(g) - 0.5); c += on * smoothstep(k == 0 ? 0.3 : 0.4, 0.0, z) * (r - 0.988) * 95.0 * mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.8, 0.6), h(i + 9.0)) * (1.0 - cloud * 0.8); }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.skyScene = new THREE.Scene();
    this.skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat));
    this.cube = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cubeCam = new THREE.CubeCamera(0.1, 50, this.cube);
    // Lichtflächen, die nur in den Spiegelungen auftauchen
    this.panels = new THREE.Group();
    for (const [x, y, z, w, hh, c, s] of [[-7, 3, 4, 1.2, 7, '#bfe4ff', 5], [7, 2, 3, 0.7, 6, '#ffffff', 4], [0, 8, 0, 6, 0.8, '#dfe8ff', 5], [5, 4, -7, 3, 1, '#ff9a4a', 9], [-5, 1, -7, 0.6, 5, '#35d0ff', 7]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(s), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); this.panels.add(m);
    }
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
  }

  /** Stimmung des Bosses: Akzentfarbe, Himmel, Spiegelungen */
  theme(def) {
    this.target = new THREE.Color(def.accent);
    this.accent.copy(this.target);
    if (this.themed === def.id) return;
    this.themed = def.id;
    this.skyU.uA.value.set(def.sky[0]).multiplyScalar(2.6); this.skyU.uB.value.set(def.sky[1]).multiplyScalar(1.6);
    const tone = this.renderer.toneMapping; this.renderer.toneMapping = THREE.NoToneMapping;
    this.panels.visible = false;
    this.cubeCam.update(this.renderer, this.skyScene);
    this.panels.visible = true; this.skyScene.add(this.panels);
    this.env?.dispose();
    this.env = this.pmrem.fromScene(this.skyScene, 0.02);
    this.skyScene.remove(this.panels);
    this.renderer.toneMapping = tone;
    this.scene.background = this.cube.texture; this.scene.environment = this.env.texture;
    this.scene.fog.color.set(def.sky[0]).multiplyScalar(0.12);
  }

  /** hero/foe: { x, z, glow, size } */
  update(dt, hero, foe, heat, pulse, calm = 1) {
    this.u.uCalm.value += (calm * 0.85 - this.u.uCalm.value) * Math.min(1, dt * 4);
    this.u.uHero.value.set(hero.x, hero.z, hero.glow, 1); this.u.uFoe.value.set(foe.x, foe.z, foe.glow, foe.size);
    this.u.uHeat.value += (heat - this.u.uHeat.value) * Math.min(1, dt * 2); this.u.uPulse.value = pulse;
    this.rocks.rotation.y += dt * 0.008; this.rocks.position.y = Math.sin(shared.time.value * 0.3) * 0.4;
    this.halo.rotation.y -= dt * 0.004;
    this.stone.userData.uHeat.value = 0.8 + 0.4 * Math.sin(shared.time.value * 0.9) + heat * 0.5;
  }
}
