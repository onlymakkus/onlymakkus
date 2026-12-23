import * as THREE from 'three';

const MAX = 3200;
export const KIND = { FIRE: 0, SMOKE: 1, WATER: 2, SPARK: 3 };

/** Ein Partikelpool für alles: Feuer, Rauch, Gischt, Funken in einem Draw Call. */
export function createParticles() {
  const pos = new Float32Array(MAX * 3);
  const vel = new Float32Array(MAX * 3);
  const info = new Float32Array(MAX * 4); // Alter 0..1, Größe, Art, Zufall
  const life = new Float32Array(MAX);
  const age = new Float32Array(MAX).fill(1e9);
  const size = new Float32Array(MAX * 2);
  const phys = new Float32Array(MAX * 2); // Schwerkraft, Luftwiderstand
  let next = 0;

  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const aInfo = new THREE.BufferAttribute(info, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos);
  geo.setAttribute('aInfo', aInfo);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uScale: { value: 800 } },
    vertexShader: `
      attribute vec4 aInfo; uniform float uScale; varying vec4 vInfo;
      void main(){
        vInfo = aInfo;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_Position = aInfo.x >= 1. ? vec4(2.,2.,2.,1.) : projectionMatrix * mv;
        gl_PointSize = aInfo.y * uScale / -mv.z;
      }`,
    fragmentShader: `
      varying vec4 vInfo;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 p = gl_PointCoord*2.-1.;
        float r = length(p), t = vInfo.x, k = vInfo.z, s = vInfo.w;
        if (r > 1.) discard;
        float soft = pow(1.-r, 1.4);
        vec4 c; // vormultipliziert; alpha 0 = additiv
        if (k < .5) {
          float q = n(p*2.4 + s*50. + t*2.);
          float a = clamp(soft*1.7*(.35+q) - t*.55, 0., 1.);
          vec3 f = mix(vec3(2.6,1.5,.55), vec3(1.7,.42,.07), smoothstep(0.,.45,t));
          f = mix(f, vec3(.5,.06,.02), smoothstep(.45,1.,t));
          c = vec4(f*a, a*.25);
        } else if (k < 1.5) {
          float q = n(p*2. + s*90.)*.65 + n(p*4.6 + s*30.)*.35;
          float a = soft * smoothstep(.12,.75,q+.2*(1.-r)) * smoothstep(0.,.1,t) * pow(1.-t, 1.5) * .8;
          vec3 f = mix(vec3(.2,.085,.045), vec3(.05,.058,.074), smoothstep(0.,.35,t)) * (.7+.6*q);
          c = vec4(f*a, a);
        } else if (k < 2.5) {
          float q = n(p*2.6 + s*70.);
          float a = soft*(.4+q)*pow(1.-t, .9);
          c = vec4(vec3(.62,.75,.86)*a*.8, a*.6);
        } else {
          float a = pow(1.-r, 2.)*(1.-t);
          c = vec4(vec3(3.4,1.5,.45)*a, 0.);
        }
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 10;
  for (let i = 0; i < MAX; i++) info[i * 4] = 1;

  return {
    points,
    setScale: (s) => { mat.uniforms.uScale.value = s; },
    spawn(kind, x, y, z, vx, vy, vz, seconds, s0, s1, gravity = 0, drag = 0) {
      const i = next;
      next = (next + 1) % MAX;
      pos.set([x, y, z], i * 3);
      vel.set([vx, vy, vz], i * 3);
      size.set([s0, s1], i * 2);
      phys.set([gravity, drag], i * 2);
      life[i] = seconds;
      age[i] = 0;
      info[i * 4 + 2] = kind;
      info[i * 4 + 3] = Math.random();
    },
    update(dt) {
      for (let i = 0; i < MAX; i++) {
        if (age[i] >= life[i]) { info[i * 4] = 1; continue; }
        age[i] += dt;
        const t = Math.min(1, age[i] / life[i]);
        const damp = Math.exp(-phys[i * 2 + 1] * dt);
        const j = i * 3;
        vel[j] *= damp;
        vel[j + 1] = vel[j + 1] * damp - phys[i * 2] * dt;
        vel[j + 2] *= damp;
        pos[j] += vel[j] * dt;
        pos[j + 1] += vel[j + 1] * dt;
        pos[j + 2] += vel[j + 2] * dt;
        // Wasser und Funken verschwinden an der Oberfläche
        const gone = info[i * 4 + 2] > 1.5 && pos[j + 1] < -0.1 && vel[j + 1] < 0;
        if (gone) age[i] = life[i];
        info[i * 4] = gone ? 1 : t;
        info[i * 4 + 1] = size[i * 2] + (size[i * 2 + 1] - size[i * 2]) * Math.sqrt(t);
      }
      aPos.needsUpdate = aInfo.needsUpdate = true;
    },
  };
}
