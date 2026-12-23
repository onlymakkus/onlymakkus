// Kleine Werkzeuge für alles Leuchtende und für Meshes aus vielen Einzelteilen.
import * as THREE from 'three';

/** Für alle Leucht-Materialien gemeinsam: ein Wert, einmal je Bild gesetzt. */
export const shared = { time: { value: 0 }, fog: { value: 0.0016 } };

/**
 * Leuchtendes Material mit eigenem Muster. `body` rechnet auf `vec3 c` (Farbe) und `float a`
 * (Deckkraft) und kennt vUv, vColor, vWorld, vNormalW und vView.
 */
export function glow(body, { uniforms = {}, additive = true, side = THREE.DoubleSide, vertex = '', head = '' } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uTime: shared.time, uFog: shared.fog },
    transparent: true,
    depthWrite: false,
    side,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexColors: true,
    vertexShader: `
      varying vec2 vUv; varying vec3 vColor, vWorld, vNormalW, vView; varying float vDist;
      uniform float uTime; ${head}
      void main() {
        vUv = uv; vColor = color;
        vec3 pos = position; ${vertex}
        vec4 w = modelMatrix * vec4(pos, 1.0);
        vec4 mv = viewMatrix * w;
        vWorld = w.xyz; vNormalW = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - w.xyz); vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vColor, vWorld, vNormalW, vView; varying float vDist;
      uniform float uTime, uFog; ${head}
      void main() {
        vec3 c = vColor; float a = 1.0;
        ${body}
        float fade = exp(-uFog * uFog * vDist * vDist * 0.55);
        gl_FragColor = vec4(c, a * fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();

/** Sammelt Flächen und macht daraus ein einziges Mesh. Spart Zeichenaufrufe. */
export class Builder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.color = new THREE.Color(1, 1, 1); }
  tint(color, strength = 1) { this.color.set(color).multiplyScalar(strength); return this; }
  tri(a, b, c, ua = [0, 0], ub = [0, 0], uc = [0, 0]) {
    N.crossVectors(A.subVectors(b, a), B.subVectors(c, a)).normalize();
    for (const [p, u] of [[a, ua], [b, ub], [c, uc]]) {
      this.pos.push(p.x, p.y, p.z); this.nor.push(N.x, N.y, N.z); this.uv.push(u[0], u[1]);
      this.col.push(this.color.r, this.color.g, this.color.b);
    }
    return this;
  }
  /** a b c d gegen den Uhrzeigersinn */
  quad(a, b, c, d, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    return this.tri(a, b, c, uv[0], uv[1], uv[2]).tri(a, c, d, uv[0], uv[2], uv[3]);
  }
  /** Quader aus acht Ecken: vorn a b c d, hinten e f g h, gleiche Reihenfolge */
  block([a, b, c, d, e, f, g, h]) {
    return this.quad(a, b, c, d).quad(f, e, h, g).quad(e, a, d, h).quad(b, f, g, c).quad(d, c, g, h).quad(e, f, b, a);
  }
  /** Verbindet Ringe aus gleich vielen Punkten zu einer Haut und schließt beide Enden. */
  loft(rings) {
    const n = rings[0].length;
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < n; j++) this.quad(rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j]);
    }
    for (let j = 1; j < n - 1; j++) {
      this.tri(rings[0][0], rings[0][j + 1], rings[0][j]);
      this.tri(rings.at(-1)[0], rings.at(-1)[j], rings.at(-1)[j + 1]);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Zufall mit festem Startwert: die Stadt sieht bei jedem Besuch gleich aus. */
export function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 1 | h); h ^= h + Math.imul(h ^ (h >>> 7), 61 | h);
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(w, h, draw, { srgb = true, repeat = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
