# OBSIDIAN DRIFT

Antigrav-Rennspiel mit Vite, Three.js und Web Audio. Strecken, Gleiter, Stadt, Texturen und Töne entstehen im Code, es gibt keine Modell-, Bild- oder Klangdateien und kein Backend.

```sh
npm install
npm run dev      # Entwicklung, Adresse steht im Terminal
npm test         # Strecken, Fahrphysik, Rundenzählung, Ghost
npm run build    # fertige Dateien in dist/
npm run preview  # den fertigen Stand ansehen
```

## Veröffentlichen

`.github/workflows/deploy.yml` (im Hauptordner des Repos) testet und baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten auf GitHub Pages, dieses hier unter `/obsidian-drift/`. `base: './'` in `vite.config.js` sorgt dafür, dass es in jedem Unterordner läuft.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/tracks.js` | die drei Kurse als Kontrollpunkte, daraus `CatmullRomCurve3`, Krümmung, Überhöhung, Breite, Boost-Pads, Tore |
| `src/physics.js` | Fahrphysik, Drift, Turbo, Leitplanken, Rundenzählung, Autopilot. Alle Fahrwerte stehen in `TUNING` |
| `src/ghost.js` | Aufnahme, Speichern und Abspielen der besten Fahrt, laufende Delta-Zeit |
| `src/craft.js` | Gleiter, Ghost-Gleiter, Rollen und Schweben |
| `src/road.js` | Fahrbahn, Leitplanken, Boost-Pads, Tore, Lichtrahmen |
| `src/city.js` | Himmel, Hochhäuser, Straßen, Luftverkehr, Spiegelungen |
| `src/effects.js` | Lichtschweife, Funken, Speed-Lines |
| `src/camera.js` | Verfolgerkamera, Sichtfeld, Wackeln, Überblick |
| `src/stage.js` | Renderer, Nachleuchten, automatische Bildqualität |
| `src/glow.js` | Leucht-Material und Baukasten für zusammengefasste Meshes |
| `src/audio.js`, `src/input.js`, `src/ui.js`, `src/main.js` | Töne, Eingabe, Oberfläche, Ablauf |

## Gut zu wissen

- Die Physik rechnet in Streckenkoordinaten: `dist` (Weg entlang der Mittellinie) und `x` (Abstand nach rechts). Die Leitplanke ist dadurch nur eine Grenze für `x`, der Gleiter kann nirgends hängen bleiben und nicht abkürzen.
- `tracks.js`, `physics.js` und `ghost.js` kennen kein DOM. `npm test` prüft damit auch neue Strecken: genug Kurvenradius, genug Luft an Kreuzungen, der Autopilot kommt an.
- Wer Strecken oder `TUNING` ändert, erhöht `VERSION` in `ghost.js`. Sonst fahren alte Ghosts auf der neuen Strecke.
- Die Bildqualität sinkt bei "Auto" stufenweise, wenn Bilder zu lange brauchen (`LEVELS` und `measure()` in `stage.js`).
- Nach einem Hänger wird keine Zeit nachgeholt, das Rennen geht ruhig weiter.
- Beim Wechsel der Strecke zeichnet `#warmUp()` einmal alles, damit die Shader nicht erst im Rennen übersetzt werden.
- Gespeichert wird in `localStorage`: `om_drift_<kurs>` (Rekord und Ghost), `om_drift_grafik`, `om_drift_autogas`, `om_drift_kurs`, `om_drift_stumm`.
