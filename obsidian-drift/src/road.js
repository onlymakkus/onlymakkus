// Alles, was an der Bahn hängt: Fahrbahn, Leitplanken, Glaszaun, Boost-Pads, Tore, Lichtrahmen, Stützen.
import * as THREE from 'three';
import { Builder, canvasTexture, glow, seeded, v3 } from './glow.js';
import { newFrame } from './tracks.js';

const TILE = 48; // so viele Meter Bahn zeigt eine Kachel der Fahrbahn-Textur

const at = (f, x, h, d = 0) => v3().copy(f.p).addScaledVector(f.r, x).addScaledVector(f.u, h).addScaledVector(f.t, d);

/** Zieht ein Querschnitt-Band über die ganze Runde. profile(frame) liefert [x, h]-Paare. */
function ribbon(track, profile, { stride = 1, colors, smooth = false } = {}) {
  const f = newFrame(), n = Math.floor(track.count / stride), m = profile(track.sample(0, f)).length;
  const pos = [], uv = [], col = [], index = [], nor = [];
  for (let i = 0; i <= n; i++) {
    const s = i === n ? track.length : i * stride * track.step;
    track.sample(s, f);
    profile(f).forEach(([x, h], j) => {
      const p = at(f, x, h);
      pos.push(p.x, p.y, p.z);
      nor.push(f.u.x, f.u.y, f.u.z);
      uv.push(m > 1 ? j / (m - 1) : 0, s);
      const c = colors?.[j] ?? [1, 1, 1];
      col.push(c[0], c[1], c[2]);
      if (i && j) { const a = i * m + j; index.push(a - m - 1, a - m, a, a - m - 1, a, a - 1); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  if (!smooth) g.computeVertexNormals();
  return g;
}

function roadTextures(course) {
  const rnd = seeded(course.id);
  // Platten aus Obsidian: jede etwas anders poliert, dazwischen matte Fugen
  const plates = [];
  for (let y = 0; y < 1024; y += 128) {
    let x = 0;
    while (x < 512) { const w = 64 + Math.floor(rnd() * 3) * 32; plates.push([x, y, w, 128, rnd()]); x += w; }
  }
  const map = canvasTexture(512, 1024, (c, w, h) => {
    c.fillStyle = '#0c0d12'; c.fillRect(0, 0, w, h);
    for (const [x, y, pw, ph, r] of plates) { c.fillStyle = `rgba(120,130,155,${0.03 + r * 0.075})`; c.fillRect(x + 1, y + 1, pw - 2, ph - 2); }
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 0, 26, h); c.fillRect(w - 26, 0, 26, h);
  });
  const rough = canvasTexture(512, 1024, (c, w, h) => {
    c.fillStyle = '#dcdcdc'; c.fillRect(0, 0, w, h);
    for (const [x, y, pw, ph, r] of plates) { const v = 118 + r * 60; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x + 1, y + 1, pw - 2, ph - 2); }
  }, { srgb: false });
  const light = canvasTexture(512, 1024, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    // Widerschein der Leitplanken auf der glatten Fläche
    for (const dir of [0, 1]) {
      const g = c.createLinearGradient(dir ? w : 0, 0, dir ? w - 150 : 150, 0);
      g.addColorStop(0, course.accent + '66'); g.addColorStop(0.3, course.accent + '1f'); g.addColorStop(1, course.accent + '00');
      c.fillStyle = g; c.fillRect(dir ? w - 150 : 0, 0, 150, h);
    }
    c.fillStyle = course.accent; c.fillRect(30, 0, 4, h); c.fillRect(w - 34, 0, 4, h);
    c.fillStyle = 'rgba(205,215,240,.16)';
    for (let y = 0; y < h; y += 128) c.fillRect(34, y, w - 68, 1.5);
    c.fillStyle = 'rgba(225,232,250,.6)';
    for (let y = 0; y < h; y += 256) c.fillRect(w / 2 - 2.5, y + 40, 5, 120);
    // Kleine Winkel zeigen die Fahrtrichtung
    c.strokeStyle = course.second + '88'; c.lineWidth = 5;
    for (const x of [w * 0.25, w * 0.75]) { c.beginPath(); c.moveTo(x - 20, 530); c.lineTo(x, 494); c.lineTo(x + 20, 530); c.stroke(); }
  });
  return { map, rough, light };
}

/** Rahmen quer über die Bahn: `outline` außen herum, `depth` in Fahrtrichtung. */
function hoop(builder, f, outline, thick, depth, from = 0) {
  const cx = 0, cy = 5;
  const inner = outline.map(([x, h]) => {
    const l = Math.hypot(x - cx, h - cy);
    return [x - ((x - cx) / l) * thick, h - ((h - cy) / l) * thick];
  });
  for (let i = 0; i < outline.length - 1; i++) {
    const c = [inner[i], inner[i + 1], outline[i + 1], outline[i]];
    const d0 = from - depth / 2, d1 = from + depth / 2;
    builder.block([...c.map(([x, h]) => at(f, x, h, d0)), ...c.map(([x, h]) => at(f, x, h, d1))]);
  }
}

const gateShape = (w) => {
  const a = w / 2 + 1.6;
  return [[-a, -1], [-a - 1.2, 6], [-a + 4, 13], [-a * 0.42, 15.5], [a * 0.42, 15.5], [a - 4, 13], [a + 1.2, 6], [a, -1]];
};
const ringShape = (w) => {
  const a = w / 2 + 1.2;
  return [[-a, -0.5], [-a - 1.6, 5], [-a * 0.55, 11], [a * 0.55, 11], [a + 1.6, 5], [a, -0.5]];
};

export function buildRoad(track) {
  const { course } = track, group = new THREE.Group(), f = newFrame();
  const accent = new THREE.Color(course.accent), second = new THREE.Color(course.second);
  const add = (geometry, material, order = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order; mesh.matrixAutoUpdate = false;
    group.add(mesh);
    return mesh;
  };

  // Fahrbahn
  const { map, rough, light } = roadTextures(course);
  const road = ribbon(track, ({ w }) => [[-w / 2, 0], [-w / 4, 0], [0, 0], [w / 4, 0], [w / 2, 0]], { smooth: true });
  const uv = road.attributes.uv, tiles = Math.round(track.length / TILE);
  for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) / track.length) * tiles);
  add(road, new THREE.MeshStandardMaterial({
    map, roughnessMap: rough, emissiveMap: light, emissive: 0xffffff, emissiveIntensity: 1.15, metalness: 0.5, roughness: 0.8, envMapIntensity: 0.9,
  }));

  // Leitplanken und Unterseite als ein Körper
  const dark = new THREE.MeshStandardMaterial({ color: 0x191b22, metalness: 0.75, roughness: 0.34, side: THREE.DoubleSide, flatShading: true });
  add(ribbon(track, ({ w }) => {
    const a = w / 2;
    return [[-a, 0], [-a - 0.15, 1.15], [-a - 0.9, 1.3], [-a - 1.5, 0.2], [-a * 0.7, -2.4], [a * 0.7, -2.4], [a + 1.5, 0.2], [a + 0.9, 1.3], [a + 0.15, 1.15], [a, 0]];
  }, { stride: 2 }), dark);

  // Lichtleisten: laufen in Fahrtrichtung mit und zeigen so auch die nächste Kurve
  const strip = glow(`
    float run = fract(vUv.y / 32.0 - uTime * 1.6);
    float seg = smoothstep(0.02, 0.06, fract(vUv.y / 8.0)) ;
    c *= (1.25 + 1.5 * smoothstep(0.72, 1.0, run)) * (0.35 + 0.65 * seg);`);
  for (const side of [-1, 1]) {
    add(ribbon(track, ({ w }) => [[side * (w / 2 + 0.02), 0.62], [side * (w / 2 + 0.08), 0.98]], { colors: [accent.toArray(), accent.toArray()] }), strip, 3);
  }
  // Außenkante unten, damit man die Bahn auch von fern und von unten erkennt
  const line = glow('c *= 0.9;');
  for (const side of [-1, 1]) add(ribbon(track, ({ w }) => [[side * (w / 2 + 1.52), 0.1], [side * (w / 2 + 1.4), -0.16]], { stride: 2, colors: [accent.toArray(), accent.toArray()] }), line, 3);

  // Zaun aus Glas
  const fence = glow(`
    float rib = smoothstep(0.94, 0.98, abs(fract(vUv.y / 6.0) * 2.0 - 1.0));
    float top = smoothstep(0.93, 1.0, vUv.x);
    a = (0.07 * (1.0 - vUv.x) + 0.10 * rib + 0.42 * top) ;`);
  for (const side of [-1, 1]) add(ribbon(track, ({ w }) => [[side * (w / 2 + 0.5), 1.25], [side * (w / 2 + 1.5), 3.6]], { stride: 2, colors: [second.toArray(), second.toArray()] }), fence, 2);

  // Boost-Pads: folgen der Wölbung der Bahn
  const pads = new Builder().tint(course.second);
  for (const pad of track.pads) {
    const rows = 6;
    for (let i = 0; i < rows; i++) {
      const [a, b] = [i / rows, (i + 1) / rows];
      const fa = track.sample(pad.s + (a * 2 - 1) * pad.halfLength, newFrame()), fb = track.sample(pad.s + (b * 2 - 1) * pad.halfLength, newFrame());
      const l = pad.x - pad.halfWidth, r = pad.x + pad.halfWidth;
      pads.quad(at(fa, l, 0.07), at(fa, r, 0.07), at(fb, r, 0.07), at(fb, l, 0.07), [[0, a], [1, a], [1, b], [0, b]]);
    }
  }
  add(pads.geometry(), glow(`
    float x = abs(vUv.x * 2.0 - 1.0);
    float arrow = fract(vUv.y * 4.0 + x * 0.9 - uTime * 2.6);
    float bar = smoothstep(0.42, 0.5, arrow) * (1.0 - smoothstep(0.86, 0.94, arrow));
    float edge = smoothstep(0.93, 0.97, x) ;
    float ends = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.95, vUv.y);
    a = (0.16 + bar * (1.0 - step(0.9, x)) * 1.0 + edge) * ends;
    c = mix(c, vec3(1.0), bar * 0.2) * 1.05;`), 2);

  // Stützen und Lichtrahmen
  const frames = new Builder(), lights = new Builder();
  const base = Math.min(...track.p.map((p) => p.y)) - 90;
  for (let s = 20; s < track.length; s += 64) {
    track.sample(s, f);
    const w = 1.7, top = f.p.y - 2.2;
    if (track.p.some((p, i) => Math.abs(p.x - f.p.x) + Math.abs(p.z - f.p.z) < 34 && p.y < top - 8 && i % 2 === 0)) continue;
    const corner = (x, z, y, k) => v3(f.p.x + x * k, y, f.p.z + z * k);
    frames.loft([base, top - 9, top].map((y, i) => [[-w, -w], [-w, w], [w, w], [w, -w]].map(([x, z]) => corner(x, z, y, i === 2 ? 3.4 : 1))));
  }
  for (const [from, to] of course.rings) {
    const n = Math.round(((to - from) * track.length) / 24);
    for (let i = 0; i <= n; i++) {
      track.sample((from + ((to - from) * i) / n) * track.length, f);
      hoop(frames, f, ringShape(f.w), 0.7, 1.2);
      hoop(lights.tint(i % 2 ? course.accent : course.second, 1.7), f, ringShape(f.w - 1.4), 0.16, 0.2, -0.7);
    }
  }

  // Tore: dunkler Bogen, helle Innenkante, dünne Energiewand. Tor 0 ist die Ziellinie.
  const gates = track.gates.map((s, i) => {
    track.sample(s, f);
    hoop(frames, f, gateShape(f.w), 1.5, 2.4);
    const color = i === 0 ? '#ffffff' : course.second, b = new Builder().tint(color, 1.6);
    hoop(b, f, gateShape(f.w - 3), 0.22, 0.3, -1.3);
    hoop(b, f, gateShape(f.w - 3), 0.22, 0.3, 1.3);
    b.tint(color);
    const shape = gateShape(f.w - 3.4);
    const uvOf = ([x, h]) => [2 + x / f.w, h / 16];
    for (let j = 0; j < shape.length / 2 - 1; j++) {
      const q = [shape[j], shape.at(-1 - j), shape.at(-2 - j), shape[j + 1]];
      b.quad(...q.map(([x, h]) => at(f, x, Math.max(0, h))), q.map(uvOf));
    }
    const material = glow(`
      if (vUv.x > 1.2) {
        float scan = smoothstep(0.86, 1.0, fract(vUv.y * 9.0 - uTime * 0.5));
        float grid = smoothstep(0.95, 1.0, fract(vUv.x * 26.0));
        a = (0.022 + 0.075 * scan + 0.05 * grid) * (0.35 + uNext) + uFlash * 0.1;
      } else { a = 0.3 + 0.35 * uNext + uFlash; }`, { head: 'uniform float uNext, uFlash;', uniforms: { uNext: { value: 0.3 }, uFlash: { value: 0 } } });
    add(b.geometry(), material, 4);
    return material.uniforms;
  });
  add(frames.geometry(), dark);
  if (lights.pos.length) add(lights.geometry(), glow(''), 3);

  // Leuchtspur für den Überblick im Startbildschirm, scheint durch die Türme hindurch
  const trace = add(ribbon(track, ({ w }) => [[-w / 2, 2], [w / 2, 2]], { stride: 2, colors: [accent.toArray(), accent.toArray()] }), glow(`
    float run = fract(vUv.y / 420.0 - uTime * 0.22);
    a = 0.3 + 1.1 * smoothstep(0.7, 1.0, run); c = mix(c, vec3(1.0), 0.45 * smoothstep(0.9, 1.0, run));`), 8);
  trace.material.depthTest = false;

  // Zielflagge auf der Bahn
  const flag = new Builder().tint('#e9edf8');
  track.sample(0, f);
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
    if ((x + y) % 2) continue;
    const c = (f.w - 5) / 16, l = -f.w / 2 + 2.5 + x * c;
    flag.quad(at(f, l, 0.06, y * 1.6), at(f, l + c, 0.06, y * 1.6), at(f, l + c, 0.06, y * 1.6 + 1.6), at(f, l, 0.06, y * 1.6 + 1.6));
  }
  add(flag.geometry(), glow('a = 0.65;', { additive: false }), 1);

  return {
    group,
    trace,
    /** Das nächste Tor leuchtet hell, ein durchfahrenes blitzt auf. */
    update(dt, next) {
      gates.forEach((u, i) => {
        u.uNext.value += ((i === next ? 1 : 0.12) - u.uNext.value) * Math.min(1, dt * 6);
        u.uFlash.value = Math.max(0, u.uFlash.value - dt * 2.4);
      });
    },
    flash(gate) { gates[gate].uFlash.value = 1; },
  };
}
