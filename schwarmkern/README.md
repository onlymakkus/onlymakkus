# Schwarmkern

Horde-Survivor in Vite, Canvas 2D und Web Audio. Figuren, Boden, Effekte, Musik und Töne entstehen im Code, es gibt keine Bild- oder Audiodateien.

```sh
npm install
npm run dev      # Entwicklung
npm test         # Spielregeln
npm run build    # fertige Dateien in dist/
npm run preview  # den fertigen Build ansehen
```

## Veröffentlichen

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/schwarmkern/`. `/schwarmkern.html` leitet hierher weiter. Einmalig nötig: Settings → Pages → Source „GitHub Actions“.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/main.js` | Ablauf, HUD, Fenster |
| `src/engine.js` | Spielschleife, Kamera, Zeichnen, Qualitätsstufen |
| `src/entities.js` | Welt ohne DOM: Spieler, Gegnerwerte (`TYPES`), Wellen, Bosse, Schaden |
| `src/weapons.js` | alle Waffen |
| `src/upgrades.js` | Level-Up-Karten, Ausbau, Talente |
| `src/sprites.js` | Figuren als kleine räumliche Modelle, beim Laden aus 16 Richtungen gemalt |
| `src/arena.js` | Bodenkacheln, Energieleitungen, Dampfventile |
| `src/particles.js` | Funken, Lichter, Bodenflecken, Übersetzung der Spielereignisse in Effekte |
| `src/audio.js` | Musik (wird mit der Welle dichter) und Geräusche |
| `src/pool.js` | Objektvorrat und Nachbarsuche |
| `src/input.js`, `src/save.js`, `src/icons.js` | Steuerung, Spielstand, Symbole |

## Warum es flüssig bleibt

- Gegner, Schüsse, XP-Kerne und Partikel kommen aus festen Vorräten, im Spiel wird nichts neu angelegt.
- Figuren liegen fertig in Originalgröße vor und werden auf ganzen Pixeln kopiert. **Nicht skaliert zeichnen:** Das kostete ohne Grafikkarte rund das Zehnfache.
- Kein `shadowBlur`, kein `filter`, kein `backdrop-filter` über dem laufenden Spiel.
- Unter 50 Bildern pro Sekunde halbiert das Spiel die Partikel und lässt die Randabdunklung weg, unter 38 senkt es auch die Auflösung (`QUALITY`, `TOO_SLOW`).

## Spielstand

Gleiches Format wie im alten Spiel: Tabelle `game_meta_progress` (`game_key` `schwarmkern`), ohne Anmeldung `localStorage` `meta:schwarmkern`. Schlüssel in `META` und `TALENTS` deshalb nicht umbenennen. Ist das Profil nicht erreichbar, wird die Beute unter `schwarmkern:offen` gemerkt und beim nächsten Laden gutgeschrieben.
