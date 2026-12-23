// Alle Töne entstehen live mit der Web Audio API, es wird keine Datei geladen.
const KEY = 'om_wizard_stumm';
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
      delay.delayTime.value = 0.23;
      back.gain.value = 0.45;
      soft.type = 'lowpass';
      soft.frequency.value = 1900;
      echo.connect(delay).connect(soft).connect(back).connect(delay);
      soft.connect(out);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume();
  };
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock);

  const ready = () => ctx?.state === 'running' && !muted;

  function voice(node, { at = 0, peak, attack = 0.005, time, wet = 0 }) {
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
  function tone(type, from, to, opts) {
    if (!ready()) return;
    const o = ctx.createOscillator(), t = ctx.currentTime + (opts.at ?? 0);
    o.type = type;
    o.detune.value = opts.detune ?? 0;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + opts.time * 0.7);
    voice(o, opts);
    o.start(t);
    o.stop(t + opts.time + 0.02);
  }
  function hiss(from, to, opts) {
    if (!ready()) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime + (opts.at ?? 0);
    s.buffer = noise;
    s.loop = true;
    f.type = 'bandpass';
    f.Q.value = opts.q ?? 0.9;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + opts.time);
    s.connect(f);
    voice(f, opts);
    s.start(t, Math.random() * 0.8);
    s.stop(t + opts.time + 0.02);
  }
  const midi = (n) => 440 * 2 ** ((n - 69) / 12);
  const bell = (n, at, peak, time = 1) => {
    tone('sine', midi(n), midi(n), { at, peak, time, wet: 0.6 });
    tone('triangle', midi(n + 12), midi(n + 12), { at, peak: peak * 0.2, time: time * 0.5, wet: 0.4 });
  };

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (out) out.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* privater Modus */ }
      return muted;
    },
    /** Kartenrascheln: ein Wischer und das leise Aufsetzen */
    card(at = 0, loud = 1) {
      hiss(2300 + Math.random() * 900, 5200, { at, peak: 0.12 * loud, attack: 0.02, time: 0.12 });
      hiss(900, 420, { at: at + 0.09, peak: 0.13 * loud, time: 0.07 });
    },
    deal(count) {
      const n = Math.min(count, 14);
      for (let i = 0; i < n; i++) this.card(i * 0.055, 0.6);
    },
    turn() { bell(76, 0, 0.13, 0.7); bell(83, 0.09, 0.09, 0.8); },
    tap() { tone('sine', 620, 480, { peak: 0.09, time: 0.07 }); },
    /** Zauberer: schwebender Akkord, der nach oben aufgeht */
    wizard() {
      [57, 64, 68, 71, 75, 80].forEach((n, i) => {
        const at = i * 0.055;
        tone('sawtooth', midi(n), midi(n), { at, peak: 0.028, attack: 0.09, time: 1.5, wet: 0.5, detune: -7 });
        tone('sine', midi(n), midi(n), { at, peak: 0.1, attack: 0.03, time: 1.6, wet: 0.7, detune: 5 });
      });
      hiss(1200, 9000, { peak: 0.035, attack: 0.4, time: 1.1, q: 2 });
    },
    /** Narr: kleiner Plopp */
    jester() {
      tone('sine', 190, 560, { at: 0.12, peak: 0.26, time: 0.11 });
      tone('sine', 760, 700, { at: 0.2, peak: 0.05, time: 0.09, wet: 0.4 });
    },
    trick(mine) {
      const root = mine ? 69 : 62;
      bell(root, 0, 0.12, 0.6);
      bell(root + 7, 0.08, mine ? 0.13 : 0.06, 0.9);
      if (mine) bell(root + 12, 0.16, 0.1, 1);
    },
    hit() { [64, 68, 71, 76].forEach((n, i) => bell(n, i * 0.09, 0.13, 1.1)); },
    miss() { bell(60, 0, 0.12, 0.7); bell(56, 0.16, 0.12, 1.1); },
    victory() {
      const tune = [[64, 0], [64, 0.13], [64, 0.26], [69, 0.4], [68, 0.66], [69, 0.8], [71, 0.94], [76, 1.1]];
      for (const [n, at] of tune) {
        bell(n, at, 0.16, 1);
        tone('sawtooth', midi(n - 12), midi(n - 12), { at, peak: 0.035, attack: 0.02, time: 0.5, wet: 0.4 });
      }
      [57, 64, 69, 73, 76, 81].forEach((n) => tone('triangle', midi(n), midi(n), { at: 1.12, peak: 0.07, attack: 0.05, time: 2.4, wet: 0.7 }));
    },
  };
}
