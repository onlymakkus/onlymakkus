// Alle Töne entstehen live mit der Web Audio API, es wird keine Audiodatei geladen.
import { muted as loadMute, setMuted } from './scores.js';

const VOLUME = 0.55;
// a-Moll-Pentatonik, damit auch zufällige Treffer zusammen klingen
const SCALE = [0, 3, 5, 7, 10];
const note = (step, base = 220) => base * 2 ** (Math.floor(step / 5) + SCALE[((step % 5) + 5) % 5] / 12);

export function createSound() {
  let ctx, out, echo, noise, spring;
  let muted = loadMute();
  const last = {};

  // Browser erlauben Ton erst nach einer Eingabe.
  const unlock = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      out = ctx.createGain();
      out.gain.value = muted ? 0 : VOLUME;
      out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      echo = ctx.createGain();
      const delay = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter();
      delay.delayTime.value = 0.19;
      back.gain.value = 0.36;
      soft.type = 'lowpass';
      soft.frequency.value = 2600;
      echo.connect(delay).connect(soft).connect(back).connect(delay);
      soft.connect(out);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume();
  };
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  const envelope = (t, vol, length, attack = 0.002) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    g.connect(out);
    return g;
  };
  function tone(f, { type = 'sine', vol = 0.2, length = 0.2, to = f, at = 0, wet = 0, attack } = {}) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = envelope(t, vol, length, attack);
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + length);
    o.connect(g);
    if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(echo); }
    o.start(t);
    o.stop(t + length + 0.02);
  }
  function hiss(f, { vol = 0.2, length = 0.05, q = 1, type = 'bandpass', to = f, at = 0 } = {}) {
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter();
    s.buffer = noise;
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    if (to !== f) b.frequency.exponentialRampToValueAtTime(to, t + length);
    s.connect(b).connect(envelope(t, vol, length));
    s.start(t, Math.random() * 0.8, length + 0.02);
  }
  const bell = (f, vol, length, wet = 0.4, at = 0) => [[1, 1], [2.76, 0.42], [5.4, 0.2]].forEach(([m, a]) => tone(f * m, { vol: vol * a, length: length / Math.sqrt(m), wet, at }));

  const sounds = {
    // Magnetspule: kurzer Schlag, Metallklick, dumpfer Körper
    flip: () => { hiss(2400, { vol: 0.42, length: 0.022, q: 0.8 }); tone(165, { type: 'square', vol: 0.13, length: 0.05, to: 62 }); hiss(5200, { vol: 0.12, length: 0.012, at: 0.028 }); },
    unflip: () => { hiss(1300, { vol: 0.13, length: 0.024 }); tone(95, { vol: 0.09, length: 0.04, to: 60 }); },
    bumper: ({ combo = 1 } = {}) => { const s = Math.min(9, combo); bell(note(s + 5), 0.2, 0.4); tone(1500, { type: 'sawtooth', vol: 0.07, length: 0.09, to: 190 }); tone(300 + s * 26, { vol: 0.42, length: 0.1, to: 58 }); hiss(1900, { vol: 0.16, length: 0.014 }); },
    satellite: () => { tone(740, { type: 'triangle', vol: 0.17, length: 0.09, to: 260 }); hiss(2600, { vol: 0.12, length: 0.012 }); },
    rubber: () => tone(230, { vol: 0.2, length: 0.07, to: 120 }),
    sling: () => { hiss(1700, { vol: 0.3, length: 0.03 }); tone(520, { type: 'triangle', vol: 0.15, length: 0.09, to: 170 }); },
    target: ({ step = 1 } = {}) => { hiss(3400, { vol: 0.2, length: 0.02 }); [0, 1, 2].forEach((i) => tone(note(step + 3 + i * 2), { type: 'triangle', vol: 0.15, length: 0.2, at: i * 0.055, wet: 0.35 })); },
    bank: () => { for (let i = 0; i < 6; i++) tone(note(5 + i), { type: 'square', vol: 0.06, length: 0.14, at: i * 0.05, wet: 0.4 }); [440, 554, 659, 880].forEach((f) => tone(f, { type: 'triangle', vol: 0.09, length: 0.8, at: 0.3, wet: 0.5, attack: 0.01 })); tone(70, { vol: 0.35, length: 0.3, to: 34 }); },
    // Aufladender Magnet, genau so lang wie die Kugel im Core hängt
    core: () => { tone(70, { type: 'sawtooth', vol: 0.13, length: 0.7, to: 520, attack: 0.5 }); tone(140, { vol: 0.16, length: 0.7, to: 1040, attack: 0.6, wet: 0.4 }); for (let i = 0; i < 11; i++) tone(180 + i * 45, { type: 'square', vol: 0.02 + i * 0.004, length: 0.03, at: 0.7 * (1 - (1 - i / 11) ** 1.6) }); },
    eject: () => { tone(420, { vol: 0.5, length: 0.2, to: 44 }); hiss(900, { vol: 0.34, length: 0.12, to: 5000 }); bell(note(12), 0.14, 0.5, 0.5, 0.03); },
    overdrive: () => { [0, 0.16, 0.32].forEach((at) => tone(290, { type: 'sawtooth', vol: 0.1, length: 0.15, to: 620, at })); [220, 277, 330, 440].forEach((f) => tone(f, { type: 'sawtooth', vol: 0.055, length: 0.9, at: 0.5, wet: 0.5, attack: 0.02 })); },
    raise: () => { hiss(900, { vol: 0.24, length: 0.05 }); tone(110, { type: 'square', vol: 0.08, length: 0.06 }); },
    roll: ({ i = 0 } = {}) => bell(note(8 + i), 0.12, 0.35),
    multiplier: ({ n = 2 } = {}) => [0, 4, 7, 12].forEach((s, i) => bell(330 * 2 ** ((s + n) / 12), 0.13, 0.45, 0.5, i * 0.07)),
    // Ratsche: Klick und kurzer Holzton, je schneller, desto höher
    spin: (v = 10) => { hiss(2500 + v * 60, { vol: 0.16, length: 0.012, q: 2 }); tone(210 + v * 11, { type: 'square', vol: 0.05, length: 0.018 }); },
    lane: ({ kind } = {}) => (kind === 'out' ? tone(330, { type: 'triangle', vol: 0.2, length: 0.4, to: 110, wet: 0.4 }) : tone(note(9), { vol: 0.11, length: 0.12 })),
    rail: () => { hiss(600, { vol: 0.13, length: 0.7, to: 3800, q: 2 }); tone(180, { type: 'triangle', vol: 0.09, length: 0.6, to: 720, wet: 0.3 }); },
    loop: ({ jackpot } = {}) => { hiss(500, { vol: 0.2, length: 0.6, to: 5200, q: 1.5 }); (jackpot ? [5, 8, 10, 13, 15, 18] : [5, 7, 10]).forEach((s, i) => tone(note(s), { type: 'sawtooth', vol: 0.07, length: 0.3, at: i * 0.07, wet: 0.6 })); },
    wall: ({ v = 300 } = {}) => hiss(700 + v * 0.6, { vol: Math.min(0.2, v / 5500), length: 0.02 }),
    tap: ({ v = 300 } = {}) => hiss(420, { vol: Math.min(0.22, v / 4500), length: 0.03, type: 'lowpass' }),
    launch: ({ power = 1 } = {}) => {
      hiss(380, { vol: 0.35, length: 0.06, type: 'lowpass' });
      // nachschwingende Feder
      [0, 1, 2, 3].forEach((i) => tone(210 + 60 * power - i * 22, { type: 'triangle', vol: 0.16 / (i + 1), length: 0.075, to: 120, at: i * 0.055 }));
      tone(120, { type: 'sawtooth', vol: 0.05 + 0.05 * power, length: 0.35, to: 420 + 500 * power, wet: 0.2 });
    },
    nudge: () => { tone(72, { vol: 0.5, length: 0.13, to: 34 }); hiss(260, { vol: 0.3, length: 0.07, type: 'lowpass' }); },
    warn: () => [0, 0.14].forEach((at) => tone(310, { type: 'square', vol: 0.1, length: 0.09, at })),
    tilt: () => { tone(220, { type: 'sawtooth', vol: 0.2, length: 1.1, to: 40 }); tone(226, { type: 'square', vol: 0.1, length: 1.1, to: 38 }); },
    drain: ({ saved } = {}) => (saved ? [7, 9].forEach((s, i) => tone(note(s), { type: 'triangle', vol: 0.13, length: 0.15, at: i * 0.08, wet: 0.3 })) : [7, 5, 3, 0].forEach((s, i) => tone(note(s, 165), { type: 'triangle', vol: 0.18, length: 0.3, at: i * 0.13, wet: 0.4 }))),
    multiball: () => { hiss(300, { vol: 0.3, length: 0.9, to: 7000 }); for (let i = 0; i < 12; i++) tone(note(i + 3), { type: 'sawtooth', vol: 0.07, length: 0.18, at: i * 0.05, wet: 0.5 }); tone(55, { vol: 0.5, length: 0.8, to: 30, at: 0.6 }); },
    progress: () => tone(note(12), { vol: 0.1, length: 0.12, at: 0.08, wet: 0.4 }),
    // Fanfare: Quarte aufwärts, dann gehaltener Akkord
    fanfare: () => { [[262, 0], [262, 0.12], [349, 0.22], [440, 0.38], [523, 0.52]].forEach(([f, at]) => { tone(f, { type: 'sawtooth', vol: 0.09, length: 0.24, at, wet: 0.35, attack: 0.012 }); tone(f / 2, { type: 'square', vol: 0.05, length: 0.24, at }); }); [349, 440, 523, 698].forEach((f) => tone(f, { type: 'sawtooth', vol: 0.055, length: 1.1, at: 0.7, wet: 0.5, attack: 0.02 })); },
    over: () => [10, 7, 5, 3, 0].forEach((s, i) => { tone(note(s, 165), { type: 'triangle', vol: 0.16, length: 0.5, at: i * 0.17, wet: 0.5 }); }),
  };
  /** Mindestabstand gleicher Töne, damit drei Kugeln kein Dauerrauschen ergeben */
  const GAP = { wall: 0.04, tap: 0.05, spin: 0.03, sling: 0.03, bumper: 0.03, rubber: 0.05, satellite: 0.03 };

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      setMuted(muted);
      if (ctx) out.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.015);
    },
    play(name, data) {
      if (!ctx || muted || ctx.state !== 'running') return;
      if (GAP[name] && ctx.currentTime - (last[name] || 0) < GAP[name]) return;
      last[name] = ctx.currentTime;
      sounds[name]?.(data);
    },
    /** Feder knarzt, solange gezogen wird: ein Ton, der mit der Spannung steigt */
    pull(charge) {
      if (!ctx || (charge === null && !spring)) return;
      const t = ctx.currentTime;
      if (charge === null) { spring.gain.gain.setTargetAtTime(0, t, 0.01); spring.osc.stop(t + 0.1); spring = null; return; }
      if (!spring) {
        const osc = ctx.createOscillator(), gain = ctx.createGain(), low = ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        low.type = 'lowpass';
        low.frequency.value = 700;
        gain.gain.value = 0;
        osc.connect(low).connect(gain).connect(out);
        osc.start();
        spring = { osc, gain };
      }
      spring.osc.frequency.setTargetAtTime(52 + 95 * charge, t, 0.02);
      spring.gain.gain.setTargetAtTime(charge < 1 ? 0.05 + 0.06 * charge : 0.03, t, 0.02);
    },
  };
}
