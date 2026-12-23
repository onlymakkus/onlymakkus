// Ablauf der Wellen: Jede kommt in Schüben mit Atempausen dazwischen. Alle fünf
// Wellen kommt ein Boss. Vor jeder Welle kann der Spieler die Überladung scharf stellen.
import { WAVES, HORDE, TYPES, ELITE, OVERLOAD, isBossWave, isQueenWave, wavePay } from './balance.js';

const TAU = Math.PI * 2;

export const newFlow = () => ({ phase: 'rest', t: 0, peak: 0, left: 0, size: 1, owed: 0, elites: 0, from: 0, done: 0, armed: false, overload: false });
/** Stärke und Splitter-Ausbeute der laufenden Welle */
export const strength = (w) => (w.flow.overload ? OVERLOAD.strength : 1);
export const bounty = (w) => (w.flow.overload ? OVERLOAD.splinters : 1);
/** Zeigt das HUD den Knopf für die Überladung? */
export const canArm = (w) => { const f = w.flow; return !w.over && (f.phase === 'rest' || (f.phase !== 'boss' && f.peak >= WAVES.peaks(w.wave) - 1)); };
export function arm(w) {
  if (!canArm(w)) return false;
  w.flow.armed = !w.flow.armed;
  w.fx.arm(w.flow.armed);
  return true;
}

export function startWave(w, n) {
  const f = w.flow;
  if (f.overload && n > 1) w.tally.overloads++;
  w.wave = n;
  f.overload = f.armed; f.armed = false;
  f.peak = 0; f.done = 0; f.owed = 0;
  f.elites = ELITE.count(n);
  w.p.shield.hp = w.p.shield.max;
  w.tally.wave = n;
  const pay = wavePay(n);
  if (pay) { w.splinters += pay; w.fx.pay(pay); }
  w.fx.wave(n, f.overload);
  if (isBossWave(n)) { f.phase = 'boss'; f.t = 2.4; f.peak = WAVES.peaks(n); w.fx.alarm(isQueenWave(n)); } else startPeak(w);
}
function startPeak(w) {
  const f = w.flow;
  f.phase = 'rush'; f.t = 0; f.owed = 0;
  f.left = f.size = WAVES.size(w.wave);
  f.from = w.rnd() * TAU;
  const n = Math.ceil(f.elites / (WAVES.peaks(w.wave) - f.peak));
  for (let i = 0; i < n; i++) if (spawnElite(w)) f.elites--;
}
function spawnElite(w) {
  let type = 'crawler';
  while (type === 'crawler' || type === 'sprinter') type = pick(w);
  w.edge(90);
  return w.add(type, w.ex, w.ey, true);
}

export function pick(w) {
  let sum = 0;
  const share = (k) => { const t = TYPES[k]; return w.wave < t.from ? 0 : t.share + t.grow * (w.wave - t.from); };
  for (const k of HORDE) sum += share(k);
  let roll = w.rnd() * sum;
  for (const k of HORDE) if ((roll -= share(k)) <= 0) return k;
  return 'crawler';
}
/** Setzt einen Gegner oder ein dichtes Rudel Crawler ab. Liefert, wie viele es waren. */
function send(w, max) {
  const f = w.flow, type = pick(w);
  // Sechs von zehn kommen aus der Hauptrichtung, der Rest hält den Spieler in Bewegung.
  w.edge(60, w.rnd() < 0.6 ? f.from + (w.rnd() - 0.5) * 1.1 : undefined);
  if (type !== 'crawler') { w.add(type, w.ex, w.ey); return 1; }
  const n = Math.min(max, 4 + Math.floor(w.rnd() * 5));
  w.pack(w.ex, w.ey, n, 14 + n * 4);
  return n;
}

export function updateWaves(w, dt) {
  const f = w.flow;
  f.t += f.phase === 'boss' ? -dt : dt;
  if (f.phase === 'rush') {
    f.owed += (f.size / WAVES.arrive) * dt;
    while (f.owed >= 1 && f.left > 0) { const n = send(w, f.left); f.left -= n; f.owed -= n; }
    const last = f.peak + 1 >= WAVES.peaks(w.wave), alive = w.enemies.n;
    f.done = Math.max(f.done, (f.peak + 1 - Math.min(1, (f.left + alive) / f.size)) / WAVES.peaks(w.wave));
    if (f.left > 0 || (alive > f.size * WAVES.enough && f.t < WAVES.arrive + WAVES.patience + (last ? 5 : 0))) return;
    f.phase = last ? 'rest' : 'calm';
    f.t = 0;
    if (last) { f.done = 1; w.fx.cleared(w.wave); }
  } else if (f.phase === 'calm') {
    if (f.t >= WAVES.calm) { f.peak++; startPeak(w); }
  } else if (f.phase === 'rest') {
    if (f.t >= (w.wave ? WAVES.rest : 1)) startWave(w, w.wave + 1);
  } else if (w.boss) {
    f.owed += WAVES.escort(w.wave) * dt;
    if (w.enemies.n > WAVES.escortMax(w.wave)) f.owed = Math.min(1, f.owed);
    else while (f.owed >= 1) { if (w.rnd() < 0.2) f.from = w.rnd() * TAU; f.owed -= send(w, 6); }
  } else if (f.t <= 0) {
    if (f.peak >= 0) { f.peak = -1; w.spawnBoss(); } else { f.phase = 'rest'; f.t = 0; f.done = 1; w.fx.cleared(w.wave); }
  }
}
