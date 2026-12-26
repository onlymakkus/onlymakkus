// Baut alle 60 Karten aus sieben Bildern (assets/wizard/): Das Bild liefert Rahmen,
// Figur und Namensbanner, die Eckwerte und Farbzeichen setzt HTML darüber.
import { COLOR_NAMES, isJester, isWizard, kind, value } from './gameEngine.js';
import zauberer from './assets/wizard/zauberer.webp';
import narr from './assets/wizard/narr.webp';
import menschen from './assets/wizard/menschen.webp';
import zwerge from './assets/wizard/zwerge.webp';
import elfen from './assets/wizard/elfen.webp';
import riesen from './assets/wizard/riesen.webp';
import rueckseite from './assets/wizard/rueckseite.webp';
import zauberZ from './assets/wizard/zauberer-zeichen.webp';
import narrZ from './assets/wizard/narr-zeichen.webp';
import menschenZ from './assets/wizard/menschen-zeichen.webp';
import zwergeZ from './assets/wizard/zwerge-zeichen.webp';
import elfenZ from './assets/wizard/elfen-zeichen.webp';
import riesenZ from './assets/wizard/riesen-zeichen.webp';

/** Leuchtfarben für Tischlicht und Effekte */
export const TINT = { b: '#4cc9ff', g: '#3fe39a', y: '#ffc93c', r: '#ff4a64' };

/** Schlüssel ist der erste Buchstabe der Karte: b, r, g, y, z (Zauberer), n (Narr) */
const ART = {
  z: { img: zauberer, pip: zauberZ, ink: '#1f2c63' },
  n: { img: narr, pip: narrZ, ink: '#8f1f2c' },
  b: { img: menschen, pip: menschenZ, ink: '#2a628f' },
  r: { img: zwerge, pip: zwergeZ, ink: '#8f2d2a' },
  g: { img: elfen, pip: elfenZ, ink: '#2e6e48' },
  y: { img: riesen, pip: riesenZ, ink: '#b8892a' },
};

export const glyph = (color, size = 20) =>
  `<img class="glyph" src="${ART[color].pip}" width="${size}" height="${size}" alt="" draggable="false">`;

export function cardName(card) {
  if (isWizard(card)) return 'Zauberer';
  if (isJester(card)) return 'Narr';
  return `${COLOR_NAMES[kind(card)]} ${value(card)}`;
}

export function cardFace(card) {
  const key = kind(card);
  const { img, pip, ink } = ART[key];
  const label = isWizard(card) ? 'Z' : isJester(card) ? 'N' : value(card);
  const corner = `<span class="corner"><b>${label}</b><img src="${pip}" alt="" draggable="false"></span>`;
  return `<span class="art" style="--ink:${ink}" aria-hidden="true"><img class="pic" src="${img}" alt="" draggable="false" decoding="async">${corner}${corner}</span>`;
}

export const cardBack = () => `<img class="back-art" src="${rueckseite}" alt="" draggable="false">`;

/** Alle Kartenbilder vorab laden, damit beim Austeilen nichts nachploppt. */
export function preload() {
  for (const src of [rueckseite, ...Object.values(ART).flatMap((a) => [a.img, a.pip])]) new Image().src = src;
}
