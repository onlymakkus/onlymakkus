// Alle Töne entstehen live, es wird keine Audiodatei geladen.
// Gemeinsame Tonleiter ist a-Moll-Pentatonik, damit auch Zufälliges zusammen klingt.
import { loadMute, storeMute } from './storage.js';

const VOLUME = 0.5, SCALE = [0, 3, 5, 7, 10];
const note = (step, base = 220) => base * 2 ** (Math.floor(step / 5) + SCALE[((step % 5) + 5) % 5] / 12);

export function createSound() {
  let ctx, out, echo, noise, bed, voices = [], low, wind, sector = 1;
  let muted = loadMute(), wanted = false, nextBell = 0;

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
      delay.delayTime.value = 0.27;
      back.gain.value = 0.45;
      soft.type = 'lowpass';
      soft.frequency.value = 1900;
      echo.connect(delay).connect(soft).connect(back).connect(delay);
      soft.connect(out);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      ambient();
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume();
  };
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  /** Nachtklang: zwei leise, langsam schwebende Quinten und fernes Rauschen */
  function ambient() {
    bed = ctx.createGain();
    bed.gain.value = 0;
    low = ctx.createBiquadFilter();
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    low.type = 'lowpass';
    low.frequency.value = 340;
    lfo.frequency.value = 0.06;
    depth.gain.value = 150;
    lfo.connect(depth).connect(low.frequency);
    lfo.start();
    for (const [f, a] of [[55, 0.5], [82.6, 0.32], [110.4, 0.22], [164.5, 0.1], [220.7, 0.06]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = f < 100 ? 'triangle' : 'sawtooth';
      o.frequency.value = f;
      g.gain.value = a;
      o.connect(g).connect(low);
      o.start();
      voices.push([o, f]);
    }
    const air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), quiet = ctx.createGain();
    air.buffer = noise;
    air.loop = true;
    wind = { band, quiet };
    band.type = 'bandpass';
    band.frequency.value = 420;
    band.Q.value = 0.6;
    quiet.gain.value = 0.12;
    air.connect(band).connect(quiet).connect(low);
    air.start();
    low.connect(bed).connect(out);
    setBed();
    setMood();
  }
  const setBed = () => bed && bed.gain.setTargetAtTime(wanted ? 0.1 : 0.05, ctx.currentTime, 1.6);

  /** Grundton, Helligkeit und Wind je Sektor: Mond, Eis, Schmiede, Station */
  const MOODS = [[1, 340, 420, 0.12], [1.498, 620, 900, 0.3], [0.749, 260, 180, 0.34], [1.335, 460, 1500, 0.05]];
  const setMood = () => {
    if (!ctx) return;
    const [pitch, bright, air, blow] = MOODS[sector - 1], t = ctx.currentTime;
    for (const [o, f] of voices) o.frequency.setTargetAtTime(f * pitch, t, 1.2);
    low.frequency.setTargetAtTime(bright, t, 1);
    wind.band.frequency.setTargetAtTime(air, t, 1);
    wind.quiet.gain.setTargetAtTime(blow, t, 1);
  };

  function voice(node, { at = 0, peak, attack = 0.004, time, wet = 0 }) {
    const g = ctx.createGain(), t = ctx.currentTime + at;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    node.connect(g).connect(out);
    if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(echo); }
  }
  const silent = () => !ctx || muted || ctx.state !== 'running';
  function tone(type, f0, f1, o) {
    if (silent()) return;
    const osc = ctx.createOscillator(), t = ctx.currentTime + (o.at ?? 0);
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + o.time * 0.75);
    voice(osc, o);
    osc.start(t);
    osc.stop(t + o.time + 0.02);
  }
  function hiss(type, f0, f1, o) {
    if (silent()) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime + (o.at ?? 0);
    s.buffer = noise;
    s.loop = true;
    f.type = type;
    f.Q.value = o.q ?? 1.2;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + o.time);
    voice(s.connect(f), o);
    s.start(t, Math.random() * 0.8);
    s.stop(t + o.time + 0.02);
  }
  const bell = (step, at, peak, time = 0.9) => { const f = note(step, 440); tone('sine', f, f, { at, peak, time, wet: 0.5 }); tone('triangle', f * 2, f * 2, { at, peak: peak * 0.2, time: time * 0.5, wet: 0.4 }); };
  const run = (steps, gap, peak, time) => steps.forEach((s, i) => bell(s, i * gap, peak, time));

  let lootStep = 0, lootAt = 0;
  const sounds = {
    click: () => tone('triangle', 660, 880, { peak: 0.07, time: 0.06 }),
    pulse: () => { hiss('bandpass', 900, 3600, { peak: 0.16, time: 0.13, attack: 0.02 }); tone('triangle', 320, 760, { peak: 0.16, time: 0.13 }); tone('sine', 150, 70, { peak: 0.25, time: 0.12 }); },
    emp: () => { tone('sawtooth', 980, 170, { peak: 0.1, time: 0.22, wet: 0.35 }); tone('sine', 1500, 300, { peak: 0.14, time: 0.18 }); hiss('highpass', 3000, 6000, { peak: 0.05, time: 0.1 }); },
    dash: () => { hiss('bandpass', 500, 2600, { peak: 0.2, time: 0.2, attack: 0.03 }); tone('sine', 240, 620, { peak: 0.09, time: 0.17 }); },
    hit: () => { tone('square', 260, 110, { peak: 0.09, time: 0.08 }); hiss('bandpass', 1800, 700, { peak: 0.16, time: 0.06 }); },
    hurt: () => { tone('sawtooth', 300, 90, { peak: 0.17, time: 0.26 }); tone('square', 620, 310, { peak: 0.06, time: 0.18, at: 0.03 }); },
    plop: () => { tone('sine', 180, 900, { peak: 0.3, time: 0.12 }); tone('sine', 700, 1500, { peak: 0.12, time: 0.1, at: 0.05 }); hiss('lowpass', 1600, 300, { peak: 0.14, time: 0.12 }); },
    squish: () => tone('sine', 210, 120, { peak: 0.045, time: 0.09 }),
    scrapped: () => { hiss('bandpass', 2400, 500, { peak: 0.28, time: 0.3 }); tone('square', 420, 60, { peak: 0.12, time: 0.3 }); bell(4, 0.08, 0.06, 0.4); },
    crate: () => { hiss('lowpass', 1500, 260, { peak: 0.4, time: 0.15 }); tone('triangle', 190, 80, { peak: 0.24, time: 0.12 }); },
    loot: () => { const now = performance.now(); lootStep = now - lootAt < 500 ? Math.min(lootStep + 1, 12) : 0; lootAt = now; tone('triangle', note(lootStep + 5, 440), note(lootStep + 5, 440) * 1.01, { peak: 0.1, time: 0.12, wet: 0.2 }); },
    charge: () => { tone('sine', 440, 880, { peak: 0.14, time: 0.16, wet: 0.3 }); },
    orb: () => run([0, 2, 4, 7], 0.07, 0.15, 1),
    moss: () => run([5, 8], 0.08, 0.1, 0.7),
    warn: () => { for (const at of [0, 0.13, 0.26]) tone('square', 880, 860, { at, peak: 0.045, time: 0.07 }); },
    rush: () => { hiss('bandpass', 700, 2200, { peak: 0.18, time: 0.3 }); tone('sawtooth', 150, 330, { peak: 0.08, time: 0.3 }); },
    sparks: () => { for (let i = 0; i < 3; i++) hiss('highpass', 4200, 2600, { at: i * 0.03, peak: 0.08, time: 0.07 }); tone('square', 700, 220, { peak: 0.06, time: 0.16 }); },
    zap: () => { tone('sawtooth', 1600, 500, { peak: 0.06, time: 0.12 }); hiss('highpass', 5000, 3000, { peak: 0.06, time: 0.09 }); },
    chirp: () => [0, 0.09, 0.16].forEach((at, i) => tone('sine', 1100 + i * 220, 1500 + i * 180, { at, peak: 0.05, time: 0.07 })),
    shield: () => { bell(9, 0, 0.12, 0.3); hiss('bandpass', 3000, 1800, { peak: 0.12, time: 0.1 }); },
    shatter: () => { for (let i = 0; i < 7; i++) bell(14 - i, i * 0.035, 0.09, 0.5); hiss('highpass', 5200, 1400, { peak: 0.3, time: 0.5 }); tone('sine', 110, 40, { peak: 0.5, time: 0.4 }); },
    shieldUp: () => { tone('sine', 180, 720, { peak: 0.14, time: 0.4, attack: 0.1, wet: 0.4 }); },
    bossWarn: () => { tone('sawtooth', 98, 92, { peak: 0.16, time: 0.35, attack: 0.03 }); tone('square', 392, 370, { peak: 0.05, time: 0.2 }); },
    thud: () => { tone('sine', 120, 32, { peak: 0.8, time: 0.35 }); hiss('lowpass', 700, 90, { peak: 0.4, time: 0.25 }); },
    scan: () => { tone('sine', 500, 1400, { peak: 0.07, time: 0.3 }); tone('sine', 1400, 700, { at: 0.3, peak: 0.05, time: 0.2 }); },
    reward: () => run([2, 4, 5, 7], 0.08, 0.13, 0.9),
    upgrade: () => { run([0, 4, 5, 9], 0.07, 0.14, 1); hiss('bandpass', 800, 4800, { peak: 0.09, time: 0.35, attack: 0.1 }); },
    repair: () => { for (let i = 0; i < 6; i++) { tone('square', 180 + i * 46, 200 + i * 60, { at: i * 0.2, peak: 0.05, time: 0.08 }); hiss('bandpass', 2600, 1500, { at: i * 0.2 + 0.05, peak: 0.08, time: 0.05 }); } tone('sine', 90, 420, { peak: 0.12, time: 1.5, attack: 0.5 }); },
    relay: () => { [[0, 0], [0.13, 2], [0.26, 4], [0.39, 5], [0.6, 4], [0.73, 5], [0.86, 9]].forEach(([at, s]) => bell(s, at, 0.2, 1.4)); [0, 2, 4].forEach((s) => tone('sawtooth', note(s, 110), note(s, 110), { peak: 0.05, attack: 0.1, time: 2, wet: 0.5 })); tone('sine', 60, 55, { peak: 0.5, time: 0.8 }); },
    win: () => run([0, 2, 4, 5, 7, 9, 10], 0.09, 0.17, 1.4),
    beamOut: () => { tone('sine', 700, 90, { peak: 0.2, time: 0.7, wet: 0.5 }); run([9, 7, 5, 2], 0.12, 0.09, 0.8); },
    beamIn: () => { tone('sine', 140, 900, { peak: 0.16, time: 0.6, attack: 0.2, wet: 0.5 }); run([2, 5, 7, 9], 0.1, 0.1, 0.9); },
    throw: () => { hiss('bandpass', 600, 1900, { peak: 0.12, time: 0.16, attack: 0.03 }); tone('sine', 420, 760, { peak: 0.08, time: 0.14 }); },
    freeze: () => { for (let i = 0; i < 6; i++) bell(16 - i * 2, i * 0.028, 0.07, 0.7); hiss('highpass', 6500, 2600, { peak: 0.24, time: 0.6 }); tone('sine', 300, 90, { peak: 0.2, time: 0.3 }); },
    iceShot: () => { bell(12, 0, 0.06, 0.4); hiss('highpass', 4800, 3000, { peak: 0.07, time: 0.14 }); },
    icicle: () => { hiss('highpass', 5200, 1800, { peak: 0.16, time: 0.2 }); bell(13 + Math.floor(Math.random() * 4), 0, 0.07, 0.4); },
    windup: () => tone('sawtooth', 90, 420, { peak: 0.12, time: 0.26, attack: 0.05 }),
    hammer: () => { tone('sine', 150, 30, { peak: 0.9, time: 0.45 }); hiss('lowpass', 1400, 90, { peak: 0.5, time: 0.35 }); tone('square', 520, 130, { peak: 0.08, time: 0.3, wet: 0.5 }); },
    gun: () => tone('square', 1250, 620, { peak: 0.03, time: 0.07 }),
    tick: () => tone('square', 480, 300, { peak: 0.04, time: 0.04 }),
    laser: () => { tone('sawtooth', 1900, 240, { peak: 0.12, time: 0.42, wet: 0.3 }); tone('sine', 90, 70, { peak: 0.3, time: 0.4 }); },
    chest: () => { hiss('bandpass', 700, 1700, { peak: 0.1, time: 0.16 }); run([0, 4, 7, 9, 12], 0.06, 0.12, 1); },
    unlock: () => { run([0, 2, 4, 5, 7, 9, 12, 14], 0.07, 0.15, 1.5); tone('sine', 70, 60, { peak: 0.4, time: 0.7 }); },
    node: () => { bell(7, 0, 0.18, 1.6); bell(11, 0.09, 0.12, 1.4); },
    valve: () => { hiss('highpass', 1800, 4200, { peak: 0.26, time: 1.1, attack: 0.05 }); tone('square', 130, 90, { peak: 0.09, time: 0.3 }); },
    gate: () => { tone('sine', 72, 44, { peak: 0.6, time: 0.9, attack: 0.06 }); hiss('lowpass', 500, 160, { peak: 0.3, time: 0.8, attack: 0.1 }); bell(2, 0.5, 0.1, 1); },
    phase: () => { tone('sawtooth', 60, 220, { peak: 0.2, time: 1.2, attack: 0.3, wet: 0.5 }); run([12, 9, 6, 3, 0], 0.1, 0.12, 1.2); },
    launch: () => { hiss('lowpass', 200, 1600, { peak: 0.5, time: 1.5, attack: 0.5 }); tone('sine', 60, 190, { peak: 0.4, time: 1.5, attack: 0.4 }); run([0, 2, 5, 7], 0.2, 0.1, 1.4); },
    beacon: () => {
      hiss('bandpass', 300, 4200, { peak: 0.12, time: 1.2, attack: 0.5, wet: 0.4 });
      tone('sine', 55, 50, { peak: 0.7, time: 1.6 });
      [[0, 2, 4], [2, 4, 7]].forEach((chord, i) => chord.forEach((s) => tone('sawtooth', note(s, 110), note(s, 110), { at: i * 1.4, peak: 0.05, attack: 0.25, time: 2.4, wet: 0.5 })));
      [5, 7, 9, 12, 9, 14].forEach((s, i) => bell(s, 0.3 + i * 0.4, 0.14, 1.7));
    },
    finale: () => {
      tone('sine', 48, 44, { peak: 0.8, time: 2.4 });
      hiss('bandpass', 300, 5200, { peak: 0.14, time: 1.6, attack: 0.7, wet: 0.4 });
      [[0, 2, 4], [3, 5, 7], [2, 4, 6], [0, 4, 7]].forEach((chord, i) => chord.forEach((s) => { tone('sawtooth', note(s, 110), note(s, 110), { at: i * 1.7, peak: 0.05, attack: 0.3, time: 2.6, wet: 0.5 }); tone('triangle', note(s, 220), note(s, 220), { at: i * 1.7, peak: 0.07, attack: 0.2, time: 2.4, wet: 0.5 }); }));
      [5, 7, 9, 10, 9, 7, 10, 12, 14, 12, 10, 14].forEach((s, i) => bell(s, 0.4 + i * 0.52, 0.14, 1.8));
    },
  };

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (out) out.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
      storeMute(muted);
      return muted;
    },
    mood(id) { sector = id; setMood(); },
    play(name) { if (!silent()) sounds[name]?.(); },
    /** Ein Silben-Piep, jede Figur hat ihre Tonhöhe */
    babble(pitch) { const f = pitch * 2 ** (SCALE[Math.floor(Math.random() * 5)] / 12); tone(pitch < 200 ? 'square' : 'triangle', f, f * (0.92 + Math.random() * 0.2), { peak: pitch < 200 ? 0.045 : 0.075, time: 0.07 }); },
    /** Läuft das Spiel, ist die Nacht etwas präsenter, und ab und zu klingt ein ferner Ton. */
    tick(playing) {
      if (silent()) return;
      if (playing !== wanted) { wanted = playing; setBed(); }
      if (playing && ctx.currentTime > nextBell) { nextBell = ctx.currentTime + 4 + Math.random() * 6; bell(Math.floor(Math.random() * 8), 0, 0.022, 3); }
    },
  };
}
