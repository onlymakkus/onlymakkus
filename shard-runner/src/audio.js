// Alle Töne und die Musik entstehen hier im Browser, es gibt keine Klangdateien.
import { read, save } from './store.js';

const BPM = 114, SIXTEENTH = 60 / BPM / 4;
// Dunkles D-Phrygisch, vier Takte. Zahlen sind Halbtöne über D, null ist Pause.
const BASS = [[0, null, 0, 12, 0, null, 0, 1, 0, null, 0, 12, 0, 3, null, 1], [0, null, 0, 12, 0, null, 0, 1, 0, null, 8, null, 7, null, 3, 1], [-4, null, -4, 8, -4, null, -4, 3, -4, null, -4, 8, -4, 0, null, 3], [-2, null, -2, 10, -2, null, 1, null, 1, null, 1, 13, 3, null, 1, null]];
const LEAD = [[12, null, null, 15, null, null, 13, null, null, null, 12, null, null, null, 8, null], [], [12, null, null, 15, null, null, 19, null, null, null, 20, null, 19, null, 15, null], []];
const PAD = [[0, 7, 15], [0, 8, 15], [-4, 3, 12], [-2, 5, 13]];
const hz = (semi) => 73.42 * 2 ** (semi / 12);

export class Sound {
  constructor() { this.muted = read('stumm') === '1'; this.ctx = null; this.level = 0; this.pulse = 0; }

  /** Erst nach einer Eingabe erlaubt, daher beim ersten Klick oder Tastendruck aufrufen */
  unlock() {
    if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; this.#build(new AC()); }
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
  }
  toggle() { this.muted = !this.muted; save('stumm', this.muted ? '1' : '0'); if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.03); }
  sleep() { this.ctx?.suspend().catch(() => {}); }

  #build(ctx) {
    this.ctx = ctx;
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -15; press.ratio.value = 5; press.attack.value = 0.004; press.release.value = 0.16;
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.85;
    // Zeitlupe dämpft alles über diesen Filter
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000;
    this.tone.connect(this.master).connect(press).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    // Hall: ein ausklingendes Rauschen genügt für die große Halle
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.9, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; }
    this.hall = ctx.createConvolver(); this.hall.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.34; this.hall.connect(wet).connect(this.tone);
    this.fx = ctx.createGain(); this.fx.connect(this.tone);
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(this.tone);
    this.duck = ctx.createGain(); this.duck.connect(this.music); // Bass und Fläche weichen der Bassdrum aus
    this.step = 0; this.when = 0;
  }

  // ---------- Bausteine ----------
  #tone(freq, len, { type = 'sine', level = 0.2, to = freq, at = 0, hall = 0, attack = 0.004, cut = 0, q = 1, cutTo = cut, out = this.fx, detune = 0 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = Math.max(c.currentTime, at || c.currentTime), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(freq, t); if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0006, t + len);
    let end = o;
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut, t); if (cutTo !== cut) f.frequency.exponentialRampToValueAtTime(cutTo, t + len); o.connect(f); end = f; }
    end.connect(g).connect(out); if (hall) { const h = c.createGain(); h.gain.value = hall; g.connect(h).connect(this.hall); o.onended = () => { g.disconnect(); h.disconnect(); }; } else o.onended = () => g.disconnect();
    o.start(t); o.stop(t + len + 0.03);
  }
  #hiss(len, { from = 1000, peak = from, to = from, level = 0.3, q = 1, type = 'bandpass', rise = 0.2, hall = 0, at = 0, out = this.fx } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = Math.max(c.currentTime, at || c.currentTime), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(peak, t + len * rise); f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0006, t); g.gain.exponentialRampToValueAtTime(level, t + len * rise); g.gain.exponentialRampToValueAtTime(0.0006, t + len);
    s.connect(f).connect(g).connect(out); if (hall) { const h = c.createGain(); h.gain.value = hall; g.connect(h).connect(this.hall); s.onended = () => { g.disconnect(); h.disconnect(); }; } else s.onended = () => g.disconnect();
    s.start(t, Math.random() * 1.5); s.stop(t + len + 0.02);
  }

  // ---------- Kampf ----------
  swing(stage) { this.#hiss(stage === 2 ? 0.34 : 0.22, { from: 260, peak: stage === 2 ? 1500 : 1050 + stage * 250, to: 240, level: stage === 2 ? 0.5 : 0.36, q: 1.3, rise: 0.4 }); this.#tone(stage === 2 ? 170 : 240, 0.2, { type: 'triangle', to: 90, level: 0.07 }); }
  hit(heavy, counter, dull) {
    this.#tone(heavy ? 120 : 165, heavy ? 0.3 : 0.16, { type: 'triangle', to: 38, level: heavy ? 0.6 : 0.36 });
    this.#hiss(heavy ? 0.26 : 0.12, { from: 3800, peak: 2600, to: 260, level: heavy ? 0.6 : 0.34, q: 0.6, rise: 0.02, hall: heavy ? 0.5 : 0.12 });
    if (!dull) for (const [f, l] of [[1870, 0.05], [2950, 0.035]]) this.#tone(f * (0.96 + Math.random() * 0.08), 0.14, { level: l });
    if (counter) { this.#tone(55, 0.7, { to: 30, level: 0.55, hall: 0.3 }); this.#hiss(0.6, { from: 6000, peak: 5000, to: 400, level: 0.25, rise: 0.02, hall: 0.6 }); }
  }
  /** Metallisches „Klang!“: unharmonische Teiltöne wie bei einer Glocke */
  clang(melee) {
    const f = 760 * (0.98 + Math.random() * 0.05), k = melee ? 1 : 0.55;
    for (const [r, l, d] of [[1, 0.2, 0.9], [2.76, 0.16, 0.6], [5.4, 0.1, 0.38], [8.93, 0.06, 0.2], [1.51, 0.08, 0.7]]) this.#tone(f * r, d * (melee ? 1 : 0.55), { level: l * k, hall: 0.8, attack: 0.001 });
    this.#hiss(0.07, { from: 7000, to: 3500, level: 0.5 * k, q: 0.5, rise: 0.02, type: 'highpass' });
    if (melee) this.#tone(140, 0.24, { type: 'triangle', to: 50, level: 0.45 });
  }
  dash() { this.#hiss(0.3, { from: 700, peak: 5200, to: 900, level: 0.32, q: 1.6, rise: 0.16 }); this.#tone(420, 0.24, { type: 'sawtooth', to: 110, level: 0.07, cut: 1800 }); }
  perfect() { this.#tone(1320, 1, { to: 1980, level: 0.12, hall: 1, attack: 0.02 }); this.#tone(660, 0.9, { to: 330, level: 0.16, hall: 0.6 }); this.#hiss(0.7, { from: 9000, peak: 5000, to: 500, level: 0.2, rise: 0.1, hall: 0.8 }); if (this.ctx) { const t = this.ctx.currentTime, f = this.tone.frequency; f.cancelScheduledValues(t); f.setValueAtTime(18000, t); f.exponentialRampToValueAtTime(650, t + 0.08); f.setValueAtTime(650, t + 0.36); f.exponentialRampToValueAtTime(18000, t + 0.75); } }
  guard() { this.#hiss(0.1, { from: 2400, to: 1200, level: 0.12, q: 3 }); }
  lance() { this.#tone(1500, 0.26, { type: 'sawtooth', to: 190, level: 0.15, cut: 5000, hall: 0.4 }); this.#hiss(0.2, { from: 5000, to: 700, level: 0.26, rise: 0.05 }); }
  hurt() { this.#tone(95, 0.36, { type: 'square', to: 36, level: 0.3, cut: 900 }); this.#hiss(0.24, { from: 1600, to: 200, level: 0.5, q: 0.7, rise: 0.03 }); }
  empty() { this.#tone(150, 0.09, { type: 'square', level: 0.06, cut: 700 }); }
  slam(power = 1) { this.#tone(78, 0.55, { to: 27, level: 0.75 * Math.min(1.2, power), hall: 0.3 }); this.#hiss(0.42, { from: 900, peak: 600, to: 90, level: 0.55 * power, q: 0.5, rise: 0.03, hall: 0.4 }); }
  charge(power = 1) { this.#tone(90, 0.85, { type: 'sawtooth', to: 380, level: 0.12 * power, cut: 300, cutTo: 3200, q: 6, attack: 0.3, hall: 0.3 }); }
  shot(power = 1) { this.#tone(880, 0.13, { type: 'square', to: 240, level: 0.07 * power, cut: 3400 }); }
  ring(power = 1) { this.#tone(520, 0.36, { type: 'triangle', to: 200, level: 0.17 * power, hall: 0.4 }); this.#hiss(0.2, { from: 3000, to: 900, level: 0.12 * power, rise: 0.05 }); }
  beam() { this.#tone(110, 2.2, { type: 'sawtooth', to: 86, level: 0.12, cut: 1700, cutTo: 500, q: 5 }); this.#tone(113, 2.2, { type: 'sawtooth', to: 88, level: 0.12, cut: 1300, cutTo: 400, q: 5 }); this.#hiss(0.5, { from: 4000, to: 700, level: 0.35, rise: 0.03, hall: 0.4 }); }
  crouch() { this.#tone(130, 0.5, { type: 'sawtooth', to: 60, level: 0.12, cut: 500 }); }
  down() { this.#tone(420, 1.1, { type: 'triangle', to: 70, level: 0.16, hall: 0.4 }); }
  stagger() { this.slam(1); for (let i = 0; i < 6; i++) this.#tone(900 + Math.random() * 2600, 0.24, { level: 0.05, hall: 0.6, at: this.ctx?.currentTime + i * 0.045 }); this.down(); }
  /** Warn-Horn vor dem Phasenwechsel */
  horn(phase = 1) {
    if (!this.ctx) return;
    const f = 58 * (1 + phase * 0.06), t = this.ctx.currentTime;
    for (const [r, d] of [[1, -9], [1, 8], [2, 5], [3, -4], [1.5, 0]]) this.#tone(f * r * 0.94, 2.1, { type: 'sawtooth', to: f * r, level: r === 1 ? 0.24 : 0.11, attack: 0.16, cut: 260, cutTo: 1300, q: 2, detune: d, hall: 0.7 });
    for (let i = 0; i < 2; i++) this.#tone(f * 1.26, 0.5, { type: 'sawtooth', level: 0.16, attack: 0.05, cut: 900, hall: 0.8, at: t + 1.15 + i * 0.42 });
  }
  win() { [0, 7, 12, 15, 19, 24].forEach((s, i) => { const t = this.ctx?.currentTime + 0.5 + i * 0.13; this.#tone(hz(s + 12), i === 5 ? 2.6 : 0.7, { type: 'triangle', level: 0.16, at: t, hall: 0.8 }); this.#tone(hz(s), i === 5 ? 2.6 : 0.7, { type: 'sawtooth', level: 0.06, at: t, cut: 1400 }); }); }
  shatter() { this.slam(1.2); for (let i = 0; i < 16; i++) this.#tone(1400 + Math.random() * 4200, 0.3 + Math.random() * 0.5, { level: 0.045, hall: 1, at: this.ctx?.currentTime + Math.random() * 0.6, attack: 0.001 }); this.#hiss(1.5, { from: 7000, peak: 4500, to: 200, level: 0.5, q: 0.5, rise: 0.02, hall: 0.9 }); }
  lose() { this.#tone(hz(0), 2.6, { type: 'sawtooth', to: hz(-12), level: 0.2, cut: 1100, cutTo: 120, hall: 0.6 }); this.#tone(hz(1), 2.6, { type: 'sawtooth', to: hz(-11), level: 0.14, cut: 900, cutTo: 120 }); }
  click() { this.#tone(520, 0.07, { type: 'triangle', level: 0.1 }); }

  // ---------- Musik ----------
  /** Einmal je Bild. mood: 0 aus, 1 Menü, 2 Kampf, 3 und 4 spätere Phasen */
  play(mood) {
    const { ctx } = this; if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (mood !== this.mood) { this.mood = mood; this.music.gain.setTargetAtTime([0, 0.5, 0.62, 0.7, 0.76][mood], t, mood ? 0.35 : 0.12); }
    if (this.when < t - 0.3) this.when = t + 0.05; // nach einer Pause neu einsetzen statt nachholen
    while (this.when < t + 0.12) { this.#beat(this.step, this.when, mood); this.step = (this.step + 1) % 64; this.when += SIXTEENTH; }
    const phase = ((t - this.when) / SIXTEENTH + this.step) / 4; this.pulse = mood > 1 ? (1 - (phase - Math.floor(phase))) ** 3 : 0;
  }
  #beat(step, at, mood) {
    if (!mood) return;
    const bar = step >> 4, i = step % 16, out = this.duck, busy = mood > 1;
    if (i === 0) for (const s of PAD[bar]) for (const d of [-7, 6]) this.#tone(hz(s + 12), SIXTEENTH * 17, { type: 'sawtooth', level: 0.022, attack: 0.4, cut: busy ? 700 : 480, cutTo: 260, at, out, detune: d, hall: 0.4 });
    const b = BASS[bar][i];
    if (b !== null && (busy || i % 4 === 0)) this.#tone(hz(b - 12), SIXTEENTH * (busy ? 1.5 : 3.5), { type: 'sawtooth', level: busy ? 0.2 : 0.1, cut: busy ? 420 + mood * 230 + (i % 8 === 0 ? 500 : 0) : 260, cutTo: 110, q: 5, at, out });
    if (!busy) return;
    if (i % 4 === 0) {
      this.#tone(135, 0.22, { to: 40, level: 0.42, at, out: this.music });
      const g = this.duck.gain; g.setValueAtTime(0.35, at); g.linearRampToValueAtTime(1, at + SIXTEENTH * 2.6);
    }
    if (i % 8 === 4) this.#hiss(0.17, { from: 1900, to: 900, level: 0.13, q: 0.7, rise: 0.03, at, out: this.music, hall: 0.3 });
    if (mood > 2 ? i % 2 === 0 : i % 4 === 2) this.#hiss(0.045, { from: 9000, type: 'highpass', level: i % 4 === 2 ? 0.075 : 0.04, rise: 0.05, at, out: this.music });
    const l = LEAD[bar][i];
    if (mood > 2 && l != null) this.#tone(hz(l + 12), SIXTEENTH * 3, { type: 'square', level: mood > 3 ? 0.05 : 0.036, cut: 2300, cutTo: 700, q: 3, at, out, hall: 0.6 });
  }
}
