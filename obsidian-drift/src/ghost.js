// Ghost und Rekorde. Gespeichert wird je Strecke nur die beste Fahrt.
const HZ = 15;
const VERSION = 1; // erhöhen, wenn sich Strecken oder Fahrphysik ändern
const key = (id) => `om_drift_${id}`;

/** Nimmt die Fahrt in festen Abständen auf: Weg, seitliche Lage, Höhe, Gier- und Rollwinkel. */
export class Recorder {
  constructor() { this.reset(); }
  reset() { this.data = [[], [], [], [], []]; this.last = null; }
  add(racer, roll) {
    const now = [racer.time, racer.dist, racer.x, racer.height, racer.nose, roll];
    const prev = this.last ?? now;
    // Auf den exakten Zeitpunkt zwischen zwei Schritten zurückrechnen
    while (this.data[0].length / HZ <= now[0]) {
      const t = this.data[0].length / HZ;
      const a = now[0] > prev[0] ? Math.max(0, (t - prev[0]) / (now[0] - prev[0])) : 0;
      this.data.forEach((list, i) => list.push(prev[i + 1] + (now[i + 1] - prev[i + 1]) * a));
    }
    this.last = now;
  }
  /** Letzter Punkt genau auf der Ziellinie, damit der Ghost nicht davor stehen bleibt. */
  finish() { this.last?.slice(1).forEach((v, i) => this.data[i].push(v)); }
}

const SCALE = [100, 100, 100, 1000, 1000];

// Ganze Zahlen und nur die Differenzen: rund 20 KB statt 150 KB je Strecke
export function encodeGhost(rec) {
  return rec.data.map((list, i) => {
    let last = 0;
    return list.map((v) => { const n = Math.round(v * SCALE[i]), d = n - last; last = n; return d; });
  });
}
export function decodeGhost(raw) {
  return raw.map((list, i) => { let sum = 0; return Float32Array.from(list, (d) => (sum += d) / SCALE[i]); });
}

const pose = { dist: 0, x: 0, height: 0, nose: 0, roll: 0, over: false };
export function ghostAt(data, time) {
  const n = data[0].length, f = Math.min(Math.max(0, time * HZ), n - 1);
  const i = Math.floor(f), j = Math.min(n - 1, i + 1), a = f - i;
  const mix = (list) => list[i] + (list[j] - list[i]) * a;
  pose.dist = mix(data[0]); pose.x = mix(data[1]); pose.height = mix(data[2]);
  pose.nose = mix(data[3]); pose.roll = mix(data[4]);
  pose.over = f >= n - 1;
  return pose;
}

/** Wann war der Ghost an dieser Stelle? Daraus wird die laufende Delta-Zeit. */
export function ghostTimeAt(data, dist) {
  const d = data[0];
  let lo = 0, hi = d.length - 1;
  if (dist >= d[hi]) return hi / HZ;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (d[mid] <= dist) lo = mid; else hi = mid; }
  return (lo + (dist - d[lo]) / Math.max(0.001, d[hi] - d[lo])) / HZ;
}

export function loadBest(id) {
  try {
    const best = JSON.parse(localStorage.getItem(key(id)));
    if (best?.v !== VERSION) return null;
    return { ...best, ghost: decodeGhost(best.ghost) };
  } catch { return null; }
}

/** Speichert die Fahrt, wenn sie schneller war. Gibt zurück, ob es ein Rekord ist. */
export function saveBest(id, racer, rec, best) {
  if (best && racer.time >= best.time) return false;
  const run = { v: VERSION, time: racer.time, laps: racer.laps, splits: racer.splits, ghost: encodeGhost(rec) };
  try { localStorage.setItem(key(id), JSON.stringify(run)); } catch { /* Speicher voll oder gesperrt */ }
  return true;
}
