// Bestzeiten, Freischaltung und der Ghost der besten Fahrt. Alles liegt in localStorage.
const HZ = 20;
const VERSION = 1; // erhöhen, wenn sich Kurse oder Bewegung ändern: alte Zeiten und Ghosts passen dann nicht mehr
const key = (id) => `om_signal_${id}`, OPEN = 'om_signal_frei';
const MODES = ['ground', 'air', 'dash', 'flip'];
const SCALE = [100, 100, 100, 100, 1];

export const modeOf = (sim) => (sim.dashing > 0 ? 'dash' : sim.spin > 0 ? 'flip' : sim.grounded ? 'ground' : 'air');

/** Nimmt Ort, Blickrichtung und Bewegungsart 20-mal je Sekunde auf */
export class Recorder {
  constructor() { this.reset(); }
  reset() { this.data = [[], [], [], [], []]; this.turn = 0; this.last = null; }
  add(sim) {
    if (sim.t * HZ + 1e-6 < this.data[0].length) return;
    if (this.last !== null) this.turn += Math.atan2(Math.sin(sim.yaw - this.last), Math.cos(sim.yaw - this.last)); else this.turn = sim.yaw;
    this.last = sim.yaw;
    [sim.x, sim.y, sim.z, this.turn, MODES.indexOf(modeOf(sim))].forEach((v, i) => this.data[i].push(v));
  }
}

// Ganze Zahlen und nur die Differenzen: ein Kurs braucht dadurch nur wenige Kilobyte
export const encode = (data) => data.map((list, i) => { let last = 0; return list.map((v) => { const n = Math.round(v * SCALE[i]), d = n - last; last = n; return d; }); });
export const decode = (raw) => raw.map((list, i) => { let sum = 0; return Float32Array.from(list, (d) => (sum += d) / SCALE[i]); });

const pose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vy: 0, mode: 'ground', spin: 0, over: false, jump: false };
export function ghostAt(data, time) {
  const n = data[0].length, f = Math.min(Math.max(0, time * HZ), n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1);
  const dx = data[0][j] - data[0][i], dy = data[1][j] - data[1][i], dz = data[2][j] - data[2][i];
  const far = Math.hypot(dx, dy, dz) > 4, a = far ? 0 : f - i; // zurück ans Tor gesetzt: nicht quer durch die Luft gleiten
  pose.x = data[0][i] + dx * a; pose.y = data[1][i] + dy * a; pose.z = data[2][i] + dz * a;
  pose.yaw = data[3][i] + (data[3][j] - data[3][i]) * a;
  pose.speed = far ? 0 : Math.hypot(dx, dz) * HZ; pose.vy = far ? 0 : dy * HZ;
  pose.mode = MODES[data[4][i]] ?? 'air';
  let k = i; while (k > 0 && data[4][k - 1] === data[4][i] && i - k < 12) k--;
  pose.spin = Math.min(1, (f - k) / HZ / 0.42);
  pose.over = f >= n - 1; pose.jump = far;
  return pose;
}

export function read(name) { try { return localStorage.getItem(name); } catch { return null; } }
export function write(name, value) { try { localStorage.setItem(name, value); return true; } catch { return false; } }

export function loadBest(id) {
  try {
    const best = JSON.parse(localStorage.getItem(key(id)));
    return best?.v === VERSION ? { ...best, ghost: decode(best.ghost) } : null;
  } catch { return null; }
}

/** Speichert die Fahrt, wenn sie schneller war, und gibt dann den neuen Rekord zurück, sonst null */
export function saveBest(id, sim, recorder, best) {
  if (best && sim.time >= best.time) return null;
  const run = { v: VERSION, time: sim.time, splits: [...sim.splits] };
  write(key(id), JSON.stringify({ ...run, ghost: encode(recorder.data) }));
  return { ...run, ghost: recorder.data.map((d) => Float32Array.from(d)) }; // gilt auch, wenn der Speicher gesperrt ist
}

export const loadOpen = () => Math.max(1, +read(OPEN) || 1);
export const saveOpen = (n) => write(OPEN, String(n));
