# Obsidian Cadet

Weltraum-Flipper, eine Hommage an „3D Pinball: Space Cadet“. Vite, Vanilla JavaScript, Canvas 2D und Web Audio. Tisch, Licht und Töne entstehen im Code, es gibt keine Bild- oder Audiodateien.

```sh
npm install
npm run dev      # Entwicklung, http://localhost:5173
npm test         # Physik, Regeln und 25 komplett durchgespielte Spiele
npm run build    # fertige Dateien in dist/
npm run preview  # den fertigen Build ansehen
```

## Veröffentlichen

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/obsidian-cadet/`. Dank `base: './'` läuft `dist/` in jedem Unterordner.

## Steuerung

| | Tastatur | Touch |
|---|---|---|
| Linker / rechter Flipper | `←` `A` `Y` `Z` / `→` `D` `M` `/` | linke / rechte Bildschirmhälfte |
| Abschuss (halten, loslassen) | `Leertaste` `↓` | Knopf „Halten“ |
| Tisch anstoßen | `↑` `W` | Knopf „Stoßen“ |
| Pause | `Esc` `P` | Pause-Knopf |

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/table.js` | Tisch als Geometrie: Wände, Bögen, Ziele, Tore, Rampenschiene |
| `src/physics.js` | Kugel, Flipperfinger, Kollisionen in festen Schritten von 1/600 s |
| `src/game.js` | Regeln: Kugeln, Punkte, Multiball, Kugelretter, Tilt |
| `src/missions.js` | Ränge und Aufträge |
| `src/artwork.js` | alles Unbewegte: Nebel, Leiterbahnen, Schatten, Wände, Apron, Schiene, Glas |
| `src/inserts.js` | Leuchteinsätze: Orte, Lauflichter, Zielhinweise |
| `src/renderer.js`, `src/particles.js` | bewegte Teile, Licht, Kugel, Funken |
| `src/palette.js` | Farben und Zeichenhelfer |
| `src/dmd.js` | Punktmatrix-Anzeige mit eigener 5×7-Schrift und kleinen Trickfilmen |
| `src/audio.js`, `src/input.js`, `src/scores.js` | Töne, Eingabe, eigener Rekord (Startmenü und Bestenliste: `../om-overlay.js`) |
| `test/bot.js` | spielt das Spiel ohne Grafik durch |

## Gut zu wissen

- `table.js`, `physics.js`, `missions.js` und `game.js` kennen kein DOM. Alles Sicht- und Hörbare läuft über `emit()`.
- Die Kugel legt je Rechenschritt höchstens rund 4 Einheiten zurück, ihr Radius ist 10,5. Darum kann sie nicht durch Wände tunneln. Wer `VMAX`, `STEP` oder `BALL` ändert, sollte `npm test` laufen lassen.
- Punktefaktor: O, M und X erhöhen ihn bis ×5 (gilt für die laufende Kugel), Overdrive und Multiball verdoppeln jeweils. Der Rang bringt eine Prämie.
- Multiball: eine geräumte Target-Bank startet zwei Kugeln, der dritte Core-Treffer drei.
- Overdrive (12 s): ab ×3 oder nach 14 Treffern in schneller Folge (`CHAIN_GOAL` in `game.js`). Die Wände liegen dafür ein zweites Mal in Rot/Amber fertig gezeichnet bereit.
- Ball-Save: 8 s nach dem Abschuss, einmal je Abschuss, im Multiball für alle Kugeln.
- Neue Hindernisse stehen in `table.js`. Der Test „mit gutem Timing …“ zeigt, ob sie eine Schussbahn verbauen.
- Bumper und Slingshots streuen leicht. Ohne die Streuung pendelt die Kugel manchmal endlos zwischen den Slingshots.
- `shadowBlur` nur in `artwork.js` und beim Vorzeichnen von Sprites (`sprite()`), nie direkt im laufenden Bild.
- Kein `backdrop-filter`, nur eine bewegte Zeichenfläche. Unter 50 Bildern pro Sekunde sinkt die Auflösung in bis zu drei Schritten.
- Bestenliste: Tabelle `snake_scores` mit Präfix `PB:`.
