// Holt die Kartenlisten der Community und legt sie klein als JSON unter public/decks/ ab.
//   npm run karten
// Quelle: github.com/andygruber/songseeker-hitster-playlists (MIT-Lizenz)
import { mkdirSync, writeFileSync } from 'node:fs';

const QUELLE = 'https://raw.githubusercontent.com/andygruber/songseeker-hitster-playlists/main/';
const ZIEL = new URL('../public/decks/', import.meta.url);

async function holen(datei) {
  const res = await fetch(QUELLE + datei);
  if (!res.ok) throw new Error(`${datei}: ${res.status}`);
  return res.text();
}

/** CSV mit Anführungszeichen → Liste von Objekten */
function lesen(text) {
  const zeilen = [[]];
  let feld = '', zitat = false;
  const ende = () => { zeilen.at(-1).push(feld); feld = ''; };
  const quelle = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < quelle.length; i++) {
    const c = quelle[i];
    if (zitat) {
      if (c !== '"') feld += c;
      else if (quelle[i + 1] === '"') { feld += c; i++; } else zitat = false;
    } else if (c === '"') zitat = true;
    else if (c === ',') ende();
    else if (c === '\n') { ende(); zeilen.push([]); } else if (c !== '\r') feld += c;
  }
  ende();
  const [kopf, ...rest] = zeilen.filter((z) => z.length > 1);
  return rest.map((z) => Object.fromEntries(kopf.map((k, i) => [k.trim(), (z[i] ?? '').trim()])));
}

mkdirSync(ZIEL, { recursive: true });
const verzeichnis = {};
for (const { File, Game } of lesen(await holen('playlists.csv'))) {
  const schluessel = File.replace(/^hitster-|\.csv$/g, '');
  const karten = {};
  for (const k of lesen(await holen(File))) {
    const nr = Number(k['Card#']), jahr = Number(k.Year);
    if (!nr || !k.Title || !jahr) throw new Error(`${File}: Karte ${k['Card#']} ist unvollständig`);
    // [Titel, Interpret, Jahr, YouTube-Kennung, ISRC]
    const karte = [k.Title, k.Artist, jahr, k.URL.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1] ?? '', k.ISRC ?? ''];
    while (karte.at(-1) === '') karte.pop();
    karten[nr] = karte;
  }
  writeFileSync(new URL(`${schluessel}.json`, ZIEL), JSON.stringify(karten));
  verzeichnis[schluessel] = Game.replace(/^Hitster /, '');
  console.log(`${schluessel}: ${Object.keys(karten).length} Karten, ${Game}`);
}
writeFileSync(new URL('../src/decks.json', import.meta.url), `${JSON.stringify(verzeichnis, null, 2)}\n`);
writeFileSync(new URL('LICENSE.txt', ZIEL), `Kartenlisten: https://github.com/andygruber/songseeker-hitster-playlists\n\n${await holen('LICENSE')}`);
