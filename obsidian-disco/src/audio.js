// Alle Töne werden live erzeugt, es wird keine Audiodatei geladen.
const KEY = 'om_disco_stumm';
const VOLUME = 0.5;

export function createSound() {
  let ctx, out, echo, noise;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* privater Modus */ }

  // Browser erlauben Ton erst nach einer Eingabe.
  const unlock = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      out = ctx.createGain();
      out.gain.value = muted ? 0 : VOLUME;
      out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      // Weicher Nachhall aus einer gedämpften Echo-Schleife
      echo = ctx.createGain();
      const delay = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter();
      delay.delayTime.value = 0.19;
      back.gain.value = 0.42;
      soft.type = 'lowpass';
      soft.frequency.value = 1700;
      echo.connect(delay).connect(soft).connect(back).connect(delay);
      soft.connect(out);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume();
  };
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock);

  const ready = () => ctx && !muted && ctx.state === 'running';
  function voice(node, { at = 0, peak, attack = 0.004, time, wet = 0 }) {
    const g = ctx.createGain(), t = ctx.currentTime + at;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    node.connect(g).connect(out);
    if (wet) {
      const w = ctx.createGain();
      w.gain.value = wet;
      g.connect(w).connect(echo);
    }
  }
  function tone(type, f0, f1, opts) {
    if (!ready()) return;
    const o = ctx.createOscillator(), t = ctx.currentTime + (opts.at ?? 0);
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + opts.time * 0.7);
    voice(o, opts);
    o.start(t);
    o.stop(t + opts.time + 0.02);
  }
  function hiss(type, f0, f1, opts) {
    if (!ready()) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime + (opts.at ?? 0);
    s.buffer = noise;
    s.loop = true;
    f.type = type;
    f.Q.value = opts.q ?? 0.9;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + opts.time);
    voice(s.connect(f), opts);
    s.start(t, Math.random() * 0.8);
    s.stop(t + opts.time + 0.02);
  }
  const glass = (f, at, peak, time) => {
    tone('sine', f, f, { at, peak, time, wet: 0.5 });
    tone('sine', f * 2.76, f * 2.76, { at, peak: peak * 0.25, time: time * 0.35, wet: 0.4 });
  };
  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (out) out.gain.value = muted ? 0 : VOLUME;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* privater Modus */ }
      return muted;
    },
    tap: () => tone('sine', 900, 700, { peak: 0.07, time: 0.05 }),
    /** Kurzer Piep nach dem Scan */
    scan: () => { tone('sine', 1320, 1320, { peak: 0.14, time: 0.09 }); tone('sine', 1980, 1980, { at: 0.075, peak: 0.12, time: 0.14 }); },
    deny: () => { for (const at of [0, 0.13]) tone('square', 196, 180, { at, peak: 0.05, time: 0.09 }); },
    /** Zunge schlägt an einen Stift des Rads. speed 0–1: schnell klingt heller und leiser. */
    click: (speed) => {
      tone('triangle', 1500 + speed * 900, 520, { peak: 0.2 - speed * 0.09, attack: 0.001, time: 0.045 });
      hiss('bandpass', 3400 + speed * 1800, 2200, { peak: 0.12, attack: 0.001, time: 0.022, q: 3 });
    },
    whoosh: () => hiss('bandpass', 260, 1900, { peak: 0.13, attack: 0.3, time: 0.8, wet: 0.4 }),
    land: () => {
      tone('sine', 140, 46, { peak: 0.45, time: 0.4 });
      [523, 784, 1047].forEach((f, i) => glass(f, 0.02 + i * 0.06, 0.09, 0.9));
    },
    /** Letzte fünf Sekunden */
    tick: (last) => { tone('square', last ? 1250 : 940, last ? 1200 : 900, { peak: 0.03, attack: 0.001, time: 0.05 }); hiss('highpass', 5200, 6200, { peak: 0.04, attack: 0.001, time: 0.018 }); },
    timeUp: () => { for (const at of [0, 0.2, 0.4]) glass(415, at, 0.13, 0.5); tone('sawtooth', 104, 98, { peak: 0.09, attack: 0.02, time: 0.6 }); },
    buzz: () => {
      tone('sawtooth', 233, 220, { peak: 0.26, attack: 0.002, time: 0.42 });
      tone('square', 116.5, 110, { peak: 0.2, attack: 0.002, time: 0.42 });
      hiss('lowpass', 3200, 300, { peak: 0.4, attack: 0.001, time: 0.09 });
    },
    reveal: () => { hiss('highpass', 3800, 7000, { peak: 0.05, attack: 0.08, time: 0.35, wet: 0.5 }); [392, 494, 587].forEach((f, i) => glass(f, i * 0.07, 0.09, 0.9)); },
    mark: () => { tone('triangle', 660, 990, { peak: 0.14, time: 0.09 }); },
    join: () => { glass(587, 0, 0.08, 0.4); glass(880, 0.08, 0.08, 0.6); },
    bingo: () => {
      [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => {
        glass(f, i * 0.075, 0.14, 1.1);
        tone('triangle', f / 2, f / 2, { at: 0.4, peak: 0.09, attack: 0.03, time: 1.7, wet: 0.6 });
      });
      hiss('highpass', 4200, 8200, { at: 0.36, peak: 0.1, attack: 0.02, time: 0.9, wet: 0.5 });
    },
  };
}
