import * as THREE from 'three';
import { FOG_DENSITY, SKY_GLSL } from './sky.js';
import { WAVES_GLSL } from './waves.js';

const MAX_SHIPS = 10;
const MAX_RIPPLES = 6;

/**
 * Das Meer. Raster, Treffer, Fehlschüsse und Radar-Schwenk werden direkt auf die
 * Wasseroberfläche gezeichnet und liegen dadurch immer sauber auf den Wellen.
 */
export function createOcean({ centers, detail }) {
  const geo = new THREE.PlaneGeometry(2, 2, detail, detail);
  geo.rotateX(-Math.PI / 2);
  // Viele Eckpunkte rund um die Spielfelder, wenige am Horizont.
  const p = geo.attributes.position;
  const warp = (v) => Math.sign(v) * (Math.abs(v) * 26 + Math.abs(v) ** 6 * 474);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, warp(p.getX(i)), 0, warp(p.getZ(i)));

  const cells = centers.map(() => {
    const t = new THREE.DataTexture(new Uint8Array(400), 10, 10, THREE.RGBAFormat);
    t.needsUpdate = true;
    return t;
  });
  const uniforms = {
    uTime: { value: 0 },
    uFog: { value: FOG_DENSITY },
    uCenters: { value: centers },
    uGrid: { value: [0, 0] },
    uCells0: { value: cells[0] },
    uCells1: { value: cells[1] },
    uShips: { value: Array.from({ length: MAX_SHIPS }, () => new THREE.Vector4()) },
    uShipFoam: { value: new Float32Array(MAX_SHIPS) },
    uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) },
    uFlashPos: { value: new THREE.Vector3() },
    uFlash: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vPos;
      ${WAVES_GLSL}
      void main(){
        vec3 q = position;
        float fade = exp(-dot(q.xz, q.xz)*.0009);
        q.y += waves(q.xz, uTime).z * fade;
        vPos = q;
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
      }`,
    fragmentShader: `
      uniform float uTime, uFog, uFlash;
      uniform vec2 uCenters[2];
      uniform float uGrid[2];
      uniform sampler2D uCells0, uCells1;
      uniform vec4 uShips[${MAX_SHIPS}];
      uniform float uShipFoam[${MAX_SHIPS}];
      uniform vec4 uRipples[${MAX_RIPPLES}];
      uniform vec3 uFlashPos;
      varying vec3 vPos;
      ${SKY_GLSL}
      ${WAVES_GLSL}

      float detail(vec2 p){
        return noise(p*1.7 + uTime*vec2(.35,.22)) * .6
             + noise(p*3.9 - uTime*vec2(.28,.5)) * .3
             + noise(p*8.3 + uTime*vec2(.6,-.45)) * .12;
      }

      // Raster und Feldzustände eines Boards über die Wasserfarbe legen
      vec3 board(vec3 col, vec2 l, vec2 fw, float on, sampler2D tex, vec3 tint, float radar){
        if (on < .004) return col;
        vec2 edge = max(-l, l-10.);
        float out_ = max(edge.x, edge.y);
        float border = smoothstep(.03 + fw.x, .015, abs(out_ - .04));
        float glow = exp(-max(out_, 0.)*3.) * step(0., out_);
        col += tint * (border*.75 + glow*.07) * on;
        if (out_ > 0.) return col;

        col = mix(col, col*.62 + tint*.012, on*.85);
        vec2 g = abs(fract(l - .5) - .5)/fw;
        float line = 1. - min(min(g.x, g.y), 1.);
        col += tint * line * .2 * on;

        vec2 c = floor(l), f = fract(l) - .5;
        vec4 s = texelFetch(tex, ivec2(clamp(c, 0., 9.)), 0);
        float r = length(f), box = max(abs(f.x), abs(f.y));

        if (radar > .5) {
          // Radar-Schwenk
          vec2 d = l - 5.;
          float ang = atan(d.y, d.x), sw = mod(ang - uTime*.9, 6.28318)/6.28318;
          float beam = pow(sw, 9.);
          col += tint * beam * .13 * on;
          float rings = smoothstep(fw.x*1.6, 0., abs(fract(length(d)/2.5 + .5) - .5)*2.5);
          col += tint * rings * .045 * on;
        }
        // Daneben: ruhiger, heller Ring
        float ring = smoothstep(.035+fw.x, .0, abs(r - .27)) + .4*smoothstep(.02+fw.x, 0., abs(r - .13 - .02*sin(uTime*1.5 + c.x)));
        col += vec3(.62,.82,1.) * ring * s.g * .62 * on;
        // Treffer: glühendes Feld
        float pulse = .8 + .2*sin(uTime*3. + c.x*2. + c.y);
        float heat = exp(-r*r*13.)*1.1 + smoothstep(.5, .44, box)*.12 + smoothstep(.03+fw.x, 0., abs(box-.43))*.55;
        col += vec3(1.5,.32,.07) * heat * s.r * pulse * on;
        // Versenkt: abgedunkelte, schraffierte Wrackstelle
        float hatch = smoothstep(.5-fw.x*2., .5+fw.x*2., abs(fract((l.x+l.y)*2.5) - .5)*2.);
        col = mix(col, vec3(.014,.01,.014) + vec3(.55,.075,.045)*hatch*.42, s.b * smoothstep(.5, .47, box) * .85 * on);
        // Platzieren: frei / belegt
        if (s.a > .1) {
          vec3 hc = s.a > .5 ? vec3(1.,.12,.08) : vec3(.25,1.,.85);
          col += hc * (smoothstep(.5,.47,box)*.13 + smoothstep(.03+fw.x, 0., abs(box-.44))*.5) * on;
        }
        return col;
      }

      void main(){
        vec2 p = vPos.xz;
        float dist = length(cameraPosition - vPos);
        vec3 V = (cameraPosition - vPos)/dist;
        float near = exp(-dist*.028);

        vec3 w = waves(p, uTime);
        vec2 slope = w.xy;
        float e = .06, n0 = detail(p);
        slope += vec2(detail(p+vec2(e,0.)) - n0, detail(p+vec2(0.,e)) - n0)/e * (.03 + .1*near);

        // Kreiswellen nach Einschlägen
        float ringFoam = 0.;
        for (int i=0; i<${MAX_RIPPLES}; i++){
          vec4 rp = uRipples[i];
          float age = uTime - rp.z;
          if (age < 0. || age > 3.2) continue;
          vec2 d = p - rp.xy;
          float r = length(d) + 1e-4, front = age*1.25, k = r - front;
          float env = exp(-k*k*5.) * exp(-age*1.3) * rp.w;
          slope += d/r * cos(k*11.) * env * .6;
          ringFoam += smoothstep(.12, 0., abs(k)) * exp(-age*1.7) * rp.w;
        }

        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        float nv = max(dot(N, V), 0.);
        float fres = .025 + .975*pow(1.-nv, 5.);
        vec3 R = reflect(-V, N); R.y = abs(R.y);

        vec3 deep = mix(vec3(.004,.016,.03), vec3(.012,.06,.078), smoothstep(-.18, .2, w.z));
        vec3 col = mix(deep, skyColor(R)*1.1, fres);
        // Mondstraße
        float md = max(dot(R, MOON), 0.);
        col += vec3(.75,.88,1.05) * (pow(md, 700.)*4. + pow(md, 90.)*.16);
        // Abendrot streicht über die Wellenflanken
        col += vec3(1.,.3,.1) * pow(max(dot(normalize(R.xz+1e-5), EMBER), 0.), 8.) * pow(1.-R.y, 5.) * .16;

        // Schaum und Schatten an den Bordwänden
        float foam = 0., shade = 0.;
        for (int i=0; i<${MAX_SHIPS}; i++){
          if (uShipFoam[i] < .01) continue;
          vec4 s = uShips[i];
          vec2 q = abs(p - s.xy)/s.zw;
          float k0 = length(q), d = k0*(k0 - 1.)/max(length(q/s.zw), 1e-3);
          foam += smoothstep(.13, .0, abs(d - .03 - .05*n0)) * uShipFoam[i];
          shade += smoothstep(.55, .0, d) * min(uShipFoam[i], 1.);
        }
        col *= 1. - min(shade, 1.)*.45;
        float fn = noise(p*9. + uTime*.4);
        col += vec3(.5,.64,.74) * clamp(foam*(.18 + .55*fn) + ringFoam*(.3+.5*fn), 0., 1.) * .5;
        col += vec3(.4,.55,.65) * smoothstep(.135, .2, w.z + n0*.06) * fn * .07 * near;

        // Widerschein von Explosionen
        vec3 L = uFlashPos - vPos; float ld = length(L);
        col += vec3(1.,.42,.13) * uFlash * (max(dot(N, L/ld), 0.)*.35 + pow(max(dot(R, L/ld), 0.), 24.)*1.4) / (1. + ld*ld*.35);

        vec2 fw = max(fwidth(p), vec2(1e-4));
        col = board(col, p - uCenters[0] + 5., fw, uGrid[0], uCells0, vec3(.5,.68,.9), 0.);
        col = board(col, p - uCenters[1] + 5., fw, uGrid[1], uCells1, vec3(.16,.85,.72), 1.);

        float fog = 1. - exp(-pow(max(dist - 18., 0.)*uFog*1.15, 2.));
        col = mix(col, skyColor(normalize(vec3(-V.x, .012, -V.z))), fog);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  let ripple = 0;
  return {
    mesh,
    uniforms,
    update(t) { uniforms.uTime.value = t; },
    /** channel: 0 Treffer, 1 daneben, 2 versenkt, 3 Platzierungs-Markierung */
    mark(board, i, channel, value = 255) {
      cells[board].image.data[i * 4 + channel] = value;
      cells[board].needsUpdate = true;
    },
    clear(board, channel) {
      const d = cells[board].image.data;
      for (let i = 0; i < 400; i++) if (channel === undefined || i % 4 === channel) d[i] = 0;
      cells[board].needsUpdate = true;
    },
    ripple(x, z, power = 1) {
      uniforms.uRipples.value[ripple++ % MAX_RIPPLES].set(x, z, uniforms.uTime.value, power);
    },
    /** Rumpfumrisse für Schaum: [{x, z, hx, hz, foam}] */
    hulls(list) {
      for (let i = 0; i < MAX_SHIPS; i++) {
        const s = list[i];
        uniforms.uShipFoam.value[i] = s ? s.foam : 0;
        if (s) uniforms.uShips.value[i].set(s.x, s.z, s.hx, s.hz);
      }
    },
  };
}
