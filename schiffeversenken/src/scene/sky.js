import * as THREE from 'three';

export const MOON = new THREE.Vector3(-0.42, 0.34, -1).normalize();
export const EMBER = new THREE.Vector2(0.5, -1).normalize();
export const FOG_DENSITY = 0.0115;
export const FOG_COLOR = 0x1b2436;

const v = (o) => o.toArray().map((n) => n.toFixed(4)).join(',');

// Gemeinsame Himmelsfarbe für Kuppel, Spiegelung im Wasser und Dunst am Horizont.
export const SKY_GLSL = `
const vec3 MOON = vec3(${v(MOON)});
const vec2 EMBER = vec2(${v(EMBER)});
vec3 skyColor(vec3 d){
  float y = max(d.y, 0.);
  vec3 c = mix(vec3(.04,.062,.11), vec3(.018,.037,.082), smoothstep(0., .2, y));
  c = mix(c, vec3(.005,.01,.028), smoothstep(.12, .75, y));
  float a = max(dot(normalize(d.xz + 1e-5), EMBER), 0.);
  c += vec3(1., .3, .09) * pow(a, 7.) * exp(-y*15.) * .75;
  c += vec3(.42, .12, .2) * pow(a, 3.) * exp(-y*6.) * .26;
  float m = max(dot(d, MOON), 0.);
  c += vec3(.5,.64,.86) * (pow(m, 30.)*.045 + pow(m, 300.)*.16);
  return c;
}
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y);
}`;

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      uniform float uTime; varying vec3 vDir;
      ${SKY_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = skyColor(d);
        float y = max(d.y, 0.);

        // Schleierwolken, vom Restlicht und Mond angestrahlt
        vec2 q = d.xz/(y+.16)*vec2(.9, 2.2) + uTime*.006;
        float n = noise(q)*.5 + noise(q*2.1+7.)*.3 + noise(q*4.3+3.)*.2;
        float cloud = smoothstep(.5, .86, n) * smoothstep(.015, .12, y) * (1.-smoothstep(.35, .8, y));
        float a = max(dot(normalize(d.xz+1e-5), EMBER), 0.);
        float m = max(dot(d, MOON), 0.);
        c = mix(c, vec3(.045,.06,.1) + vec3(.62,.2,.13)*pow(a,3.)*exp(-y*6.) + vec3(.3,.36,.46)*pow(m,18.)*.5, cloud*.75);

        // Sterne
        vec2 sp = vec2(atan(d.z, d.x)*90., d.y*110.);
        vec2 cell = floor(sp);
        float r = hash21(cell);
        float tw = .65 + .35*sin(uTime*(1.+r*3.) + r*40.);
        float star = step(.975, r) * smoothstep(.32, .0, length(fract(sp)-.5)) * tw;
        c += star * vec3(.75,.85,1.) * smoothstep(.12, .45, y) * (1.-cloud) * .9;

        // Mond mit angedeuteten Meeren
        float ang = acos(clamp(dot(d, MOON), -1., 1.));
        float disc = smoothstep(.031, .0295, ang);
        vec3 side = normalize(cross(MOON, vec3(0,1,0)));
        vec2 mp = vec2(dot(d, side), dot(d, cross(side, MOON)))*70.;
        c = mix(c, vec3(1.5,1.55,1.6)*(.72 + .38*noise(mp*1.3+2.)), disc);

        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { mesh, update: (t) => { mat.uniforms.uTime.value = t; } };
}
