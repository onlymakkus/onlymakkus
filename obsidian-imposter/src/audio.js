// Alle Töne werden live erzeugt, es wird keine Audiodatei geladen.
const KEY = 'om_imposter_stumm';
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
  const drum = (at, peak) => {
    tone('sine', 118, 42, { at, peak, time: 0.34 });
    hiss('lowpass', 700, 90, { at, peak: peak * 0.35, time: 0.12 });
  };

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (out) out.gain.value = muted ? 0 : VOLUME;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* privater Modus */ }
      return muted;
    },
    /** Klingt für alle Rollen gleich, sonst verrät der Ton den Imposter. */
    open: () => { hiss('bandpass', 2600, 5200, { peak: 0.07, attack: 0.02, time: 0.1 }); tone('sine', 1900, 1500, { at: 0.05, peak: 0.06, time: 0.05 }); },
    shut: () => { hiss('bandpass', 3600, 1700, { peak: 0.05, attack: 0.01, time: 0.09 }); tone('sine', 420, 300, { at: 0.04, peak: 0.07, time: 0.06 }); },
    tap: () => tone('sine', 900, 700, { peak: 0.07, time: 0.05 }),
    join: () => { glass(587, 0, 0.08, 0.4); glass(880, 0.08, 0.08, 0.6); },
    round: () => { glass(440, 0, 0.09, 0.6); glass(660, 0.1, 0.09, 0.9); },
    tick: () => { tone('square', 1700, 1500, { peak: 0.018, time: 0.03 }); hiss('highpass', 5000, 6000, { peak: 0.03, time: 0.02 }); },
    timeUp: () => { for (const at of [0, 0.22]) glass(523, at, 0.12, 0.5); },
    callVote: () => { drum(0, 0.4); glass(330, 0.05, 0.1, 0.8); },
    /** Trommel wird schneller, dann Stille bis zum Urteil. */
    suspense: () => {
      for (let at = 0, gap = 0.5, i = 0; at < 3.1; at += gap, gap *= 0.86, i++) drum(at, 0.22 + i * 0.03);
      for (const f of [55, 58.3]) tone('sawtooth', f, f * 1.5, { peak: 0.035, attack: 1.8, time: 3.4, wet: 0.3 });
    },
    guilty: () => {
      tone('sine', 130, 30, { peak: 0.9, time: 0.9 });
      hiss('lowpass', 2400, 90, { peak: 0.45, time: 0.6, wet: 0.4 });
      for (const f of [110, 130.8, 164.8, 220]) tone('sawtooth', f, f, { peak: 0.045, attack: 0.02, time: 1.5, wet: 0.6 });
      hiss('highpass', 6000, 3200, { at: 0.03, peak: 0.08, time: 0.5, wet: 0.5 });
    },
    innocent: () => {
      tone('sine', 110, 34, { peak: 0.7, time: 0.7 });
      for (const [i, f] of [311, 293.7, 233].entries()) tone('triangle', f, f * 0.98, { at: 0.08 + i * 0.2, peak: 0.13, attack: 0.02, time: 0.7, wet: 0.5 });
    },
    nobody: () => { drum(0, 0.4); tone('triangle', 247, 247, { at: 0.1, peak: 0.1, attack: 0.03, time: 0.7, wet: 0.5 }); },
    /** Sieges-Akkord: Gruppe in Dur, Imposter in Moll */
    win: (group) => {
      const chord = group ? [261.6, 329.6, 392, 523.3, 659.3] : [220, 261.6, 329.6, 440, 523.3];
      chord.forEach((f, i) => {
        glass(f * 2, i * 0.08, 0.1, 1.2);
        tone('triangle', f, f, { at: 0.42, peak: 0.08, attack: 0.05, time: 1.9, wet: 0.6 });
      });
    },
  };
}
