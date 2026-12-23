// Zeichnet alle 60 Karten als SVG. Jede Zahl hat ein eigenes Sternzeichen mit so
// vielen Ecken wie ihr Wert, jeder Zauberer und jeder Narr ein eigenes Emblem.
import { COLOR_NAMES, isJester, isWizard, kind, value } from './gameEngine.js';

export const TINT = { b: '#4cc9ff', g: '#3fe39a', y: '#ffc93c', r: '#ff4a64' };

/** Farbsymbole, gezeichnet um 0,0 in etwa 20 Einheiten: Welle, Blatt, Blitz, Flamme */
const GLYPH = {
  b: '<path d="M-9-3.500Q-5-8.500-.500-4.500T9-5M-9 4.500Q-5-.500-.500 3.500T9 3" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round"/>',
  g: '<path d="M-7.500 8C-10-3-2-9.500 8.500-9 9.500 2 2.500 9.500-7.500 8Z" fill="currentColor"/><path d="M-9.500 10L3-3.500" stroke="#081410" stroke-width="1.700" stroke-linecap="round"/>',
  y: '<path d="M3-10.500L-7 1.500H-.800L-3 10.500 7-2H.900Z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>',
  r: '<path d="M.500-11C2-6 8-3 7.500 3.500 7.200 8 4 10.500 0 10.500S-7.500 8-7.500 3.500C-7.500 0-5.500-1.800-4.500-4.500-3-3.500-2.600-2.200-2.500-1 .200-3.500 1.200-7 .500-11Z" fill="currentColor"/><path d="M.200 9C-2.500 9-3.800 7-3 4.600-2.400 3 .200 2 .400-.500 2.600 1.500 3.700 3.400 3.500 5.600 3.300 7.800 2 9 .200 9Z" fill="#1a060a" opacity=".6"/>',
};
export const glyph = (color, size = 20) =>
  `<svg class="glyph" viewBox="-12 -12 24 24" width="${size}" height="${size}" style="color:${TINT[color]}" aria-hidden="true">${GLYPH[color]}</svg>`;

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const at = (i, n, r, turn = -90) => {
  const a = ((i / n) * 360 + turn) * (Math.PI / 180);
  return [(Math.cos(a) * r).toFixed(1), (Math.sin(a) * r).toFixed(1)];
};

/** Sternvieleck {n/k} als Pfad; zerfällt es in Teile, werden alle gezeichnet. */
function star(n, k, r) {
  let d = '';
  for (let s = 0; s < gcd(n, k); s++) {
    const m = n / gcd(n, k);
    for (let i = 0; i < m; i++) d += `${i ? 'L' : 'M'}${at(s + i * k, n, r)}`;
    d += 'Z';
  }
  return d;
}

const dots = (n, r, size) => Array.from({ length: n }, (_, i) => {
  const [x, y] = at(i, n, r);
  return `<circle cx="${x}" cy="${y}" r="${size}"/>`;
}).join('');

function sigil(v) {
  const r = 36;
  if (v === 1) return `<circle r="${r}"/><circle r="29" stroke-dasharray="1 6"/><g fill="currentColor">${dots(1, r, 3.4)}</g>`;
  if (v === 2) return `<path d="M0-${r}Q46 0 0 ${r}Q-46 0 0-${r}Z"/><circle r="${r}" stroke-dasharray="1 6"/><g fill="currentColor">${dots(2, r, 3)}</g>`;
  const steps = v < 5 ? [1] : v < 8 ? [2] : [Math.floor((v - 1) / 2), 2];
  return steps.map((k) => `<path d="${star(v, k, r)}"/>`).join('') + `<g fill="currentColor">${dots(v, r, 2.5)}</g>`;
}

function wizardEmblem(i) {
  const [n, k, m] = [[7, 3, 14], [8, 3, 16], [9, 4, 18], [12, 5, 12]][i - 1];
  const core = [
    '<path d="M0-11L3-3 11 0 3 3 0 11-3 3-11 0-3-3Z"/>',
    '<path d="M5-9.500A10.500 10.500 0 1 0 5 9.500 8 8 0 1 1 5-9.500Z"/>',
    '<path d="M-12 0Q0-11 12 0 0 11-12 0Z"/><circle r="4" fill="#120d20"/>',
    '<path d="M0-11L9.500 5.500H-9.500ZM0 11L-9.500-5.500H9.500Z" fill-rule="evenodd"/>',
  ][i - 1];
  return `<g fill="none" stroke="url(#wizStroke)" stroke-width="1.500" stroke-linejoin="round">
    <circle r="38"/><circle r="34" stroke-dasharray="1 4.200" stroke-linecap="round" stroke-width="2"/><path d="${star(n, k, 32)}"/><circle r="17" fill="#120d20"/></g>
    <g fill="#ffe9b0">${dots(m, 38, 1.300)}${core}</g>`;
}

function jesterEmblem(i) {
  // Narrenkappe mit Schellen, dahinter ein Rautenmuster; i Rauten sind gefüllt
  const rhomb = [[0, -30], [-17, 0], [17, 0], [0, 30]].map(([x, y], k) =>
    `<path d="M${x} ${y - 28}L${x + 16} ${y} ${x} ${y + 28} ${x - 16} ${y}Z" fill="#d9a066" fill-opacity="${k < i ? 0.22 : 0.03}"/>`).join('');
  const lean = [0, -7, 7, 0][i - 1];
  const tall = i === 4 ? -32 : -25;
  return `<g stroke="#b9bdc9" stroke-opacity=".4" stroke-width="1">${rhomb}</g>
    <path d="M-15 13Q-17-7-31-5-27-20-11-15-4-13 ${lean} ${tall} 5-13 11-15 27-20 31-5 17-7 15 13Z" fill="#14151b" stroke="url(#jesStroke)" stroke-width="2" stroke-linejoin="round"/>
    <path d="M${lean} ${tall}L0 13M-15 13Q0 7 15 13L15 20Q0 14-15 20Z" fill="#14151b" stroke="url(#jesStroke)" stroke-width="1.600" stroke-linejoin="round"/>
    <g fill="#e2ab72"><circle cx="-31" cy="-3" r="4"/><circle cx="31" cy="-3" r="4"/><circle cx="${lean}" cy="${tall - 2}" r="4"/></g>`;
}

const GLASS = `<path d="M9 5H70L22 145H9Q5 145 5 141V9Q5 5 9 5Z" fill="url(#shine)"/>`;
const frame = (stroke, fill) => `<rect x="1.500" y="1.500" width="97" height="147" rx="10" fill="#0b0f1a"/>
  <rect x="1.500" y="1.500" width="97" height="147" rx="10" fill="${fill}"/>${GLASS}
  <rect x="1.500" y="1.500" width="97" height="147" rx="10" fill="none" stroke="${stroke}" stroke-width="2.200"/>
  <rect x="5.500" y="5.500" width="89" height="139" rx="7" fill="none" stroke="${stroke}" stroke-opacity=".28"/>`;
const corner = (content) => `<g>${content}</g><g transform="rotate(180 50 75)">${content}</g>`;

export function cardName(card) {
  if (isWizard(card)) return 'Zauberer';
  if (isJester(card)) return 'Narr';
  return `${COLOR_NAMES[kind(card)]} ${value(card)}`;
}

export function cardSvg(card) {
  const svg = (body, style = '') => `<svg viewBox="0 0 100 150" style="${style}" aria-hidden="true">${body}</svg>`;
  if (isWizard(card)) {
    return svg(`${frame('url(#wizStroke)', 'url(#wizFill)')}
      ${corner('<text class="idx" x="17" y="33" fill="#fff6dc">Z</text>')}
      <g transform="translate(50 75)">${wizardEmblem(value(card))}</g>`);
  }
  if (isJester(card)) {
    return svg(`${frame('url(#jesStroke)', 'url(#jesFill)')}
      ${corner('<text class="idx" x="17" y="33" fill="#d3d5de">N</text>')}
      <g transform="translate(50 77)">${jesterEmblem(value(card))}</g>`);
  }
  const c = kind(card), v = value(card);
  return svg(`${frame('currentColor', `url(#fill-${c})`)}
    ${corner(`<text class="idx" x="${v > 9 ? 20 : 17}" y="33" fill="#fff">${v}</text><g transform="translate(17 47) scale(.78)">${GLYPH[c]}</g>`)}
    <g transform="translate(50 76)"><g fill="none" stroke="currentColor" stroke-width="1.200" stroke-linejoin="round" opacity=".62">${sigil(v)}</g>
    <circle r="22" fill="#0a0e18" fill-opacity=".72"/><text class="mid" y="15.500" fill="currentColor">${v}</text></g>`, `color:${TINT[c]}`);
}

export const backSvg = () => `<svg viewBox="0 0 100 150" aria-hidden="true">${frame('#ff7a3c', 'url(#backFill)')}
  <g transform="translate(50 75)" fill="none" stroke="#ff9a4a" stroke-width="1.200" stroke-linejoin="round"><path d="${star(6, 2, 30)}" opacity=".8"/><circle r="34" opacity=".5"/><path d="M0-52L24 0 0 52-24 0Z" opacity=".45"/><path d="M0-14L8 0 0 14-8 0Z" fill="#ff7a3c" fill-opacity=".5"/></g></svg>`;

/** Gemeinsame Verläufe, einmal in die Seite gehängt. */
export function defs() {
  const lin = (id, stops, dir = 'x1="0" y1="0" x2="1" y2="1"') =>
    `<linearGradient id="${id}" ${dir}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
  const fills = Object.entries(TINT).map(([k, c]) =>
    `<radialGradient id="fill-${k}" cx=".5" cy=".5" r=".85"><stop stop-color="${c}" stop-opacity=".2"/><stop offset=".62" stop-color="${c}" stop-opacity=".07"/><stop offset="1" stop-color="${c}" stop-opacity=".24"/></radialGradient>`).join('');
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${fills}
    ${lin('shine', [[0, '#fff', 0.17], [0.45, '#fff', 0.05], [1, '#fff', 0]])}
    ${lin('wizStroke', [[0, '#ffffff'], [0.35, '#ffd98a'], [0.7, '#b58bff'], [1, '#fff3d0']])}
    ${lin('wizFill', [[0, '#fff1cc', 0.26], [0.45, '#7a4fe0', 0.3], [1, '#ffc766', 0.2]])}
    ${lin('jesStroke', [[0, '#c4c8d4'], [0.5, '#8a6a4a'], [1, '#d9a066']])}
    ${lin('jesFill', [[0, '#8d93a5', 0.16], [1, '#8a5a2c', 0.2]])}
    ${lin('backFill', [[0, '#ff7a3c', 0.18], [0.5, '#2a1016', 0.3], [1, '#ff453a', 0.16]])}
  </defs></svg>`;
}
