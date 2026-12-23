// Karten als Vektorgrafik: geschliffener Obsidian mit Neonkante. Jede Farbe hat
// zusätzlich ein eigenes Zeichen, damit man sie auch ohne Farbsehen unterscheidet.
import { COLOR_NAMES, isWild } from './gameEngine.js';

const GLYPH = {
  b: '<circle r="5"/>',
  g: '<path d="M0-6 5.700 4.500H-5.700Z"/>',
  y: '<path d="M-4.700-4.700H4.700V4.700H-4.700Z"/>',
  r: '<path d="M0-6.500 5.600 0 0 6.500-5.600 0Z"/>',
};
export const glyph = (c, at = '') => `<g class="glyph" transform="${at}">${GLYPH[c]}</g>`;

const SKIP = '<g class="line"><circle r="22"/><path d="M-15.500 15.500 15.500-15.500"/></g>';
const REVERSE = '<g class="line" transform="rotate(28)"><path d="M-10 22V-18M-19-9l9-10 9 10M10-22V18M1 9l9 10 9-10"/></g>';
const text = (s, size, y) => `<text class="big" font-size="${size}" y="${y}" text-anchor="middle">${s}</text>`;
const QUARTERS = [['b', 'M-3-3V-33L-33-3Z'], ['g', 'M3-3H33L3-33Z'], ['y', 'M3 3V33L33 3Z'], ['r', 'M-3 3H-33L-3 33Z']];
const quarters = (scale) => `<g transform="scale(${scale})">${QUARTERS.map(([c, d]) => `<path class="quarter" data-c="${c}" d="${d}"/>`).join('')}</g>`;

const SYMBOL = {
  skip: SKIP, rev: REVERSE, '+2': text('+2', 62, 21),
  wild: quarters(1), '+4': `<g opacity=".5">${quarters(1.12)}</g>${text('+4', 62, 21)}`,
};
const CORNER = {
  skip: `<g transform="translate(15 17) scale(.32)">${SKIP}</g>`,
  rev: `<g transform="translate(15 17) scale(.32)">${REVERSE}</g>`,
  wild: `<g transform="translate(16 18) scale(.3)">${quarters(1)}</g>`,
};

// Schliff: Facetten, die das Licht unterschiedlich fangen
const FACETS = '<path fill="#fff" opacity=".085" d="M0 0H60L27 50 0 38Z"/><path fill="#fff" opacity=".035" d="M60 0H100V46L70 62 27 50Z"/>'
  + '<path class="tint" opacity=".13" d="M0 38 27 50 36 104 0 122Z"/><path class="tint" opacity=".24" d="M36 104 76 92 100 112V150H52Z"/>'
  + '<path class="tint" opacity=".09" d="M27 50 70 62 76 92 36 104Z"/><path fill="#fff" opacity=".05" d="M100 46 70 62 76 92 100 112Z"/><path class="tint" opacity=".16" d="M0 122 36 104 52 150H0Z"/>'
  + '<path fill="none" stroke="#fff" stroke-opacity=".12" stroke-width=".6" d="M60 0 27 50 0 38M27 50 70 62 100 46M70 62 76 92 100 112M76 92 36 104 27 50M36 104 0 122M36 104 52 150"/>';
const FRAME = '<rect class="halo" x="4" y="4" width="92" height="142" rx="9"/><rect class="edge" x="4" y="4" width="92" height="142" rx="9"/><rect x="1" y="1" width="98" height="148" rx="11" fill="none" stroke="url(#shine)" stroke-width="1.200"/>';
const svg = (inner) => `<svg viewBox="0 0 100 150" aria-hidden="true"><rect width="100" height="150" rx="12" fill="url(#stone)"/>${FACETS}${inner}${FRAME}</svg>`;

export function face(card) {
  const number = /^\d$/.test(card.v);
  const symbol = number ? text(card.v, 88, 30) + (card.v === '6' || card.v === '9' ? '<path class="under" d="M-13 39H13"/>' : '') : SYMBOL[card.v];
  const corner = (CORNER[card.v] ?? `<text class="small" x="10" y="25">${card.v}</text>`)
    + (card.c ? glyph(card.c, 'translate(15 36) scale(.85)') : '');
  return svg(`<g transform="translate(50 76)">${symbol}</g>${corner}<g transform="rotate(180 50 75)">${corner}</g>`);
}

export const BACK = svg('<g transform="translate(50 75) rotate(45)" class="seal"><rect x="-19" y="-19" width="38" height="38" rx="4"/><rect x="-12" y="-12" width="24" height="24" rx="2"/></g>');

const NAMES = { skip: 'Aussetzen', rev: 'Richtungswechsel', '+2': 'Zieh 2', wild: 'Farbwahl', '+4': 'Farbwahl, zieh 4' };
export const cardName = (card) => (isWild(card) ? NAMES[card.v] : `${COLOR_NAMES[card.c]} ${NAMES[card.v] ?? card.v}`);
