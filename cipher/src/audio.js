// Alle Töne per Web Audio, keine Dateien.
let ctx;
let muted = false;
try { muted = localStorage.getItem('om_cipher_mute') === '1'; } catch {}

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('om_cipher_mute', muted ? '1' : '0'); } catch {}
  return muted;
}

// Muss aus einem Tipp heraus aufgerufen werden, sonst bleibt iOS stumm.
export function unlock() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  ctx ||= new Ctx();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

function tone(freq, { at = 0, length = 0.08, type = 'sine', gain = 0.12, to } = {}) {
  if (muted || !ctx) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(vol).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

export const place = (color) => tone(330 + color * 55, { length: 0.07, type: 'triangle' });
export const remove = () => tone(220, { length: 0.06, type: 'triangle', to: 150 });
export function led(kind) {
  if (kind === 'exact') tone(1320, { length: 0.09, type: 'square', gain: 0.06 });
  else if (kind === 'near') tone(880, { length: 0.08, type: 'square', gain: 0.05 });
  else tone(160, { length: 0.05, type: 'square', gain: 0.04 });
}
export function win() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    tone(f, { at: i * 0.07, length: 1.1, type: 'triangle', gain: 0.11 });
  });
}
export function lose() {
  tone(311, { length: 0.4, type: 'sawtooth', gain: 0.05, to: 155 });
  tone(233, { at: 0.16, length: 0.6, type: 'sawtooth', gain: 0.05, to: 110 });
}
