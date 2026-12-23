# ROVER-9: Der letzte Leuchtturm

Kleines Sci-Fi-Adventure mit Vite, Canvas 2D und Web Audio. Figuren, Welt, Licht und Töne entstehen im Code, es gibt keine Bild- oder Audiodateien.

```sh
npm install
npm run dev      # Entwicklung
npm test         # Karte, Kampf, Spielstand und ein kompletter Durchlauf
npm run build    # fertige Dateien in dist/
```

## Veröffentlichen

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/rover-9/`.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/world.js` | Karte ohne DOM: Gelände, Bereiche, Kollision, Orte, Streuung der Gegenstände |
| `src/game.js` | Ablauf, Interaktionen, Relais, Szenen, Aufgaben |
| `src/entities.js` | ROVER-9, Gegner, Boss, Sidekick, Loot |
| `src/combat.js` | Licht-Puls, EMP, Schaden, Upgrades und Preise |
| `src/story.js` | alle Dialoge und Texte |
| `src/renderer.js` | Kamera, Bodenkacheln, Licht, Signale, Hinweise |
| `src/sprites.js` | Gegenstände, einmal je Auflösung vorgezeichnet |
| `src/figures.js` | Figuren und Gesichter, in jedem Bild neu gezeichnet |
| `src/particles.js` | Funken, Ringe, Staub, Herzchen |
| `src/audio.js`, `src/input.js`, `src/ui.js`, `src/storage.js` | Töne, Eingabe, Oberfläche, Spielstand |
| `test/bot.js` | spielt das Spiel ohne Grafik durch |

## Gut zu wissen

- `game.js`, `entities.js`, `combat.js` und `world.js` kennen kein DOM. Alles Sicht- und Hörbare läuft über `emit()`.
- Es gibt nur eine Zeichenfläche. Das Licht entsteht klein (ein Pixel je 4 Welteinheiten) und wird einmal je Bild darüber multipliziert.
- Echte Glas-Unschärfe gibt es nur, wenn das Bild dahinter stillsteht (Pause, Werkbank, Abspann). Über der laufenden Welt müsste sie in jedem Bild neu gerechnet werden.
- Unter 50 Bildern pro Sekunde sinkt die Auflösung in bis zu drei Schritten (`watch()` in `main.js`).
- Wer in `world.js` etwas verschiebt: `npm test` prüft, ob alles erreichbar bleibt.
- Spielstand: `om_rover9_stand`, Ton aus: `om_rover9_stumm` (localStorage).
