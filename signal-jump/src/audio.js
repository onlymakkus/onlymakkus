// Alle Töne entstehen hier im Browser, es gibt keine Klangdateien.
import { read, write } from './ghost.js';
const MUTE = 'om_signal_stumm', LEVEL = 0.8;

export class Sound {
  constructor() { this.muted = read(MUTE) === '1'; this.ctx = null; }

  /** Erst nach einer Eingabe erlaubt, daher beim ersten Klick oder Tastendruck aufrufen */
  unlock() {
    if (!this.ctx) this.#build();
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
  }
  toggle() {
    this.muted = !this.muted; write(MUTE, this.muted ? '1' : '0');
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : LEVEL, this.ctx.currentTime, 0.03);
  }
  sleep() { this.ctx?.suspend().catch(() => {}); }

  #build() {
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -14; press.ratio.value = 5;
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : LEVEL;
    this.master.connect(press).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    // Kurzer Raum hinter Pads, Toren und dem Zielakkord
    const room = ctx.createConvolver(), ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    room.buffer = ir;
    this.echo = this.#gain(0.22, room); room.connect(this.master);

    // Fahrtwind und eine leise, tiefe Fläche
    const s = ctx.createBufferSource(); this.windF = this.#filter('bandpass', 600, 0.7); this.windG = this.#gain(0);
    s.buffer = this.noise; s.loop = true; s.connect(this.windF).connect(this.windG); s.start();
    this.bed = this.#gain(0); const low = this.#filter('lowpass', 240, 1); low.connect(this.bed);
    for (const [f, t] of [[55, 'sawtooth'], [55.3, 'sawtooth'], [82.5, 'triangle'], [110.2, 'triangle']]) { const o = ctx.createOscillator(); o.type = t; o.frequency.value = f; o.connect(low); o.start(); }
  }
  #gain(v, to = this.master) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
  #filter(type, f, q) { const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }

  /** Einmal je Bild: Wind folgt dem Tempo */
  drive(speed, on) {
    if (this.ctx?.state !== 'running') return;
    const t = this.ctx.currentTime, k = on ? Math.min(1, speed / 32) : 0;
    this.windF.frequency.setTargetAtTime(400 + k * 1700, t, 0.08);
    this.windG.gain.setTargetAtTime(k * k * 0.2, t, 0.08);
    this.bed.gain.setTargetAtTime(on ? 0.05 : 0.03, t, 0.6);
  }

  #tone(freq, length, { type = 'triangle', level = 0.25, at = 0, to = freq, bend = length, wet = false } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.#gain(0);
    if (wet) g.connect(this.echo);
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + bend);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    o.connect(g); o.start(t); o.stop(t + length + 0.02); o.onended = () => g.disconnect();
  }
  #air(length, from, peak, to, level, q = 1.3) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.#filter('bandpass', from, q), g = this.#gain(0);
    s.buffer = this.noise;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(peak, t + length * 0.2); f.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    s.connect(f).connect(g); s.start(t, Math.random()); s.stop(t + length); s.onended = () => g.disconnect();
  }

  jump() { this.#tone(230, 0.13, { type: 'square', level: 0.075, to: 470, bend: 0.07 }); this.#tone(300, 0.16, { level: 0.22, to: 620, bend: 0.08 }); this.#air(0.09, 1800, 3000, 900, 0.1); }
  double() { this.#tone(480, 0.12, { level: 0.2, to: 900, bend: 0.06 }); this.#tone(720, 0.2, { level: 0.16, to: 1350, bend: 0.08, at: 0.045, wet: true }); this.#air(0.16, 2400, 5200, 1600, 0.13); }
  dash() { this.#air(0.42, 700, 6200, 420, 0.75, 0.9); this.#tone(190, 0.24, { type: 'sawtooth', level: 0.17, to: 52 }); this.#tone(1500, 0.14, { type: 'square', level: 0.035, to: 320 }); }
  land(power) { this.#tone(120, 0.11, { type: 'sine', level: 0.16 + power * 0.3, to: 46 }); this.#air(0.07, 900, 700, 300, 0.06 + power * 0.16); }
  // Federndes "Boing": Ton schwingt hoch und eiert, darüber rauscht Luft
  pad() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), wob = this.ctx.createOscillator(), depth = this.ctx.createGain(), g = this.#gain(0);
    g.connect(this.echo); o.type = 'triangle';
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(560, t + 0.3);
    wob.frequency.setValueAtTime(26, t); wob.frequency.linearRampToValueAtTime(12, t + 0.5);
    depth.gain.setValueAtTime(95, t); depth.gain.exponentialRampToValueAtTime(1, t + 0.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.62);
    wob.connect(depth).connect(o.frequency); o.connect(g); o.start(t); wob.start(t); o.stop(t + 0.65); wob.stop(t + 0.65); o.onended = () => g.disconnect();
    this.#air(0.7, 400, 4200, 900, 0.32);
  }
  ring() { [880, 1320, 1760].forEach((f, i) => this.#tone(f, 0.22, { type: 'sine', level: 0.15, at: i * 0.035, wet: true })); }
  crack() { this.#tone(1900, 0.03, { type: 'square', level: 0.05 }); this.#tone(1300, 0.04, { type: 'square', level: 0.045, at: 0.05 }); }
  shatter() { this.#air(0.3, 5200, 3600, 700, 0.18, 0.8); for (let i = 0; i < 4; i++) this.#tone(2100 + Math.random() * 2400, 0.12, { type: 'sine', level: 0.045, at: i * 0.03 }); }
  gate() { this.#tone(2400, 0.025, { type: 'square', level: 0.05 }); this.#tone(784, 0.2, { type: 'sine', level: 0.14, wet: true }); this.#tone(1175, 0.3, { type: 'sine', level: 0.12, at: 0.06, wet: true }); }
  die(laser) { this.#tone(laser ? 900 : 260, 0.28, { type: 'sawtooth', level: 0.13, to: 45 }); this.#air(0.25, 3000, 1500, 200, laser ? 0.4 : 0.16); }
  spawn() { this.#tone(330, 0.12, { type: 'sine', level: 0.12, to: 660 }); }
  finish(record) {
    const chord = record ? [130.8, 261.6, 392, 523.3, 659.3, 987.8] : [130.8, 261.6, 392, 523.3, 659.3];
    chord.forEach((f, i) => { this.#tone(f, 2.1, { level: 0.17, at: i * 0.05, wet: true }); this.#tone(f * 1.004, 1.5, { type: 'sawtooth', level: 0.032, at: i * 0.05 }); });
    if (record) [1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.#tone(f, 0.5, { type: 'sine', level: 0.1, at: 0.4 + i * 0.09, wet: true }));
    this.#air(1.1, 300, 5000, 500, 0.3);
  }
  click() { this.#tone(640, 0.06, { level: 0.08 }); }
}
