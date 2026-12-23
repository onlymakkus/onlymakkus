// Nebel in Dunkelblau/Anthrazit und feiner Lichtstaub. pulse() lässt beides
// kurz aufleuchten. Der Nebel wird sehr klein gemalt und weich hochgezogen.
const TAU = Math.PI * 2;
const HUES = [222, 204, 186, 262, 232, 300, 168, 212, 340, 246]; // je Level, danach von vorn

const CLOUDS = [
  { x: 0.18, y: 0.24, r: 0.62, dh: 0, a: 0.5, sx: 0.07, sy: 0.05 },
  { x: 0.82, y: 0.3, r: 0.55, dh: 34, a: 0.34, sx: -0.05, sy: 0.07 },
  { x: 0.55, y: 0.92, r: 0.72, dh: -22, a: 0.44, sx: 0.04, sy: -0.03 },
  { x: 0.3, y: 0.75, r: 0.4, dh: 58, a: 0.2, sx: -0.08, sy: -0.06 },
];

export class Background {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.fog = document.createElement('canvas');
    this.fctx = this.fog.getContext('2d', { alpha: false });
    this.hue = this.toHue = HUES[0];
    this.t = Math.random() * 100;
    this.glow = 0;
    this.flash = 0;
    this.calm = false;
    this.motes = Array.from({ length: 170 }, () => ({
      a: Math.random() * TAU, d: 0.12 + Math.random() ** 0.7 * 0.75, v: 0.012 + Math.random() * 0.03,
      s: 0.5 + Math.random() * 1.3, p: Math.random() * TAU, push: 0,
    }));
    this.resize();
  }

  resize() {
    this.canvas.width = this.w = innerWidth;
    this.canvas.height = this.h = innerHeight;
    const k = 104 / Math.max(this.w, this.h);
    this.fog.width = Math.ceil(this.w * k);
    this.fog.height = Math.ceil(this.h * k);
  }

  level(n) { this.toHue = HUES[(n - 1) % HUES.length]; }

  pulse(strength, flash = 0) {
    this.glow = Math.min(1.4, this.glow + strength);
    if (this.calm) return;
    this.flash = Math.max(this.flash, flash);
    for (const m of this.motes) m.push += strength * (0.4 + Math.random() * 0.8);
  }

  draw(dt) {
    const { ctx, fctx, fog, w, h } = this, fw = fog.width, fh = fog.height;
    if (this.calm) dt *= 0.25;
    this.t += dt;
    this.glow *= Math.exp(-dt * 2.6);
    this.flash *= Math.exp(-dt * 7);
    this.hue += (((this.toHue - this.hue + 540) % 360) - 180) * (1 - Math.exp(-dt * 0.8));

    const { t, glow } = this;
    fctx.globalCompositeOperation = 'source-over';
    fctx.fillStyle = '#070a12';
    fctx.fillRect(0, 0, fw, fh);
    fctx.globalCompositeOperation = 'lighter';
    const breathe = 1 + Math.sin(t * 0.5) * 0.08;
    for (const c of CLOUDS) {
      const x = (c.x + Math.sin(t * c.sx * 2 + c.dh) * 0.14) * fw, y = (c.y + Math.cos(t * c.sy * 2 + c.dh) * 0.12) * fh;
      const r = c.r * 62 * (breathe + glow * 0.22), g = fctx.createRadialGradient(x, y, 0, x, y, r);
      const light = 17 + glow * 17, a = c.a * (1 + glow * 0.7);
      g.addColorStop(0, `hsla(${this.hue + c.dh}, 58%, ${light}%, ${a})`);
      g.addColorStop(0.5, `hsla(${this.hue + c.dh}, 60%, ${light * 0.75}%, ${a * 0.4})`);
      g.addColorStop(1, `hsla(${this.hue + c.dh}, 60%, ${light * 0.5}%, 0)`);
      fctx.fillStyle = g;
      fctx.fillRect(0, 0, fw, fh);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fog, 0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `hsl(${this.hue + 10}, 80%, 82%)`;
    const R = Math.max(w, h) * 0.62;
    for (const m of this.motes) {
      m.a += m.v * dt * (1 + m.push * 5);
      m.push *= Math.exp(-dt * 1.8);
      const d = (m.d + m.push * 0.09) * R;
      const x = w / 2 + Math.cos(m.a) * d, y = h / 2 + Math.sin(m.a) * d * 0.72;
      const s = m.s * (1 + m.push * 0.8);
      ctx.globalAlpha = Math.min(0.9, (0.13 + 0.13 * Math.sin(t * 0.9 + m.p)) + m.push * 0.35);
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    if (this.flash > 0.01) {
      ctx.globalAlpha = this.flash;
      ctx.fillStyle = `hsl(${this.hue}, 70%, 70%)`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
  }
}
