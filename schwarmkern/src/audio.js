// Musik und Geräusche entstehen live über Web Audio, es wird keine Datei geladen.
const KEY = 'schwarmkern:muted'; // wie im alten Spiel
const BPM = 112, STEP = 60 / BPM / 4;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// Vier Takte a-Moll: Grundton des Basses und Akkord der Fläche
const BARS = [{ bass: 33, pad: [57, 60, 64, 71] }, { bass: 29, pad: [53, 57, 60, 67] }, { bass: 36, pad: [55, 60, 64, 67] }, { bass: 31, pad: [55, 59, 62, 69] }];
const BASS = [0, 0, 12, 0, 0, 7, 0, 12, 0, 0, 12, 0, 10, 0, 7, 12];
const ARP = [0, 2, 1, 3, 2, 0, 3, 1];

export function createSound() {
  let ctx, out, sfx, music, echo, noise, timer;
  let muted = false, step = 0, next = 0, heat = 0, playing = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* privater Modus */ }
  const lastAt = {};

  function setup() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC({ latencyHint: 'interactive' });
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.7;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -16; limit.ratio.value = 7;
    out.connect(limit).connect(ctx.destination);
    sfx = ctx.createGain(); sfx.connect(out);
    music = ctx.createGain(); music.gain.value = 0; music.connect(out);
    echo = ctx.createGain();
    const d = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter();
    d.delayTime.value = STEP * 3; back.gain.value = 0.42; soft.type = 'lowpass'; soft.frequency.value = 2100;
    echo.connect(d).connect(soft).connect(back).connect(d);
    soft.connect(music);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  // Browser erlauben Ton erst nach einer Eingabe.
  const unlock = () => {
    if (!ctx) setup();
    if (ctx && ctx.state !== 'running' && !document.hidden) ctx.resume();
  };
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, unlock);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  const ready = () => ctx && !muted && ctx.state === 'running';
  /** Drosselt gleiche Geräusche, damit ein Massensterben nicht dröhnt. */
  const rare = (name, gap) => {
    if (!ready() || ctx.currentTime - (lastAt[name] ?? -9) < gap) return false;
    lastAt[name] = ctx.currentTime;
    return true;
  };
  function env(node, { t, peak, attack = 0.004, time, to = sfx, wet = 0 }) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    node.connect(g).connect(to);
    if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(echo); }
  }
  function tone(type, f0, f1, o) {
    const t = o.t ?? ctx.currentTime + (o.at || 0), n = ctx.createOscillator();
    n.type = type;
    n.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) n.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + o.time * 0.8);
    if (o.detune) n.detune.value = o.detune;
    let last = n;
    if (o.cut) {
      last = ctx.createBiquadFilter();
      last.type = 'lowpass'; last.Q.value = o.q || 1;
      last.frequency.setValueAtTime(o.cut, t);
      last.frequency.exponentialRampToValueAtTime(o.cutTo || o.cut, t + o.time);
      n.connect(last);
    }
    env(last, { ...o, t });
    n.start(t); n.stop(t + o.time + 0.03);
  }
  function hiss(type, f0, f1, o) {
    const t = o.t ?? ctx.currentTime + (o.at || 0), n = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    n.buffer = noise; n.loop = true;
    f.type = type; f.Q.value = o.q || 0.9;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + o.time);
    env(n.connect(f), { ...o, t });
    n.start(t, Math.random() * 0.8); n.stop(t + o.time + 0.03);
  }

  // ---------- Musik ----------
  function play(t) {
    const s = step % 16, bar = BARS[Math.floor(step / 16) % 4], to = music, long = Math.floor(step / 64);
    if (s === 0) for (const n of bar.pad) for (const d of [-7, 7]) tone('sawtooth', hz(n), hz(n), { t, peak: 0.018, attack: 0.5, time: STEP * 17, cut: 500 + heat * 700, cutTo: 900 + heat * 1100, detune: d, to });
    tone('sawtooth', hz(bar.bass + BASS[s]), hz(bar.bass + BASS[s]), { t, peak: s % 4 ? 0.1 : 0.14, time: STEP * 0.95, cut: 260 + heat * 900 + (s % 4 ? 0 : 260), cutTo: 110, q: 7, to });
    if (s % 4 === 0) { tone('sine', 128, 41, { t, peak: 0.5, time: 0.26, to }); hiss('highpass', 3000, 5000, { t, peak: 0.02, time: 0.02, to }); }
    if (heat > 0.12 && s % 4 === 2) hiss('highpass', 7600, 8600, { t, peak: 0.055, time: 0.07, to });
    if (heat > 0.3 && s % 2 === 1) hiss('highpass', 9500, 10500, { t, peak: 0.022, time: 0.03, to });
    if (heat > 0.2 && (s === 4 || s === 12)) { hiss('bandpass', 1900, 1300, { t, peak: 0.15, time: 0.17, to, wet: 0.2 }); tone('triangle', 210, 150, { t, peak: 0.1, time: 0.1, to }); }
    if ((long % 2 || heat > 0.55) && s % 2 === 0) { const n = bar.pad[ARP[(step / 2) % 8]] + 12; tone('square', hz(n), hz(n), { t, peak: 0.02, time: 0.15, cut: 1500 + heat * 1500, to, wet: 0.7 }); }
    if (heat >= 1 && s % 8 === 6) tone('sawtooth', hz(bar.bass + 25), hz(bar.bass + 24), { t, peak: 0.045, time: 0.3, cut: 1700, cutTo: 400, to, wet: 0.5 });
  }
  function schedule() {
    if (!ready() || !playing) return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.06;
    while (next < ctx.currentTime + 0.32) { play(next); next += STEP; step++; }
  }

  const api = {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* privater Modus */ }
      if (ctx) out.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.03);
      return muted;
    },
    /** level 0..1: je mehr los ist, desto mehr Spuren laufen mit */
    heat(level) { heat = level; },
    music(on, soft = false) {
      unlock();
      if (!ctx) return;
      if (on && !playing) { step = 0; next = 0; }
      playing = on;
      music.gain.setTargetAtTime(on ? (soft ? 0.22 : 0.62) : 0, ctx.currentTime, 0.18);
      timer ??= setInterval(schedule, 60);
    },
    shoot(big) { if (big) { if (rare('sun', 0.12)) { tone('sine', 210, 60, { peak: 0.2, time: 0.28 }); hiss('lowpass', 1800, 300, { peak: 0.08, time: 0.24 }); } } else if (rare('shoot', 0.06)) { tone('sawtooth', 520, 110, { peak: 0.075, time: 0.12, cut: 2600, cutTo: 400 }); hiss('bandpass', 2600, 700, { peak: 0.045, time: 0.1 }); } },
    squish() { if (rare('squish', 0.05)) { hiss('lowpass', 900 + Math.random() * 500, 160, { peak: 0.13, time: 0.13 }); tone('sine', 170 + Math.random() * 60, 55, { peak: 0.09, time: 0.1 }); } },
    gulp() { if (rare('gulp', 0.05)) tone('sine', 170, 420 + Math.random() * 140, { peak: 0.07, time: 0.1 }); },
    grind() { if (rare('grind', 0.08)) hiss('bandpass', 3400, 1800, { peak: 0.05, time: 0.09, q: 3 }); },
    pickup(tier) { if (rare('pickup', 0.045)) { const n = 81 + [0, 3, 7, 10, 12][Math.floor(Math.random() * 5)] + tier * 5; tone('sine', hz(n), hz(n), { peak: 0.045, time: 0.18, wet: 0.35 }); tone('triangle', hz(n + 12), hz(n + 12), { peak: 0.014, time: 0.1 }); } },
    zap() { if (rare('zap', 0.1)) { hiss('bandpass', 5200, 1400, { peak: 0.13, time: 0.18, q: 2 }); tone('sawtooth', 1500, 180, { peak: 0.05, time: 0.15 }); } },
    shard() { if (rare('shard', 0.09)) tone('triangle', 1500, 620, { peak: 0.03, time: 0.08 }); },
    rail(big) { if (rare('rail', 0.2)) { tone('sawtooth', big ? 1600 : 2300, 70, { peak: 0.15, time: big ? 0.5 : 0.3, cut: 5200, cutTo: 300 }); hiss('bandpass', 7000, 500, { peak: big ? 0.24 : 0.14, time: 0.3 }); if (big) tone('sine', 90, 28, { peak: 0.4, time: 0.6 }); } },
    block() { if (rare('block', 0.09)) tone('square', 1900, 1300, { peak: 0.022, time: 0.06, cut: 4200 }); },
    freeze() { if (rare('freeze', 0.4)) { hiss('highpass', 8500, 4000, { peak: 0.09, time: 0.45, wet: 0.4 }); [88, 95, 100].forEach((n, i) => tone('sine', hz(n), hz(n), { at: i * 0.03, peak: 0.03, time: 0.5, wet: 0.5 })); } },
    overdrive() { if (rare('over2', 0.3)) { tone('sawtooth', 110, 660, { peak: 0.13, time: 0.45, cut: 900, cutTo: 5000, q: 4 }); hiss('bandpass', 500, 4200, { peak: 0.12, time: 0.45 }); } },
    stasis() { if (rare('stasis', 0.3)) { for (const d of [-14, 0, 14]) tone('sine', 520, 130, { peak: 0.09, attack: 0.03, time: 1.3, detune: d, wet: 0.5 }); hiss('lowpass', 2400, 200, { peak: 0.1, time: 1 }); } },
    aim() { if (rare('aim', 0.35)) tone('sine', 640, 1240, { peak: 0.045, attack: 0.3, time: 1 }); },
    fuse() { if (rare('fuse', 0.2)) for (let i = 0; i < 5; i++) tone('square', 1050 + i * 130, 1050 + i * 130, { at: [0, 0.2, 0.36, 0.48, 0.57][i], peak: 0.045, time: 0.06, cut: 3200 }); },
    coin() { if (rare('coin', 0.06)) [86, 93].forEach((n, i) => tone('triangle', hz(n), hz(n), { at: i * 0.06, peak: 0.075, time: 0.28, wet: 0.4 })); },
    elite() { if (rare('elite', 0.3)) [64, 71, 76].forEach((n, i) => tone('sawtooth', hz(n), hz(n), { at: 0.08 + i * 0.05, peak: 0.05, time: 0.4, cut: 2400, wet: 0.4 })); },
    cleared() { if (rare('clear', 1)) [64, 69, 76].forEach((n, i) => tone('triangle', hz(n), hz(n), { at: i * 0.09, peak: 0.055, time: 0.5, wet: 0.5 })); },
    boom(size) { if (rare('boom', 0.09)) { tone('sine', 120, 30, { peak: 0.26 + size * 0.3, time: 0.35 + size * 0.5 }); hiss('lowpass', 1500, 90, { peak: 0.18 + size * 0.22, time: 0.35 + size * 0.7 }); } },
    emp() { if (rare('emp', 0.3)) { tone('sawtooth', 70, 900, { peak: 0.14, time: 0.22, cut: 3000 }); tone('sine', 70, 26, { at: 0.16, peak: 0.6, time: 1.1 }); hiss('bandpass', 6000, 300, { at: 0.16, peak: 0.22, time: 0.8 }); } },
    brood() { if (rare('brood', 0.25)) { hiss('lowpass', 380, 900, { peak: 0.12, time: 0.25 }); tone('sawtooth', 75, 130, { peak: 0.06, time: 0.24, cut: 500 }); } },
    foeShot() { if (rare('foe', 0.1)) tone('square', 330, 90, { peak: 0.06, time: 0.22, cut: 1300, cutTo: 300 }); },
    telegraph() { if (rare('tele', 0.3)) for (let i = 0; i < 3; i++) tone('square', 880, 880, { at: i * 0.14, peak: 0.05, time: 0.08, cut: 2400 }); },
    dash() { if (rare('dash', 0.2)) hiss('bandpass', 400, 2800, { peak: 0.24, time: 0.45 }); },
    hurt(contact) { if (rare('hurt', contact ? 0.28 : 0.1)) { tone('sawtooth', 190, 60, { peak: contact ? 0.09 : 0.2, time: 0.18, cut: 900 }); hiss('lowpass', 700, 150, { peak: 0.1, time: 0.12 }); } },
    shieldBreak() { if (rare('shield', 0.3)) { hiss('highpass', 5000, 2200, { peak: 0.13, time: 0.35 }); tone('triangle', 1300, 260, { peak: 0.1, time: 0.3 }); } },
    siren() { if (rare('siren', 1)) for (let i = 0; i < 3; i++) for (const d of [-9, 9]) { tone('sawtooth', 300, 620, { at: i * 0.72, peak: 0.08, attack: 0.08, time: 0.42, cut: 1500, detune: d }); tone('sawtooth', 620, 300, { at: i * 0.72 + 0.36, peak: 0.08, attack: 0.04, time: 0.4, cut: 1500, detune: d }); } },
    roar(queen) { if (rare('roar', 1)) { for (const d of [-20, 0, 17]) tone('sawtooth', queen ? 92 : 130, queen ? 30 : 46, { peak: 0.17, attack: 0.08, time: 1.3, cut: 700, cutTo: 160, detune: d }); hiss('lowpass', 900, 120, { peak: 0.22, attack: 0.05, time: 1.1 }); } },
    wave() { if (rare('wave', 0.5)) [57, 64, 69].forEach((n, i) => tone('triangle', hz(n), hz(n), { at: i * 0.07, peak: 0.07, time: 0.4, wet: 0.4 })); },
    levelUp() { if (rare('level', 0.2)) [69, 72, 76, 81, 84].forEach((n, i) => tone('triangle', hz(n), hz(n), { at: i * 0.055, peak: 0.1, time: 0.5, wet: 0.5 })); },
    choose() { if (rare('choose', 0.05)) { tone('triangle', 520, 1040, { peak: 0.12, time: 0.2, wet: 0.3 }); hiss('highpass', 4000, 9000, { peak: 0.03, time: 0.2 }); } },
    fanfare() { if (rare('fan', 1)) [57, 64, 69, 73, 76].forEach((n, i) => tone('sawtooth', hz(n), hz(n), { at: 0.25 + i * 0.09, peak: 0.07, time: 0.9, cut: 2200, cutTo: 500, wet: 0.4 })); },
    gameOver() { if (rare('over', 1)) { tone('sine', 110, 24, { peak: 0.6, time: 1.6 }); hiss('lowpass', 2200, 60, { peak: 0.36, time: 1.6 }); [69, 65, 62, 57].forEach((n, i) => tone('sawtooth', hz(n), hz(n - 1), { at: 0.3 + i * 0.2, peak: 0.06, time: 0.6, cut: 900, wet: 0.5 })); } },
  };
  return api;
}
