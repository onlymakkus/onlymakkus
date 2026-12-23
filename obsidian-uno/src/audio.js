// Alle Töne werden live erzeugt, es wird keine Audiodatei geladen.
const KEY = 'om_uno_stumm';
const VOLUME = 0.55;
const SCALE = [0, 2, 4, 7, 9]; // Dur-Pentatonik: passt in jeder Folge zusammen
const note = (step, base = 261.6) => base * 2 ** (Math.floor(step / 5) + SCALE[((step % 5) + 5) % 5] / 12);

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
      delay.delayTime.value = 0.21;
      back.gain.value = 0.38;
      soft.type = 'lowpass';
      soft.frequency.value = 2000;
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
  const bell = (step, at, peak, time = 0.9) => {
    const f = note(step, 523.25);
    tone('sine', f, f, { at, peak, time, wet: 0.5 });
    tone('triangle', f * 2, f * 2, { at, peak: peak * 0.2, time: time * 0.4, wet: 0.4 });
  };
  const vary = () => 0.88 + Math.random() * 0.24;

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (out) out.gain.value = muted ? 0 : VOLUME;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* privater Modus */ }
      return muted;
    },
    /** Karte gleitet durch die Luft */
    slide: () => { hiss('bandpass', 1500 * vary(), 4200 * vary(), { peak: 0.13, attack: 0.05, time: 0.22 }); hiss('highpass', 5200, 7800, { peak: 0.03, attack: 0.02, time: 0.13 }); },
    /** ... und landet weich auf dem Stapel */
    land: () => { hiss('lowpass', 1500 * vary(), 300, { peak: 0.24, time: 0.08 }); tone('sine', 170 * vary(), 85, { peak: 0.2, time: 0.1 }); },
    draw: () => { hiss('bandpass', 3400 * vary(), 1700, { peak: 0.11, attack: 0.02, time: 0.13 }); hiss('bandpass', 6000, 5000, { at: 0.07, peak: 0.04, time: 0.05 }); },
    turn: () => { bell(2, 0, 0.13, 0.5); bell(5, 0.09, 0.15, 0.9); },
    skip: () => { tone('triangle', 620, 610, { peak: 0.13, time: 0.12, wet: 0.3 }); tone('triangle', 410, 330, { at: 0.12, peak: 0.16, time: 0.28, wet: 0.4 }); },
    reverse: () => {
      hiss('bandpass', 500, 3600, { peak: 0.14, attack: 0.16, time: 0.34, q: 2.5, wet: 0.4 });
      hiss('bandpass', 3600, 500, { at: 0.26, peak: 0.14, attack: 0.05, time: 0.36, q: 2.5, wet: 0.4 });
      tone('sine', 330, 660, { peak: 0.1, attack: 0.04, time: 0.3, wet: 0.4 });
      tone('sine', 660, 330, { at: 0.28, peak: 0.1, attack: 0.03, time: 0.4, wet: 0.4 });
    },
    wild: () => [0, 2, 4, 6].forEach((s, i) => bell(s, i * 0.05, 0.1, 0.8)),
    hit: (big) => {
      tone('sine', big ? 120 : 150, 36, { peak: big ? 0.85 : 0.55, time: big ? 0.6 : 0.34 });
      hiss('lowpass', big ? 1600 : 1000, 90, { peak: big ? 0.4 : 0.24, time: big ? 0.4 : 0.2 });
      for (const f of big ? [98, 116.5, 146.8, 185] : [146.8, 174.6]) tone('sawtooth', f, f * 0.97, { peak: 0.05, attack: 0.02, time: big ? 1 : 0.5, wet: 0.6 });
    },
    uno: () => { bell(5, 0, 0.18, 0.5); bell(7, 0.1, 0.18, 0.5); bell(10, 0.2, 0.2, 1.2); },
    warn: () => { tone('square', 740, 735, { peak: 0.035, time: 0.1 }); tone('square', 740, 735, { at: 0.15, peak: 0.035, time: 0.12 }); },
    caught: () => { tone('sawtooth', 311, 294, { peak: 0.08, time: 0.2, wet: 0.3 }); tone('sawtooth', 233, 155, { at: 0.18, peak: 0.1, time: 0.5, wet: 0.4 }); },
    deny: () => tone('triangle', 165, 140, { peak: 0.13, time: 0.12 }),
    join: () => { bell(0, 0, 0.1, 0.4); bell(3, 0.08, 0.1, 0.6); },
    win: () => {
      [0, 2, 4, 5, 7, 9, 10].forEach((s, i) => bell(s, i * 0.075, 0.15, 1.5));
      for (const f of [261.6, 329.6, 392, 523.3]) tone('triangle', f, f, { at: 0.55, peak: 0.1, attack: 0.05, time: 1.9, wet: 0.6 });
    },
    lose: () => [5, 4, 2, 0].forEach((s, i) => tone('triangle', note(s), note(s) * 0.99, { at: i * 0.16, peak: 0.14, time: 0.7, attack: 0.02, wet: 0.5 })),
  };
}
