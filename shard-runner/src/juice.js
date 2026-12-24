// Reine Optik: kurzer Randschein und schwebende Meldungen. Kennt keine Spielregeln.
import './juice.css';

const layer = document.createElement('div'), edge = document.createElement('i');
layer.className = 'juice';
layer.setAttribute('aria-hidden', 'true');
edge.className = 'juice-edge';
layer.append(edge);
document.body.append(layer);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const pops = new Set();
let glow = null;

/** Der Bildrand leuchtet kurz in der Farbe auf. */
export function flash(color, power = 0.6, time = 420) {
  if (calm.matches) return;
  edge.style.color = color;
  glow?.cancel();
  glow = edge.animate([{ opacity: power }, { opacity: 0 }], { duration: time, easing: 'ease-out' });
}

/** Meldung, die aufsteigt und verblasst. x und y sind Anteile des Fensters. */
export function pop(text, color, x = 0.5, y = 0.64, size = 30) {
  if (pops.size >= 14) pops.values().next().value.drop();
  const el = document.createElement('b');
  el.className = 'juice-pop';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = text;
  Object.assign(el.style, { left: `${x * 100}%`, top: `${y * 100}%`, color, fontSize: `${size}px` });
  document.body.append(el);
  const rise = calm.matches ? 0 : 1;
  const run = el.animate([
    { opacity: 0, transform: `translate(-50%, ${-50 + 40 * rise}%) scale(${1 - 0.35 * rise})` },
    { opacity: 1, transform: `translate(-50%, -50%) scale(${1 + 0.12 * rise})`, offset: 0.16 },
    { opacity: 1, transform: `translate(-50%, ${-50 - 60 * rise}%) scale(1)`, offset: 0.65 },
    { opacity: 0, transform: `translate(-50%, ${-50 - 120 * rise}%) scale(1)` },
  ], { duration: 900, easing: 'ease-out' });
  const item = { drop: () => { run.cancel(); el.remove(); pops.delete(item); } };
  run.onfinish = item.drop;
  pops.add(item);
}

export function clear() {
  glow?.cancel();
  for (const p of [...pops]) p.drop();
}
