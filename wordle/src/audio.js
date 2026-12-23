// Alle Töne werden live erzeugt, es wird keine Audiodatei geladen.
const KEY = 'om_wordle_stumm';
const VOLUME = 0.5;

export function createSound() {
  let ctx, out, echo;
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
      soft.frequency.value = 1900;
      echo.connect(delay).connect(soft).connect(back).connect(delay);
      soft.connect(out);
    }
    if (ctx.state !== 'running') ctx.resume();
  };
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock, true);

  function tone(type, from, to, { at = 0, peak, attack = 0.004, time, wet = 0 }) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + time * 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(out);
    if (wet) {
      const w = ctx.createGain();
      w.gain.value = wet;
      g.connect(w).connect(echo);
    }
    o.start(t);
    o.stop(t + time + 0.02);
  }
  const bell = (f, opts) => {
    tone('sine', f, f, { wet: 0.5, ...opts });
    tone('triangle', f * 2, f * 2, { wet: 0.4, ...opts, peak: opts.peak * 0.18, time: opts.time * 0.5 });
  };

  // Aufdecken: C-Dur-Pentatonik aufwärts, Treffer klingen heller nach.
  const STEPS = [261.63, 293.66, 329.63, 392, 440];
  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (out) out.gain.value = muted ? 0 : VOLUME;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* privater Modus */ }
      return muted;
    },
    key: () => { const f = 300 + Math.random() * 30; tone('triangle', f, f * 0.62, { peak: 0.16, time: 0.06, attack: 0.002 }); },
    erase: () => tone('triangle', 210, 130, { peak: 0.13, time: 0.06, attack: 0.002 }),
    flip: (i, state) => {
      const f = STEPS[i];
      if (state === 'absent') tone('sine', f / 2, f / 2, { peak: 0.16, time: 0.2, attack: 0.012 });
      else if (state === 'present') tone('triangle', f, f, { peak: 0.13, time: 0.3, attack: 0.01, wet: 0.3 });
      else bell(f * 2, { peak: 0.13, time: 0.5, attack: 0.008 });
    },
    // Cmaj9, leicht gebrochen
    win: () => [130.81, 261.63, 329.63, 392, 493.88, 587.33].forEach((f, i) => bell(f, { at: i * 0.075, peak: 0.13, time: 2.2 - i * 0.12, attack: 0.012 })),
    lose: () => [329.63, 293.66, 220].forEach((f, i) => tone('triangle', f, f * 0.99, { at: i * 0.2, peak: 0.15, time: 0.8, attack: 0.02, wet: 0.5 })),
    invalid: () => { tone('sine', 150, 112, { peak: 0.34, time: 0.16 }); tone('sine', 142, 104, { at: 0.1, peak: 0.26, time: 0.18 }); },
  };
}
