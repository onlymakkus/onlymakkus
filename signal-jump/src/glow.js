// Gemeinsame Bausteine für die selbst geschriebenen Materialien.
import * as THREE from 'three';

/** Ein Wert für alle Materialien, einmal je Bild gesetzt */
export const shared = {
  uTime: { value: 0 }, uFog: { value: 0.009 },
  uGlow: { value: new THREE.Color('#1f6f7d') }, uHigh: { value: new THREE.Color('#0c1a22') }, uWave: { value: new THREE.Color('#4fe3ff') },
};

/** Himmel als Funktion der Blickrichtung. Kuppel, Spiegelung und Nebel benutzen dieselbe, darum passt alles zusammen. */
export const SKY = `
  uniform vec3 uGlow, uHigh;
  vec3 skyColor(vec3 d) {
    float up = max(d.y, 0.0), down = max(-d.y, 0.0);
    vec3 c = mix(uHigh, vec3(0.008, 0.009, 0.014), smoothstep(0.0, 0.75, up));
    c += uGlow * (exp(-up * 9.0) * 0.2 + exp(-up * 34.0) * 0.26);
    vec3 deep = mix(uHigh * 0.8 + uGlow * 0.12, vec3(0.006, 0.007, 0.011), smoothstep(0.0, 0.5, down));
    return mix(c, deep, step(d.y, 0.0) * smoothstep(0.0, 0.05, down));
  }`;

/**
 * Leuchtendes Material, auch für Instanzen. `body` rechnet auf `vec3 c` und `float a` und kennt
 * vUv, vLocal, vN, vView, vColor und vState (die beiden letzten kommen je Instanz aus iColor und iState).
 */
export function glow(body, { uniforms = {}, side = THREE.DoubleSide, head = '', depthTest = true } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uTime: shared.uTime, uFog: shared.uFog },
    transparent: true, depthWrite: false, depthTest, side, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 iColor; attribute float iState;
      varying vec2 vUv; varying vec3 vLocal, vN, vView, vColor; varying float vDist, vState;
      void main() {
        vUv = uv; vLocal = position; vColor = iColor; vState = iState;
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        vec4 w = m * vec4(position, 1.0);
        vN = normalize(mat3(m) * normal); vView = normalize(cameraPosition - w.xyz);
        vDist = distance(cameraPosition, w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uTime, uFog; ${head}
      varying vec2 vUv; varying vec3 vLocal, vN, vView, vColor; varying float vDist, vState;
      void main() {
        vec3 c = vColor; float a = 1.0;
        ${body}
        a = clamp(a, 0.0, 4.0);
        gl_FragColor = vec4(c, a * exp(-uFog * uFog * vDist * vDist));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Viele gleiche Leuchtkörper in einem Zeichenaufruf */
export function swarm(geometry, material, count, color = '#ffffff', state = 0) {
  const c = new THREE.Color(color), n = Math.max(1, count);
  const colors = new Float32Array(n * 3), states = new Float32Array(n).fill(state);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  const g = geometry.clone();
  g.setAttribute('iColor', new THREE.InstancedBufferAttribute(colors, 3));
  g.setAttribute('iState', new THREE.InstancedBufferAttribute(states, 1).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.InstancedMesh(g, material, n);
  mesh.count = count; mesh.visible = count > 0; mesh.frustumCulled = false;
  mesh.setState = (i, v) => { if (states[i] !== v) { states[i] = v; g.attributes.iState.needsUpdate = true; } };
  return mesh;
}

/** Einzelnes Mesh mit denselben Attributen */
export function single(geometry, material, color = '#ffffff') { return swarm(geometry, material, 1, color); }

/** Zufall mit festem Startwert: jeder Kurs sieht bei jedem Besuch gleich aus */
export function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 1 | h); h ^= h + Math.imul(h ^ (h >>> 7), 61 | h);
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
}
