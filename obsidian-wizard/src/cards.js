// Baut alle 60 Karten aus je sieben Bildern: Das Bild liefert Rahmen, Figur und
// Namensbanner, die Eckwerte und Farbzeichen setzt HTML darüber. Drei Designs
// zur Wahl: Original (originalCards.js, Standard), Obsidian (assets/obsidian/) und
// Pergament (assets/wizard/).
import { COLOR_NAMES, isJester, isWizard, kind, value } from './gameEngine.js';
import * as original from './originalCards.js';
import oBack from './assets/obsidian/rueckseite.webp';
import o_z from './assets/obsidian/zauberer.webp';
import o_zz from './assets/obsidian/zauberer-zeichen.webp';
import o_n from './assets/obsidian/narr.webp';
import o_nz from './assets/obsidian/narr-zeichen.webp';
import o_b from './assets/obsidian/menschen.webp';
import o_bz from './assets/obsidian/menschen-zeichen.webp';
import o_r from './assets/obsidian/zwerge.webp';
import o_rz from './assets/obsidian/zwerge-zeichen.webp';
import o_g from './assets/obsidian/elfen.webp';
import o_gz from './assets/obsidian/elfen-zeichen.webp';
import o_y from './assets/obsidian/riesen.webp';
import o_yz from './assets/obsidian/riesen-zeichen.webp';
import pBack from './assets/wizard/rueckseite.webp';
import p_z from './assets/wizard/zauberer.webp';
import p_zz from './assets/wizard/zauberer-zeichen.webp';
import p_n from './assets/wizard/narr.webp';
import p_nz from './assets/wizard/narr-zeichen.webp';
import p_b from './assets/wizard/menschen.webp';
import p_bz from './assets/wizard/menschen-zeichen.webp';
import p_r from './assets/wizard/zwerge.webp';
import p_rz from './assets/wizard/zwerge-zeichen.webp';
import p_g from './assets/wizard/elfen.webp';
import p_gz from './assets/wizard/elfen-zeichen.webp';
import p_y from './assets/wizard/riesen.webp';
import p_yz from './assets/wizard/riesen-zeichen.webp';

/** Leuchtfarben für Tischlicht und Effekte */
export const TINT = { b: '#4cc9ff', g: '#3fe39a', y: '#ffc93c', r: '#ff4a64' };

// Schlüssel ist der erste Buchstabe der Karte: b, r, g, y, z (Zauberer), n (Narr).
// ratio = Höhe durch Breite der Vorlage.
const SETS = {
  original: { ratio: 3 / 2 },
  obsidian: {
    ratio: 596 / 420,
    back: oBack,
    art: {
      z: { img: o_z, pip: o_zz, ink: '#d9c4ff' },
      n: { img: o_n, pip: o_nz, ink: '#ffd79a' },
      b: { img: o_b, pip: o_bz, ink: '#a8d8ff' },
      r: { img: o_r, pip: o_rz, ink: '#ff9d94' },
      g: { img: o_g, pip: o_gz, ink: '#a4f5b0' },
      y: { img: o_y, pip: o_yz, ink: '#ffdc8a' },
    },
  },
  pergament: {
    ratio: 4 / 3,
    back: pBack,
    art: {
      z: { img: p_z, pip: p_zz, ink: '#1f2c63' },
      n: { img: p_n, pip: p_nz, ink: '#8f1f2c' },
      b: { img: p_b, pip: p_bz, ink: '#2a628f' },
      r: { img: p_r, pip: p_rz, ink: '#8f2d2a' },
      g: { img: p_g, pip: p_gz, ink: '#2e6e48' },
      y: { img: p_y, pip: p_yz, ink: '#b8892a' },
    },
  },
};

// Neuer Schlüssel, seit Original der Standard ist: so starten auch Geräte damit, die
// vorher schon umgeschaltet hatten.
const STORE = 'om_wizard_karten';
export const DESIGN_NAMES = { original: 'Original', obsidian: 'Obsidian', pergament: 'Pergament' };
const ORDER = Object.keys(DESIGN_NAMES);
let design = 'original';
try {
  const saved = localStorage.getItem(STORE);
  if (ORDER.includes(saved)) design = saved;
} catch { /* privater Modus */ }
const set = () => SETS[design];
export const cardRatio = () => set().ratio;

/** Design an die Seite hängen; CSS liest body[data-design] und --ratio. */
export function applyDesign() {
  document.body.dataset.design = design;
  document.documentElement.style.setProperty('--ratio', set().ratio);
}

export function nextDesign() {
  design = ORDER[(ORDER.indexOf(design) + 1) % ORDER.length];
  try { localStorage.setItem(STORE, design); } catch { /* dann nur für diesmal */ }
  applyDesign();
  preload();
  return design;
}

export const glyph = (color, size = 20) =>
  design === 'original' ? original.glyph(color, size) : `<img class="glyph" src="${set().art[color].pip}" width="${size}" height="${size}" alt="" draggable="false">`;

export function cardName(card) {
  if (isWizard(card)) return 'Zauberer';
  if (isJester(card)) return 'Narr';
  return `${COLOR_NAMES[kind(card)]} ${value(card)}`;
}

export function cardFace(card) {
  if (design === 'original') return `<span class="art drawn" data-card="${card}" aria-hidden="true">${original.cardSvg(card)}</span>`;
  const key = kind(card);
  const { img, pip, ink } = set().art[key];
  const label = isWizard(card) ? 'Z' : isJester(card) ? 'N' : value(card);
  const corner = `<span class="corner"><b>${label}</b><img src="${pip}" alt="" draggable="false"></span>`;
  return `<span class="art" data-card="${card}" style="--ink:${ink}" aria-hidden="true"><img class="pic" src="${img}" alt="" draggable="false" decoding="async">${corner}${corner}</span>`;
}

export const cardBack = () => design === 'original'
  ? `<span class="back-art drawn">${original.backSvg()}</span>`
  : `<img class="back-art" src="${set().back}" alt="" draggable="false">`;

/** Alle Kartenbilder vorab laden, damit beim Austeilen nichts nachploppt. */
export function preload() {
  if (design === 'original') return;
  for (const src of [set().back, ...Object.values(set().art).flatMap((a) => [a.img, a.pip])]) new Image().src = src;
}

/** Verläufe der gezeichneten Karten, einmal in die Seite gehängt. */
export const defs = original.defs;
