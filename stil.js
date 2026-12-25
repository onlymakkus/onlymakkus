/* Die Stile der Experiment-Hubs, für klassisch.html und bestenliste.html (?stil=…).
 * Läuft im <head>: setzt data-stil, lädt die Schriften und merkt sich den Stil. Farben stehen in stil.css. */
(() => {
'use strict';
const BIG = 'Big+Shoulders+Display:wght@700;800&family=Work+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600';
const HEFT = 'Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&family=Instrument+Sans:wght@400;500;600&family=Instrument+Serif:ital@1';
const STILE = {
  konsole: { name: 'Konsole', seite: 'gaming-v2.html', farbe: '#08090d', schrift: BIG },
  spielheft: { name: 'Spielheft', seite: 'gaming-concept.html', farbe: '#f4efe2', schrift: HEFT },
  arcade: { name: 'Arcade-Lounge', seite: 'gaming-arcade.html', farbe: '#06070b', schrift: BIG },
  automat: { name: 'Heft-Automat', seite: 'gaming-automat.html', farbe: '#f4efe2', schrift: HEFT },
  foto: { name: 'Foto-Raum', seite: 'gaming-foto.html', farbe: '#e9e3d6', schrift: HEFT },
  neon: { name: 'Neon-Heft', seite: 'gaming-neonheft.html', farbe: '#06070b', schrift: BIG },
};
const id = new URLSearchParams(location.search).get('stil');
const stil = Object.hasOwn(STILE, id) ? { id, ...STILE[id] } : null;
window.OMStil = stil;
if (!stil) return;
document.documentElement.dataset.stil = stil.id;
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', stil.farbe);
// Die Hub-Schriften braucht auch das Spielheft: die Cover und Teile der Seite nutzen sie
for (const familie of new Set([BIG, stil.schrift])) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${familie}&display=swap`;
  document.head.append(link);
}
})();
