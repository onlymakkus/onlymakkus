// Treffer-Feedback: Funken, schwebende Einblendungen, Wackeln. Reine Zierde, liest keinen
// Spielstand. Die Funken laufen auf einer eigenen Ebene, die nur arbeitet, solange etwas fliegt.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const sprites = new Map();
let canvas, g, dots = [], frame = 0, last = 0, scale = 1;

function sprite(color) {
  let s = sprites.get(color);
  if (s) return s;
  s = document.createElement('canvas');
  s.width = s.height = 32;
  const c = s.getContext('2d');
  c.fillStyle = color;
  c.globalAlpha = 0.22;
  c.beginPath(); c.arc(16, 16, 15, 0, 7); c.fill();
  c.globalAlpha = 1;
  c.beginPath(); c.arc(16, 16, 6, 0, 7); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(16, 16, 2.5, 0, 7); c.fill();
  sprites.set(color, s);
  return s;
}

const middle = (el) => { const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };

function tick(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, innerWidth, innerHeight);
  g.globalCompositeOperation = 'lighter';
  dots = dots.filter((p) => (p.age += dt) < p.life);
  for (const p of dots) {
    p.vx *= 1 - 2.2 * dt;
    p.vy = p.vy * (1 - 2.2 * dt) + 420 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const t = p.age / p.life;
    const r = p.size * (1 - t * 0.6);
    g.globalAlpha = (1 - t) ** 1.3;
    g.drawImage(p.img, p.x - r, p.y - r, r * 2, r * 2);
  }
  frame = dots.length ? requestAnimationFrame(tick) : 0;
  if (!frame) canvas.hidden = true;
}

/** Funken aus der Mitte eines Elements. */
export function burst(el, colors, { count = 14, speed = 200, size = 7 } = {}) {
  if (calm.matches || !el) return;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:4';
    document.body.append(canvas);
    g = canvas.getContext('2d');
  }
  scale = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(innerWidth * scale), h = Math.round(innerHeight * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
  }
  canvas.hidden = false;
  const [x, y] = middle(el);
  const list = [].concat(colors);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65);
    dots.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, age: 0, life: 0.45 + Math.random() * 0.5, size: size * (0.6 + Math.random() * 0.8), img: sprite(list[i % list.length]) });
  }
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
}

/** Kurzer Text, der über einem Element aufsteigt und verblasst. */
export function popup(el, text, color) {
  const [x, y] = middle(el);
  const node = document.createElement('div');
  node.textContent = text;
  node.setAttribute('aria-hidden', 'true');
  node.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:4;pointer-events:none;white-space:nowrap;font:800 30px/1 'Big Shoulders Display',sans-serif;letter-spacing:.06em;color:${color};text-shadow:0 2px 3px #000,0 0 18px ${color}`;
  document.body.append(node);
  const at = (dy, s) => `translate(-50%, calc(-50% + ${dy}px)) scale(${s})`;
  const move = calm.matches ? [{ transform: at(0, 1), opacity: 1 }, { transform: at(0, 1), opacity: 0 }]
    : [{ transform: at(10, 0.6), opacity: 0 }, { transform: at(-8, 1.12), opacity: 1, offset: 0.18 }, { transform: at(-22, 1), opacity: 1, offset: 0.65 }, { transform: at(-48, 0.96), opacity: 0 }];
  node.animate(move, { duration: 1100, easing: 'ease-out' }).onfinish = () => node.remove();
}

/** Minimales Wackeln bei wichtigen Ereignissen. */
export function shake(el, px = 5) {
  if (calm.matches || !el) return;
  el.animate([0, -1, 0.85, -0.6, 0.4, -0.2, 0].map((f, i) => ({ translate: `${f * px}px ${(i % 2 ? -f : f) * px * 0.4}px` })), { duration: 380, easing: 'ease-out' });
}
