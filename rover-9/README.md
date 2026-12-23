# ROVER-9: Der letzte Leuchtturm

Sci-Fi-Adventure in vier Sektoren mit Vite, Canvas 2D und Web Audio. Figuren, Welt, Licht und Töne entstehen im Code, es gibt keine Bild- oder Audiodateien.

```sh
npm install
npm run dev      # Entwicklung
npm test         # Karte, Kampf, Spielstand und zwei komplette Durchläufe
npm run build    # fertige Dateien in dist/
```

## Veröffentlichen

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/rover-9/`.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/sectors/` | je Sektor eine Datei: Karte, Texte, Aufgaben, Ziele, Lichtszene |
| `src/world.js` | Karte ohne DOM: Gelände, Bereiche, Kollision, Streuung der Gegenstände |
| `src/game.js` | Ablauf: Sektor betreten, Interaktionen, Kammern, Szenen, Ziele |
| `src/combat.js` | Werkzeuge, Schaden, Gefahrenflächen, Upgrades und Preise |
| `src/entities.js`, `src/foes.js`, `src/bosses.js` | ROVER-9 und Piep, Gegner, die vier Bosse |
| `src/story.js` | Sprecher, Daten-Logs |
| `src/renderer.js`, `src/ground.js` | Kamera, Licht, Wetter, Hinweise, Bodenkacheln je Sektor |
| `src/sprites.js`, `src/figures.js` | Gegenstände (vorgezeichnet), Figuren und Gesichter (in jedem Bild neu) |
| `src/particles.js`, `src/minimap.js` | Funken, Ringe, Staub, Mini-Karte |
| `src/audio.js`, `src/input.js`, `src/ui.js`, `src/storage.js` | Töne, Eingabe, Oberfläche, Spielstand |
| `test/bot.js` | spielt das Spiel ohne Grafik durch |

## Gut zu wissen

- Spiellogik und Sektoren kennen kein DOM. Alles Sicht- und Hörbare läuft über `emit()`.
- Es gibt nur eine Zeichenfläche. Das Licht entsteht klein (ein Pixel je 4 Welteinheiten) und wird einmal je Bild darüber multipliziert.
- Echte Glas-Unschärfe gibt es nur, wenn das Bild dahinter stillsteht (Pause, Werkbank, Abspann). Über der laufenden Welt müsste sie in jedem Bild neu gerechnet werden.
- Unter 50 Bildern pro Sekunde sinkt die Auflösung in bis zu drei Schritten (`watch()` in `main.js`).
- Wer in `src/sectors/` etwas verschiebt: `npm test` prüft, ob alles erreichbar bleibt.
- Preise und seltene Komponenten stehen in `UPGRADES` in `combat.js`. Gegner lassen absichtlich fast nichts fallen, Schrott kommt aus Truhen, Aufgaben und von Bossen.
- Spielstände der ersten Fassung (`v: 1`) übersetzt `migrate()` in `storage.js`.
- Spielstand: `om_rover9_stand`, Ton aus: `om_rover9_stumm` (localStorage).
