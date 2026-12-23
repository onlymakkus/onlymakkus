// Umgebung: Himmel mit verfinsterter Sonne, Hochhäuser, Straßennetz, Luftverkehr und Spiegelungen.
import * as THREE from 'three';
import { Builder, canvasTexture, glow, seeded, shared, v3 } from './glow.js';

const SUN = v3(0.34, 0.2, -1).normalize();

function buildSky({ zenith, mid, horizon, corona }) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenith) }, uMid: { value: new THREE.Color(mid) },
      uHorizon: { value: new THREE.Color(horizon) }, uCorona: { value: new THREE.Color(corona) }, uSun: { value: SUN },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uZenith, uMid, uHorizon, uCorona, uSun;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(vec2(i, 3.0)), hash(vec2(i + 1.0, 3.0)), f * f * (3.0 - 2.0 * f)); }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.2, h));
        c = mix(c, uZenith, smoothstep(0.14, 0.7, h));
        // Sterne
        vec2 g = vec2(atan(d.x, d.z) * 90.0, d.y * 95.0), cell = floor(g);
        float r = hash(cell);
        float star = step(0.975, r) * smoothstep(0.16, 0.0, length(fract(g) - 0.5 - (vec2(hash(cell + 7.0), hash(cell + 13.0)) - 0.5) * 0.6));
        // Verfinsterte Sonne: schwarze Scheibe, brennender Rand
        vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), up = cross(side, uSun);
        vec2 q = vec2(dot(d, side), dot(d, up));
        float dist = dot(d, uSun) > 0.0 ? length(q) : 9.0, R = 0.105;
        float out1 = max(0.0, dist - R), ang = atan(q.y, q.x);
        float rays = 0.72 + 0.28 * noise(ang * 5.0 + 40.0) + 0.16 * noise(ang * 17.0 + 80.0);
        float halo = exp(-out1 * 17.0 / rays) * 0.62 + exp(-out1 * 5.0) * 0.26;
        float disc = smoothstep(R, R - 0.003, dist);
        float rim = exp(-abs(dist - R) * 420.0) * (0.55 + 0.9 * smoothstep(-0.4, 1.0, dot(q / max(dist, 0.001), normalize(vec2(-0.6, 0.8)))));
        c += star * (0.35 + 0.65 * hash(cell + 3.0)) * smoothstep(0.06, 0.35, h) * (1.0 - disc);
        c += uCorona * halo * (1.0 - disc);
        c = mix(c, vec3(0.004, 0.004, 0.007), disc);
        c += mix(uCorona, vec3(1.0), 0.45) * rim * 2.6;
        // Zwei Reihen ferner Türme, dunkel im Dunst
        float az = atan(d.x, d.z) * 57.0;
        for (int i = 0; i < 2; i++) {
          float s = i == 0 ? 0.75 : 0.42, id = floor(az * s + float(i) * 31.0);
          float top = 0.012 + 0.075 * pow(hash(vec2(id, 5.0 + float(i))), 2.4) * (i == 0 ? 1.25 : 0.85) + 0.02 * noise(az * 0.06 + float(i) * 9.0);
          c = mix(c, uHorizon * (i == 0 ? 0.62 : 0.34), step(d.y, top) * 0.9);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return mesh;
}

/** Fensterraster. Eine Kachel hat 32 x 32 Fenster, die Türme schneiden sich ihren Teil heraus. */
function windowTexture(course) {
  const rnd = seeded(course.id + 'fenster');
  const tones = ['#ffd9a8', '#ffc78a', '#cfe2ff', '#e9edf8', course.accent, course.second];
  return canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 32; y++) {
      const floor = rnd() < 0.12 ? 0.75 : 0.17; // manche Etagen arbeiten durch
      const tone = tones[Math.floor(rnd() * 4)];
      for (let x = 0; x < 32; x++) {
        if (rnd() > floor) continue;
        c.globalAlpha = 0.25 + rnd() * 0.7;
        c.fillStyle = rnd() < 0.06 ? tones[4 + Math.floor(rnd() * 2)] : tone;
        c.fillRect(x * 16 + 3, y * 16 + 5, 10, 6);
      }
    }
  });
}

function buildTowers(track, base) {
  const { course } = track, rnd = seeded(course.id), body = new Builder(), neon = new Builder(), signs = new Builder();
  const xs = track.p.map((p) => p.x), zs = track.p.map((p) => p.z), pad = 620;
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, z0 = Math.min(...zs) - pad, z1 = Math.max(...zs) + pad;
  const taken = [];
  const box = (x, z, w, d, y0, y1, u0, v0) => {
    const [l, r, n, s] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2], U = 96, V = 96; // Meter je Kachel
    const side = (a, b, len) => body.quad(v3(a[0], y0, a[1]), v3(b[0], y0, b[1]), v3(b[0], y1, b[1]), v3(a[0], y1, a[1]),
      [[u0, v0], [u0 + len / U, v0], [u0 + len / U, v0 + (y1 - y0) / V], [u0, v0 + (y1 - y0) / V]]);
    side([l, s], [r, s], w); side([r, s], [r, n], d); side([r, n], [l, n], w); side([l, n], [l, s], d);
    // Dach: UV auf eine dunkle Stelle legen
    body.quad(v3(l, y1, s), v3(r, y1, s), v3(r, y1, n), v3(l, y1, n), [[0, 0], [0, 0], [0, 0], [0, 0]]);
  };
  let tries = 0;
  while (taken.length < 420 && tries++ < 6000) {
    const w = 24 + rnd() * 34, d = 24 + rnd() * 34;
    const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), reach = Math.hypot(w, d) / 2;
    let near = Infinity, level = 0;
    for (let i = 0; i < track.count; i += 6) {
      const q = Math.hypot(track.p[i].x - x, track.p[i].z - z);
      if (q < near) { near = q; level = track.p[i].y; }
    }
    if (near < reach + 26) continue;
    if (taken.some((t) => Math.abs(t[0] - x) < (t[2] + w) / 2 + 7 && Math.abs(t[1] - z) < (t[3] + d) / 2 + 7)) continue;
    taken.push([x, z, w, d]);
    const far = Math.min(1, near / 420);
    const top = level + (near < 120 ? -14 + rnd() * 74 : 8 + rnd() ** 2 * (110 + far * 130));
    const u = Math.floor(rnd() * 32) / 32, v = Math.floor(rnd() * 32) / 32;
    body.tint('#ffffff', 0.55 + rnd() * 0.45);
    const tier = rnd() < 0.55 ? 0.62 + rnd() * 0.25 : 1;
    const mid = base + (top - base) * tier;
    box(x, z, w, d, base, mid, u, v);
    let tw = w, td = d;
    if (tier < 1) { tw *= 0.68; td *= 0.68; box(x, z, tw, td, mid, top, v, u); }
    // Leuchtkante am Dach, bei wenigen auch senkrecht
    if (rnd() < 0.3) {
      neon.tint(rnd() < 0.68 ? course.accent : course.second, 0.8);
      const a = tw / 2 + 0.3, b = td / 2 + 0.3, h = 0.8;
      for (const [p, q] of [[[-a, b], [a, b]], [[a, b], [a, -b]], [[a, -b], [-a, -b]], [[-a, -b], [-a, b]]]) {
        neon.quad(v3(x + p[0], top - h, z + p[1]), v3(x + q[0], top - h, z + q[1]), v3(x + q[0], top, z + q[1]), v3(x + p[0], top, z + p[1]));
      }
    }
    if (rnd() < 0.22) { // Antenne
      const r = 0.7; body.tint('#666a78');
      body.loft([[top, r], [top + 16 + rnd() * 26, 0.15]].map(([y, k]) => [[-k, -k], [-k, k], [k, k], [k, -k]].map(([a, b]) => v3(x + a, y, z + b))));
    }
    // Leuchttafeln an Türmen, die nah an der Bahn stehen
    if (near < 110 && top - level > 24 && signs.pos.length < 14 * 18) {
      let best = 0, bd = Infinity;
      track.p.forEach((p, i) => { const q = Math.hypot(p.x - x, p.z - z); if (q < bd) { bd = q; best = i; } });
      const p = track.p[best], dx = p.x - x, dz = p.z - z, alongX = Math.abs(dx) / w > Math.abs(dz) / d;
      const sw = Math.min(alongX ? td : tw, 30) * 0.8, sh = sw / 2, sy = Math.min(top - sh - 3, level + 10 + rnd() * 10);
      const row = Math.floor(rnd() * 4) / 4;
      const c = alongX ? v3(x + Math.sign(dx) * (w / 2 + 0.5), sy, z) : v3(x, sy, z + Math.sign(dz) * (d / 2 + 0.5));
      const e = alongX ? v3(0, 0, -Math.sign(dx) * sw / 2) : v3(Math.sign(dz) * sw / 2, 0, 0);
      signs.quad(c.clone().sub(e), c.clone().add(e), c.clone().add(e).add(v3(0, sh, 0)), c.clone().sub(e).add(v3(0, sh, 0)),
        [[0, row], [1, row], [1, row + 0.25], [0, row + 0.25]]);
    }
  }
  return { body: body.geometry(), neon: neon.geometry(), signs: signs.geometry() };
}

const signTexture = (course) => canvasTexture(512, 1024, (c, w, h) => {
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  ['OM', 'DRIFT', 'MAKKUS', course.name.split(' ')[0].toUpperCase()].forEach((text, i) => {
    const y = i * 256, color = i % 2 ? course.second : course.accent;
    c.strokeStyle = color; c.lineWidth = 7; c.strokeRect(14, y + 14, w - 28, 228);
    c.fillStyle = color; c.globalAlpha = 0.14; c.fillRect(14, y + 14, w - 28, 228); c.globalAlpha = 1;
    c.font = "800 190px 'Big Shoulders Display', 'Arial Narrow', sans-serif";
    c.fillStyle = i % 2 ? color : '#ffe9dc';
    c.fillText(text, w / 2, y + 140, w - 70);
  });
}, { repeat: false });

/** Lichterketten von Fluggleitern zwischen den Türmen: ein Zeichenaufruf, Bewegung im Shader. */
function buildTraffic(track, base) {
  const rnd = seeded(track.course.id + 'verkehr'), pos = [], dir = [], col = [];
  const warm = new THREE.Color('#ffb27a'), cold = new THREE.Color('#bcd8ff');
  for (let lane = 0; lane < 12; lane++) {
    const alongX = lane % 2 === 0, y = base + 26 + rnd() * 34 + (lane > 8 ? 130 : 0), off = (rnd() - 0.5) * 1500, way = rnd() < 0.5 ? -1 : 1;
    for (let i = 0; i < 46; i++) {
      const s = rnd() * 2400 - 1200, o = off + (rnd() - 0.5) * 7;
      pos.push(alongX ? s : o, y + rnd() * 3, alongX ? o : s);
      dir.push(alongX ? way : 0, alongX ? 0 : way, 34 + rnd() * 12);
      (way > 0 ? warm : cold).toArray(col, col.length);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mid = track.p.reduce((a, p) => a.add(p), v3(0, 0, 0)).divideScalar(track.count);
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { uTime: shared.time, uScale: shared.pixel },
    vertexShader: `attribute vec3 aDir; uniform float uTime, uScale; varying vec3 vColor; varying float vA;
      void main() { vec3 p = position; vec2 move = aDir.xy * aDir.z * uTime;
        p.xz = mod(p.xz + move * abs(sign(aDir.xy)) + 1200.0, 2400.0) - 1200.0;
        vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uScale * 2.4 / -mv.z, 1.0, 9.0); vColor = color; vA = exp(-pow(-mv.z * 0.0013, 2.0)); }`,
    fragmentShader: `varying vec3 vColor; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vColor, vA * smoothstep(0.5, 0.05, d) * 0.85);
        #include <colorspace_fragment>
      }`,
  }));
  points.position.set(mid.x, 0, mid.z); points.frustumCulled = false;
  return points;
}
shared.pixel = { value: 600 };

/** Kleine Szene nur für Spiegelungen: dunkler Raum mit Leuchtstreifen in den Farben der Strecke. */
export function buildReflections(renderer, course) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(course.sky.mid).multiplyScalar(0.75);
  const panel = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m);
  };
  panel(course.sky.corona, 7, 5, 1.6, 6, 4, -16);
  panel(course.accent, 5, 1, 12, -14, 3, -4);
  panel(course.second, 4, 1, 12, 14, 3, 5);
  panel('#cfd9f2', 2.4, 16, 2.5, 0, 14, 2);
  panel('#9fb0d8', 1.3, 24, 1.2, 0, 3, 16);
  panel(course.sky.horizon, 2.2, 60, 5, 0, 1, -22);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return target.texture;
}

export function buildCity(track) {
  const { course } = track, group = new THREE.Group();
  const base = Math.min(...track.p.map((p) => p.y)) - 78;
  const fog = new THREE.Color(course.sky.horizon).lerp(new THREE.Color(course.sky.mid), 0.35);
  const { body, neon, signs } = buildTowers(track, base);
  const windows = windowTexture(course);
  group.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({
    color: 0x14161e, metalness: 0.3, roughness: 0.55, emissive: 0xffffff, emissiveMap: windows, emissiveIntensity: 0.8, vertexColors: true, envMapIntensity: 0.45,
  })));
  group.add(new THREE.Mesh(neon, glow('')));
  const tex = signTexture(course);
  group.add(new THREE.Mesh(signs, glow('vec4 t = texture2D(uMap, vUv); c = t.rgb * 1.15; a = 0.9 - 0.1 * step(0.5, fract(vUv.y * 220.0));', { head: 'uniform sampler2D uMap;', uniforms: { uMap: { value: tex } } })));

  // Straßennetz tief unten
  const streets = canvasTexture(256, 256, (c, w, h) => {
    const rnd = seeded(course.id + 'strasse');
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    c.fillStyle = course.accent + '44'; c.fillRect(0, 0, w, 10); c.fillRect(0, 0, 10, h);
    c.fillStyle = '#ffd9a8';
    for (let i = 0; i < 90; i++) { c.globalAlpha = 0.3 + rnd() * 0.7; const a = rnd() * 256, b = 1 + rnd() * 8; if (i % 2) c.fillRect(a, b, 3, 1.6); else c.fillRect(b, a, 1.6, 3); }
  });
  streets.repeat.set(36, 36);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4600, 4600), new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 0.9, metalness: 0, emissive: 0xffffff, emissiveMap: streets, emissiveIntensity: 0.7 }));
  ground.rotation.x = -Math.PI / 2;
  const mid = new THREE.Box3().setFromPoints(track.p).getCenter(v3());
  ground.position.set(mid.x, base, mid.z);
  group.add(ground, buildTraffic(track, base));
  const sky = buildSky(course.sky);
  group.add(sky);
  group.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  return { group, fog, center: mid, sun: SUN };
}
