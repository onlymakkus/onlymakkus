// Alle Geräusche werden live erzeugt, es wird keine Audiodatei geladen.
const KEY = 'om_schiffe_stumm';

export function createSound() {
  let ctx, out, noise;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* privater Modus */ }

  // Browser erlauben Ton erst nach einer Eingabe.
  const unlock = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = muted ? 0 : 0.5;
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  };
  addEventListener('pointerdown', unlock);
  addEventListener('keydown', unlock);

  function env(node, peak, attack, seconds) {
    const g = ctx.createGain(), t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    node.connect(g).connect(out);
  }
  function hiss(type, f0, f1, peak, attack, seconds) {
    if (!ctx || muted) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime;
    s.buffer = noise;
    s.loop = true;
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + seconds);
    env(s.connect(f), peak, attack, seconds);
    s.start(t, Math.random());
    s.stop(t + seconds);
  }
  function tone(type, f0, f1, peak, attack, seconds) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), t = ctx.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + seconds);
    env(o, peak, attack, seconds);
    o.start(t);
    o.stop(t + seconds);
  }

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (out) out.gain.value = muted ? 0 : 0.5;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* privater Modus */ }
      return muted;
    },
    ping: () => tone('sine', 1250, 1180, 0.16, 0.01, 0.9),
    tick: () => tone('triangle', 640, 520, 0.12, 0.004, 0.09),
    launch: () => hiss('bandpass', 380, 1700, 0.5, 0.06, 1.3),
    boom: (v = 1) => { hiss('lowpass', 1500, 60, 1.3 * v, 0.008, 1.3); tone('sine', 120, 32, 1 * v, 0.006, 0.8); },
    splash: () => { hiss('lowpass', 2600, 380, 0.5, 0.03, 0.9); tone('sine', 190, 60, 0.25, 0.01, 0.25); },
    sink: () => { tone('sawtooth', 72, 34, 0.16, 0.5, 3.6); hiss('lowpass', 260, 90, 0.7, 0.8, 4.2); },
  };
}
