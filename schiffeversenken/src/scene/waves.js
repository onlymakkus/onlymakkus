// Eine Wellenformel für Shader (Wasser) und JavaScript (schaukelnde Schiffe).
//            Richtung x, z   Wellenzahl  Höhe   Tempo
const WAVES = [
  [0.92, 0.39, 0.42, 0.085, 0.75],
  [-0.45, 0.89, 0.63, 0.06, 0.95],
  [0.31, -0.95, 0.98, 0.036, 1.25],
  [-0.85, -0.53, 1.55, 0.02, 1.7],
  [0.71, 0.7, 2.3, 0.011, 2.2],
];

export function waveHeight(x, z, t) {
  let h = 0;
  for (const [dx, dz, k, a, w] of WAVES) h += a * Math.sin((dx * x + dz * z) * k + t * w);
  return h;
}

const f = (n) => n.toFixed(4);
export const WAVES_GLSL = `
// xy = Ableitung, z = Höhe
vec3 waves(vec2 p, float t){
  vec3 r = vec3(0.);
  float ph;
  ${WAVES.map(([dx, dz, k, a, w]) => `
  ph = dot(p, vec2(${f(dx)},${f(dz)}))*${f(k)} + t*${f(w)};
  r += vec3(vec2(${f(dx)},${f(dz)})*${f(k * a)}*cos(ph), ${f(a)}*sin(ph));`).join('')}
  return r;
}`;
