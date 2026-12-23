// Alle Töne entstehen hier im Browser, es gibt keine Klangdateien.
const MUTE = 'om_drift_stumm';

export class Sound {
  constructor() {
    this.muted = read(MUTE) === '1';
    this.ctx = null;
  }

  /** Erst nach einer Eingabe erlaubt, daher beim ersten Klick oder Tastendruck aufrufen. */
  unlock() {
    if (!this.ctx) this.#build();
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
  }

  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem(MUTE, this.muted ? '1' : '0'); } catch { /* gesperrt */ }
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
    return this.muted;
  }

  sleep() { this.ctx?.suspend().catch(() => {}); }

  #build() {
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -14; press.ratio.value = 5;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(press).connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    // Funken: seltene, harte Knackser statt gleichmäßigem Rauschen
    this.crackle = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const c = this.crackle.getChannelData(0);
    for (let i = 0, e = 0; i < c.length; i++) { if (Math.random() < 0.0045) e = 0.4 + Math.random() * 0.6; c[i] = (Math.random() * 2 - 1) * e; e *= 0.985; }

    // Triebwerk: zwei verstimmte Sägezähne, ein tiefer Sinus, dazu Fahrtwind
    this.engine = this.#gain(0);
    this.filter = this.#filter('lowpass', 300, 3.5);
    this.filter.connect(this.engine);
    this.voices = [['sawtooth', 1, 0.2], ['sawtooth', 1.007, 0.2], ['square', 0.5, 0.1], ['sine', 0.5, 0.5], ['triangle', 3.01, 0.07]].map(([type, ratio, level]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; g.gain.value = level; o.frequency.value = 50 * ratio;
      o.connect(g).connect(this.filter); o.start();
      return { o, ratio };
    });
    this.wind = this.#loop(this.noise, 'bandpass', 900, 0.6);
    this.scrape = this.#loop(this.crackle, 'highpass', 2100, 0.8);
    this.grind = this.#loop(this.noise, 'bandpass', 3400, 2.5);
    this.slide = this.#loop(this.noise, 'bandpass', 700, 5);
  }

  #gain(value, to = this.master) { const g = this.ctx.createGain(); g.gain.value = value; g.connect(to); return g; }
  #filter(type, freq, q) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; }
  #loop(buffer, type, freq, q) {
    const s = this.ctx.createBufferSource(), f = this.#filter(type, freq, q), g = this.#gain(0);
    s.buffer = buffer; s.loop = true; s.connect(f).connect(g); s.start();
    return { f, g };
  }

  /** Einmal je Bild: Triebwerk, Wind, Reifenersatz und Funken folgen der Fahrt. */
  drive(racer, on) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, v = on ? racer.speed / 92 : 0, boost = racer.boost > 0 && on ? 1 : 0;
    const set = (param, value, lag = 0.06) => param.setTargetAtTime(value, t, lag);
    const pitch = 46 + v * 92 + boost * 16;
    for (const { o, ratio } of this.voices) set(o.frequency, pitch * ratio);
    set(this.filter.frequency, 240 + v * v * 1500 + boost * 1300);
    set(this.engine.gain, on ? 0.15 + v * 0.1 : 0, 0.1);
    set(this.wind.f.frequency, 500 + v * 1300);
    set(this.wind.g.gain, v * v * 0.07);
    set(this.scrape.g.gain, on ? racer.scrape * 0.5 : 0, 0.02);
    set(this.grind.g.gain, on ? racer.scrape * 0.045 : 0, 0.02);
    const slide = on && racer.drifting ? Math.min(1, Math.abs(racer.slip) * 3) : 0;
    set(this.slide.f.frequency, 600 + racer.energy * 1500);
    set(this.slide.g.gain, slide * 0.17, 0.05);
  }

  #tone(freq, length, { type = 'triangle', level = 0.25, at = 0, to = freq } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.#gain(0);
    o.type = type;
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    o.connect(g); o.start(t); o.stop(t + length + 0.02);
    o.onended = () => g.disconnect();
  }
  #whoosh(length, from, peak, to, level) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.#filter('bandpass', from, 1.4), g = this.#gain(0);
    s.buffer = this.noise;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(peak, t + length * 0.18); f.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    s.connect(f).connect(g); s.start(t, Math.random()); s.stop(t + length);
    s.onended = () => g.disconnect();
  }

  pad() { this.#whoosh(0.9, 500, 5200, 700, 0.55); this.#tone(150, 0.5, { type: 'sawtooth', level: 0.16, to: 620 }); this.#tone(1240, 0.16, { level: 0.08, to: 1860 }); }
  turbo(power) { this.#whoosh(0.6 + power * 0.4, 900, 3800 + power * 3200, 500, 0.42 + power * 0.2); this.#tone(95, 0.4, { type: 'square', level: 0.11, to: 300 + power * 280 }); }
  hit(power) { this.#tone(130, 0.2, { type: 'square', level: 0.1 + power * 0.22, to: 42 }); this.#whoosh(0.16, 2600, 1800, 300, 0.16 + power * 0.3); }
  gate(good) { this.#tone(good === false ? 494 : 784, 0.16, { level: 0.14 }); }
  lap() { this.#tone(659, 0.16, { level: 0.2 }); this.#tone(988, 0.34, { level: 0.2, at: 0.1 }); }
  count() { this.#tone(392, 0.24, { type: 'square', level: 0.12 }); this.#tone(392, 0.24, { level: 0.2 }); }
  go() { this.#tone(784, 0.6, { type: 'square', level: 0.12 }); this.#tone(784, 0.6, { level: 0.24 }); this.#tone(1175, 0.6, { level: 0.1 }); }
  finish(record) {
    const notes = record ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047];
    notes.forEach((f, i) => { const last = i === notes.length - 1; this.#tone(f, last ? 1.3 : 0.3, { level: 0.2, at: i * 0.13 }); this.#tone(f / 2, last ? 1.3 : 0.3, { type: 'sawtooth', level: 0.06, at: i * 0.13 }); });
  }
  click() { this.#tone(620, 0.07, { level: 0.08 }); }
}

export function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
