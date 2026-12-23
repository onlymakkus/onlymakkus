// Alle Töne werden erzeugt, es gibt keine Audiodateien.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }

// Erst nach einer Eingabe aufrufen, sonst blockiert der Browser den Ton
function context() {
  if (muted) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  ctx ??= new Ctx();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}

function tone({ freq, to = freq, at = 0, length = 0.2, gain = 0.1, type = 'sine' }) {
  const ac = context();
  if (!ac) return;
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const vol = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(vol).connect(ac.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

export const tick = () => tone({ freq: 1900, length: 0.035, gain: 0.025, type: 'square' });
export function ping() {
  tone({ freq: 1180, to: 990, length: 0.5, gain: 0.11 });
  tone({ freq: 1180, to: 990, at: 0.17, length: 0.4, gain: 0.035 }); // Echo
}
export function success() {
  [784, 1047, 1319, 1568].forEach((freq, i) => tone({ freq, at: 0.12 + i * 0.085, length: 0.45, gain: 0.09, type: 'triangle' }));
}
export function fail() {
  tone({ freq: 330, to: 165, at: 0.15, length: 0.55, gain: 0.09, type: 'triangle' });
}
