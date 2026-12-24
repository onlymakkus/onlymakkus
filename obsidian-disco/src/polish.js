// Atmosphäre und Treffer-Feedback, rein optisch. Die Datei ist in allen Party- und
// Multiplayer-Spielen gleich; die Farben kommen aus --fx1, --fx2 und --fx3 im CSS
// des Spiels. Nichts hier liest oder ändert den Spielstand.
import './polish.css';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
export const palette = () => [css('--fx1', '#8b5cff'), css('--fx2', '#ff3d8b'), css('--fx3', '#ffc247')];

/** Mitte eines Elements in Fenster-Koordinaten */
export function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
}

// ---------- Hintergrund: Licht, Gitter, Lichtstaub, Vignette ----------
/** @param after Element, hinter das die Ebene gehört; ohne liegt sie ganz hinten. */
export function atmosphere({ after = null, grid = true, motes = 46 } = {}) {
  const root = document.createElement('div');
  root.className = 'atmo';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `<i class="atmo-light"></i>${grid ? '<i class="atmo-grid"></i>' : ''}<canvas></canvas><i class="atmo-vignette"></i>`;
  if (after) after.after(root);
  else {
    root.classList.add('atmo-back');
    document.body.prepend(root);
  }

  const canvas = root.querySelector('canvas'), g = canvas.getContext('2d');
  const colors = palette();
  let dots = [], w = 0, h = 0;
  const size = () => {
    w = canvas.width = innerWidth;
    h = canvas.height = innerHeight;
    const n = Math.round(motes * Math.min(1, (w * h) / 9e5) + 10);
    dots = Array.from({ length: n }, (_, i) => ({
      x: Math.random() * w, y: Math.random() * h, r: rand(0.6, 2.1), v: rand(3, 14), s: rand(-4, 4),
      p: Math.random() * TAU, c: i % 3 ? colors[i % 2] : '#dfe6ff',
    }));
  };
  const paint = (dt, t) => {
    g.clearRect(0, 0, w, h);
    for (const d of dots) {
      d.y -= d.v * dt;
      d.x += d.s * dt;
      if (d.y < -4) { d.y = h + 4; d.x = Math.random() * w; }
      g.globalAlpha = 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(t * 0.8 + d.p));
      g.fillStyle = d.c;
      g.beginPath();
      g.arc(d.x, d.y, d.r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };
  size();
  addEventListener('resize', size);
  paint(0, 0);
  // 30 Bilder pro Sekunde reichen für ruhigen Staub und schonen den Akku.
  let last = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (calm.matches || document.hidden || now - last < 32) return;
    paint(Math.min(0.1, (now - last) / 1000), now / 1000);
    last = now;
  };
  requestAnimationFrame(loop);
  return root;
}

// ---------- Effekte über allem ----------
let layer, ctx, bits = [], frame = 0, last = 0;

function ready() {
  if (!layer) {
    layer = document.createElement('canvas');
    layer.className = 'juice';
    layer.setAttribute('aria-hidden', 'true');
    ctx = layer.getContext('2d');
  }
  // Als Popover liegt die Ebene auch über offenen Dialogen.
  if (!layer.isConnected) {
    if (layer.showPopover) layer.popover = 'manual';
    document.body.append(layer);
    layer.showPopover?.();
  }
  const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function run() {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(step);
}
function step(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  bits = bits.filter((b) => (b.t += dt) < b.max);
  for (const b of bits) b.draw(Math.max(0, b.t) / b.max, dt);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  frame = bits.length ? requestAnimationFrame(step) : 0;
  if (!frame) layer.remove();
}
function add(bit) {
  if (document.hidden || bits.length > 420) return;
  ready();
  bits.push({ t: 0, ...bit });
  run();
}

/** Funken, die aus einem Punkt spritzen. */
export function burst(x, y, { colors = palette(), count = 22, speed = 320, size = 3.2, gravity = 420, life = 0.75 } = {}) {
  if (calm.matches) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, v = speed * rand(0.25, 1), c = colors[i % colors.length];
    const p = { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.2, r: size * rand(0.55, 1.25) };
    add({
      max: life * rand(0.6, 1.25),
      draw(k, dt) {
        p.vx *= 1 - 1.8 * dt;
        p.vy += (gravity - 1.8 * p.vy) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = c;
        ctx.lineCap = 'round';
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.lineWidth = p.r * 3;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02); ctx.stroke();
        ctx.globalAlpha = 1 - k * k;
        ctx.lineWidth = p.r * (1 - k * 0.5);
        ctx.stroke();
      },
    });
  }
}

/** Ein Lichtring, der nach außen läuft. */
export function ring(x, y, { color = palette()[0], radius = 120, width = 3, life = 0.55, delay = 0 } = {}) {
  if (calm.matches) return;
  add({
    t: -delay, max: life,
    draw(k) {
      if (this.t < 0) return;
      const r = radius * (1 - (1 - k) ** 3) + 4;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = color;
      ctx.globalAlpha = (1 - k) * 0.22;
      ctx.lineWidth = width * 5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = width * (1 - k * 0.6);
      ctx.stroke();
    },
  });
}

/** Kurzes Aufleuchten des ganzen Bildschirms, außen stärker als in der Mitte. */
export function flash(color = palette()[0], strength = 0.4) {
  if (calm.matches) return;
  add({
    max: 0.45,
    draw(k) {
      const w = innerWidth, h = innerHeight;
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.15, w / 2, h / 2, Math.hypot(w, h) / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, color);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = strength * (1 - k) ** 2;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
  });
}

/** Schwebende Meldung, z. B. „+4“ oder „Treffer“. */
export function popup(text, x, y, { color = palette()[0], size = 34, life = 1.1 } = {}) {
  add({
    max: life,
    draw(k) {
      const inn = Math.min(1, k / 0.14), out = Math.min(1, (1 - k) / 0.35);
      const s = size * (calm.matches ? 1 : 1.3 - 0.3 * inn);
      ctx.font = `800 ${s}px 'Big Shoulders Display', 'Arial Narrow', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const half = ctx.measureText(text).width / 2 + 8;
      const px = Math.min(innerWidth - half, Math.max(half, x)), py = y - (calm.matches ? 0 : k * size * 1.3);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = inn * out;
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.16;
      ctx.strokeStyle = 'rgba(5,7,13,.8)';
      ctx.strokeText(text, px, py);
      ctx.shadowColor = color;
      ctx.shadowBlur = size * 0.5;
      ctx.fillStyle = '#fff';
      ctx.fillText(text, px, py);
      ctx.shadowBlur = 0;
    },
  });
}

/** Konfettiregen für Siege. */
export function confetti({ colors = palette(), count = 110 } = {}) {
  if (calm.matches) return;
  for (let i = 0; i < count; i++) {
    const p = { x: rand(0, innerWidth), y: rand(-innerHeight * 0.5, -10), v: rand(160, 340), s: rand(-60, 60), a: rand(0, TAU), va: rand(-7, 7), r: rand(5, 11) };
    const c = colors[i % colors.length];
    add({
      max: 2.8,
      draw(k, dt) {
        p.x += p.s * dt; p.y += p.v * dt; p.a += p.va * dt;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, (1 - k) * 3);
        ctx.fillStyle = c;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r * 0.5 * (0.4 + Math.abs(Math.cos(p.a * 2))));
        ctx.restore();
      },
    });
  }
}

/** Kurzer Ruck an einem Element. `translate` lässt vorhandene Transforms stehen. */
export function shake(el, power = 8) {
  if (calm.matches || !el) return;
  const frames = [{ translate: '0 0' }];
  for (let i = 0; i < 8; i++) {
    const f = power * (1 - i / 8), side = i % 2 ? -1 : 1;
    frames.push({ translate: `${(side * f * rand(0.6, 1)).toFixed(1)}px ${rand(-0.6, 0.6).toFixed(2)}px` });
  }
  frames.push({ translate: '0 0' });
  el.animate(frames, { duration: 380, easing: 'linear' });
}

/** Lichtring beim Tippen auf die großen Knöpfe. */
export function tapGlow(selector) {
  addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.(selector);
    if (!b || b.disabled) return;
    ring(e.clientX, e.clientY, { radius: 46, width: 2, life: 0.4 });
  }, { passive: true });
}
