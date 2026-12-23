// Alle Töne werden live erzeugt, es wird keine Audiodatei geladen.
// Alles liegt in einer Tonleiter (a-Moll-Pentatonik), damit auch schnelle
// Folgen zusammen klingen.
const KEY = 'om_tetris_stumm';
const VOLUME = 0.55;
const SCALE = [0, 3, 5, 7, 10];
const note = (step, base = 220) => base * 2 ** (Math.floor(step / 5) + SCALE[((step % 5) + 5) % 5] / 12);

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
      const limit = ctx.createDynamicsCompressor();
      out.connect(limit).connect(ctx.destination);
      // Weicher Nachhall aus einer gedämpften Echo-Schleife
      echo = ctx.createGain();
      const delay = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter();
      delay.delayTime.value = 0.19;
      back.gain.value = 0.42;
      soft.type = 'lowpass';
      soft.frequency.value = 2200;
      echo.connect(delay).connect(soft).connect(back).connect(delay);
      soft.connect(out);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume();
  };
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock);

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
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), t = ctx.currentTime + (opts.at ?? 0);
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + opts.time * 0.7);
    voice(o, opts);
    o.start(t);
    o.stop(t + opts.time + 0.02);
  }
  function hiss(type, f0, f1, opts) {
    if (!ctx || muted) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime + (opts.at ?? 0);
    s.buffer = noise;
    s.loop = true;
    f.type = type;
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + opts.time);
    voice(s.connect(f), opts);
    s.start(t, Math.random() * 0.8);
    s.stop(t + opts.time + 0.02);
  }
  const bell = (step, at, peak, time = 0.9) => {
    const f = note(step, 440);
    tone('sine', f, f, { at, peak, time, wet: 0.5 });
    tone('triangle', f * 2, f * 2, { at, peak: peak * 0.22, time: time * 0.5, wet: 0.4 });
  };

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (out) out.gain.value = muted ? 0 : VOLUME;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* privater Modus */ }
      return muted;
    },
    move: (x) => { const f = note(x + 5); tone('triangle', f * 1.5, f, { peak: 0.05, time: 0.045, attack: 0.002 }); },
    rotate: (special) => {
      const f = note(special ? 14 : 9);
      tone('triangle', f, f * 1.12, { peak: special ? 0.16 : 0.07, time: special ? 0.22 : 0.07, attack: 0.002, wet: special ? 0.6 : 0 });
    },
    hold: () => { bell(2, 0, 0.07, 0.25); bell(4, 0.05, 0.07, 0.3); },
    land: () => tone('sine', 150, 90, { peak: 0.12, time: 0.07 }),
    lock: () => hiss('bandpass', 900, 400, { peak: 0.09, time: 0.05 }),
    drop: () => {
      tone('sine', 135, 38, { peak: 0.75, time: 0.24 });
      hiss('lowpass', 900, 120, { peak: 0.24, time: 0.09 });
    },
    /** Je mehr Reihen und je länger die Kombo, desto höher und voller. */
    clear: (rows, combo, big) => {
      const start = Math.min(combo, 11);
      const steps = [[0, 2], [0, 2, 4], [0, 2, 4, 5], [0, 2, 4, 5, 7, 9]][rows - 1];
      steps.forEach((s, i) => bell(start + s, i * 0.055, 0.17));
      hiss('bandpass', 700, 5200, { peak: 0.09, time: 0.3, attack: 0.08, wet: 0.3 });
      if (big) {
        [0, 2, 3, 5].forEach((s) => tone('sawtooth', note(s, 110), note(s, 110), { peak: 0.045, attack: 0.05, time: 1.3, wet: 0.5 }));
        tone('sine', 70, 34, { peak: 0.7, time: 0.7 });
      }
    },
    perfect: () => { for (let i = 0; i < 12; i++) bell(i, 0.3 + i * 0.06, 0.12, 1.2); },
    level: () => [0, 4, 5, 9].forEach((s, i) => bell(s, i * 0.09, 0.13)),
    attack: () => hiss('bandpass', 500, 3200, { peak: 0.14, time: 0.5, attack: 0.2, wet: 0.4 }),
    incoming: () => { tone('square', 196, 185, { peak: 0.06, time: 0.16, wet: 0.3 }); tone('square', 196, 185, { at: 0.13, peak: 0.05, time: 0.18, wet: 0.3 }); },
    garbage: () => { hiss('lowpass', 420, 70, { peak: 0.6, time: 0.35 }); tone('sawtooth', 62, 40, { peak: 0.2, time: 0.3 }); },
    warn: () => { tone('sine', 440, 415, { peak: 0.09, time: 0.24, attack: 0.02, wet: 0.3 }); tone('sine', 58, 44, { peak: 0.4, time: 0.2 }); },
    count: (go) => bell(go ? 10 : 5, 0, go ? 0.2 : 0.13, go ? 1 : 0.35),
    win: () => { [0, 2, 4, 5, 7, 10].forEach((s, i) => bell(s, i * 0.1, 0.18, 1.4)); },
    lose: () => { [7, 5, 3, 0].forEach((s, i) => tone('triangle', note(s), note(s) * 0.985, { at: i * 0.17, peak: 0.2, time: 0.8, attack: 0.02, wet: 0.5 })); },
  };
}
