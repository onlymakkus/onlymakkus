// Zeichnet das App-Symbol der Arcade (Obsidian-Glas, OM in Rot/Orange) als SVG und rendert
// daraus die PNGs. Farben oder Form hier ändern, dann: node scripts/gen-arcade-icons.js
// Braucht Playwright mit Chromium (npm i -g playwright).
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ziel = path.join(__dirname, '..', 'icons');
const S = 512;

// Buchstaben im Raster 10 × 6, damit keine Schriftart nötig ist
function om(breite) {
  const u = breite / 10, x0 = (S - breite) / 2, y0 = (S - 6 * u) / 2;
  const form = (punkte) => 'M' + punkte.map(([x, y]) => `${+(x0 + x * u).toFixed(1)} ${+(y0 + y * u).toFixed(1)}`).join('L') + 'Z';
  return form([[.7, 0], [3.7, 0], [4.4, .7], [4.4, 5.3], [3.7, 6], [.7, 6], [0, 5.3], [0, .7]])
    + form([[1.35, 1.25], [1.35, 4.75], [3.05, 4.75], [3.05, 1.25]])
    + form([[5.1, 0], [6.4, 0], [7.55, 2.5], [8.7, 0], [10, 0], [10, 6], [8.75, 6], [8.75, 2.75], [7.95, 4.4], [7.15, 4.4], [6.35, 2.75], [6.35, 6], [5.1, 6]]);
}

/** randlos: für iOS und maskierbare Android-Symbole, die das System selbst zuschneidet */
function svg(randlos) {
  const d = om(randlos ? 292 : 340);
  const platte = randlos ? '<rect width="512" height="512" ' : '<rect x="12" y="12" width="488" height="488" rx="112" ';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="stein" x1="0" y1="0" x2=".75" y2="1"><stop stop-color="#262b3a"/><stop offset=".45" stop-color="#10131c"/><stop offset="1" stop-color="#0a0c10"/></linearGradient>
    <radialGradient id="glut" cx=".5" cy="1.02" r=".72"><stop stop-color="#ff4a2e" stop-opacity=".55"/><stop offset="1" stop-color="#ff4a2e" stop-opacity="0"/></radialGradient>
    <linearGradient id="kante" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e4ebff" stop-opacity=".75"/><stop offset=".4" stop-color="#e4ebff" stop-opacity=".12"/><stop offset="1" stop-color="#ff8a4a" stop-opacity=".5"/></linearGradient>
    <linearGradient id="om" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffb454"/><stop offset=".45" stop-color="#ff6a3c"/><stop offset="1" stop-color="#ff2f34"/></linearGradient>
    <clipPath id="form">${platte}/></clipPath>
  </defs>
  ${platte}fill="url(#stein)"/>
  <g clip-path="url(#form)">
    <rect width="512" height="512" fill="url(#glut)"/>
    <path d="M0 0H350L130 512H0Z" fill="#dbe4ff" opacity=".05"/>
  </g>
  ${randlos ? '' : '<rect x="15" y="15" width="482" height="482" rx="109" fill="none" stroke="url(#kante)" stroke-width="6"/>'}
  <path d="${d}" fill="#05060a" fill-rule="evenodd" opacity=".55" transform="translate(0 9)" stroke="#05060a" stroke-width="10" stroke-linejoin="round"/>
  <path d="${d}" fill="url(#om)" fill-rule="evenodd" stroke="url(#om)" stroke-width="10" stroke-linejoin="round"/>
</svg>
`;
}

(async () => {
  fs.writeFileSync(path.join(ziel, 'arcade-icon.svg'), svg(false));
  const browser = await chromium.launch();
  for (const [name, groesse, randlos] of [
    ['arcade-icon-192.png', 192, false],
    ['arcade-icon-512.png', 512, false],
    ['arcade-icon-maskable-512.png', 512, true],
    ['arcade-apple-touch-icon.png', 180, true],
  ]) {
    const page = await browser.newPage({ viewport: { width: groesse, height: groesse } });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg(randlos)}`);
    await page.screenshot({ path: path.join(ziel, name), omitBackground: true });
    await page.close();
  }
  await browser.close();
})();
