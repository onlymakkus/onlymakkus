// Macht aus der fertig zusammengestellten Website eine installierbare App:
//   node scripts/pwa-einbauen.mjs _site
// 1. trägt Manifest, App-Meta-Tags und pwa.js in den Hub und alle dort verlinkten Spiele ein
// 2. zeigt Kacheln als BALD, deren Spiel noch nicht veröffentlicht ist, statt ins Leere zu verlinken
// 3. schreibt die Liste der Offline-Dateien in sw.js
// Neue Spiele brauchen nur ihre Kachel (Link mit einer *-card-Klasse) in gaming.html.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const site = process.argv[2];
if (!site) throw new Error('Aufruf: node scripts/pwa-einbauen.mjs <Ordner der fertigen Website>');

const HUB = 'gaming.html';
const lesen = (pfad) => readFileSync(join(site, pfad), 'utf8');
const schreiben = (pfad, text) => writeFileSync(join(site, pfad), text);

// ---------- Welche Seiten gehören zur Arcade? ----------
const seiten = new Map([[HUB, 'hub']]); // HTML-Datei → Spiel
schreiben(HUB, lesen(HUB).replace(/<a\b[^>]*>/g, (tag) => {
  const href = tag.match(/\shref="([^":?#]+)"/)?.[1];
  if (!href || !/\sclass="[^"]*-card\b/.test(tag)) return tag;
  const da = aufnehmen(href.replace(/^\.\//, ''));
  return da || /\sdata-status=/.test(tag) ? tag : tag.replace(/>$/, ' data-status="soon">');
}));
function aufnehmen(href) {
  const datei = href.endsWith('/') ? `${href}index.html` : href;
  if (seiten.has(datei)) return true;
  if (!existsSync(join(site, datei))) {
    console.warn(`Noch nicht da, im Hub als BALD markiert: ${href}`);
    return false;
  }
  seiten.set(datei, href);
  // Umleitungen wie wordle.html → wordle/
  const ziel = lesen(datei).match(/location\.replace\('([^':]+\/)'/)?.[1];
  if (ziel) aufnehmen(ziel);
  return true;
}
const spiele = seiten.size;
aufnehmen('bestenliste.html'); // keine Kachel, gehört aber zur App
if (spiele < 2) throw new Error(`Keine Spiele in ${HUB} gefunden. Heißen die Klassen der Kacheln noch *-card?`);

// ---------- Kopf der Seiten ergänzen ----------
// Eigene Angaben eines Spiels (z. B. interactive-widget) bleiben erhalten.
const viewport = (html) => {
  const werte = new Map((html.match(/<meta name="viewport" content="([^"]*)"/)?.[1] ?? '').split(',').map((t) => t.trim().split('=')));
  for (const [k, v] of [['width', 'device-width'], ['initial-scale', '1'], ['maximum-scale', '1.0'], ['user-scalable', 'no'], ['viewport-fit', 'cover']]) werte.set(k, v);
  return `<meta name="viewport" content="${[...werte].filter(([k]) => k).map((e) => e.join('=')).join(', ')}">`;
};
const schriften = new Set();
for (const datei of seiten.keys()) {
  const html = lesen(datei);
  for (const [, url] of html.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/css[^"]+)"/g)) schriften.add(new URL(url.replaceAll('&amp;', '&')).href);
  if (/location\.replace\('/.test(html) && html.length < 2000) continue; // Umleitung
  if (html.includes('rel="manifest"')) continue;
  const wurzel = './' + '../'.repeat(datei.split('/').length - 1);
  const zeilen = [
    viewport(html),
    `<link rel="manifest" href="${wurzel}manifest.json">`,
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    '<meta name="apple-mobile-web-app-title" content="OM Arcade">',
    `<link rel="apple-touch-icon" href="${wurzel}icons/arcade-apple-touch-icon.png">`,
    !html.includes('name="theme-color"') && '<meta name="theme-color" content="#0a0c10">',
    !html.includes('rel="icon"') && `<link rel="icon" href="${wurzel}icons/arcade-icon.svg" type="image/svg+xml">`,
    `<script type="module" src="${wurzel}pwa.js"></script>`,
  ].filter(Boolean);
  const neu = html.replace(/<meta name="viewport"[^>]*>/, () => zeilen.join('\n  '));
  if (neu === html) throw new Error(`${datei}: kein <meta name="viewport"> gefunden`);
  schreiben(datei, neu);
}

// ---------- Offline-Liste ----------
const ERLAUBT = new Set(['.html', '.js', '.css', '.json', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.woff2']);
const NICHT = /(^|\/)(test|node_modules|package(-lock)?\.json)(\/|$)/;
const liste = [];
const eintragen = (datei, spiel) => {
  const summe = createHash('sha256').update(readFileSync(join(site, datei))).digest('hex').slice(0, 10);
  liste.push([`./${datei.replace(/(^|\/)index\.html$/, '$1')}`, summe, spiel]);
};
for (const [datei, spiel] of seiten) {
  if (!datei.endsWith('/index.html')) { eintragen(datei, spiel); continue; }
  const ordner = datei.slice(0, -'/index.html'.length);
  for (const name of readdirSync(join(site, ordner), { recursive: true }).map((n) => n.replaceAll('\\', '/')).sort()) {
    const pfad = `${ordner}/${name}`;
    if (ERLAUBT.has(extname(name)) && !NICHT.test(name) && statSync(join(site, pfad)).isFile()) eintragen(pfad, spiel);
  }
}
for (const datei of ['leaderboard-widget.js', 'om-overlay.js', 'manifest.json', 'pwa.js', 'icons/arcade-icon.svg', 'icons/arcade-icon-192.png']) eintragen(datei, 'hub');
for (const name of readdirSync(join(site, 'covers')).sort()) if (ERLAUBT.has(extname(name))) eintragen(`covers/${name}`, 'hub');

const sw = lesen('sw.js');
const fertig = sw
  .replace('const DATEIEN = [];', () => `const DATEIEN = ${JSON.stringify(liste)};`)
  .replace('const SCHRIFTEN = [];', () => `const SCHRIFTEN = ${JSON.stringify([...schriften])};`);
if (fertig.includes('const DATEIEN = [];') || fertig.includes('const SCHRIFTEN = [];') || fertig === sw) throw new Error('sw.js: Platzhalter für die Listen nicht gefunden');
schreiben('sw.js', fertig);

const kb = liste.reduce((n, [pfad]) => n + statSync(join(site, pfad.endsWith('/') ? `${pfad}index.html` : pfad)).size, 0) / 1024;
console.log(`App: ${seiten.size} Seiten, ${liste.length} Offline-Dateien, ${Math.round(kb)} KB`);
