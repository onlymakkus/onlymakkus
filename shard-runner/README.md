# SHARD RUNNER

3rd-Person-Boss-Rush mit Vite, Three.js und Web Audio. Wächter, Bosse, Arena, Himmel und Töne entstehen im Code, es gibt keine Modell-, Bild- oder Klangdateien und kein Backend.

```sh
npm install
npm run dev      # Entwicklung, Adresse steht im Terminal
npm test         # Kampfregeln, alle Angriffe, ganze Kämpfe mit einem Bot
npm run build    # fertige Dateien in dist/
npm run preview  # den fertigen Stand ansehen
```

## Veröffentlichen

`.github/workflows/deploy.yml` (im Hauptordner des Repos) testet und baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten auf GitHub Pages, dieses hier unter `/shard-runner/`. `base: './'` in `vite.config.js` sorgt dafür, dass es in jedem Unterordner läuft.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/combat.js` | Kampfregeln: Bewegung, Kombo, Dash, Parade, Treffer, Zeitlupe, Warnzonen, Wellen, Strahlen, Projektile. Alle Werte des Wächters stehen in `TUNING` |
| `src/bosses.js` | die drei Bosse: Leben, Phasen, Tempo und Angriffe |
| `src/figures.js` | Aussehen und Bewegung der Bosse |
| `src/player.js` | Wächter, Umhang, Klingenbogen, Nachbilder beim Dash |
| `src/arena.js` | Spiegelboden, Runen, Fels, Himmel, zerbrochener Ring |
| `src/hazards.js` | Bild der Warnzonen, Schockwellen und Strahlen |
| `src/particles.js` | Funken, Splitter, Lichtzeichen, Klingenspur, Projektile |
| `src/glass.js` | Obsidian- und Leucht-Material, `Forge` (Platten zu einem Mesh), `Rig` (Gelenkfigur mit Posen) |
| `src/stage.js` | Renderer, Nachleuchten, automatische Bildqualität |
| `src/camera.js`, `src/input.js`, `src/audio.js`, `src/ui.js`, `src/store.js`, `src/main.js` | Kamera, Eingabe, Töne und Musik, Oberfläche, Speicher, Ablauf |

## Gut zu wissen

- **Bernstein kann man parieren, Rot nur ausweichen.** Das gilt für jeden Angriff. In `bosses.js` entscheidet darüber `parry: true`.
- Ein Angriff ist ein Generator: `yield 0.5` wartet eine halbe Sekunde. `tempo` einer Phase beschleunigt alles gleichmäßig, auch die Vorwarnung.
- `combat.js` und `bosses.js` kennen kein DOM. `node test/bot.js` lässt einen Bot mit verschiedenem Können kämpfen und zeigt Siegquote, Dauer und Treffer. Damit lässt sich die Schwierigkeit nach einer Änderung vergleichen. Menschen brauchen länger als der Bot.
- Die Linien im Boden werden im Kampf grau (`uCalm`), damit nur Gefahren in Bernstein und Rot leuchten.
- Die Bildqualität sinkt bei „Auto“ stufenweise, wenn Bilder zu lange brauchen (`LEVELS` in `stage.js`). Zuerst fällt die Spiegelung weg.
- Nach einem Hänger wird keine Zeit nachgeholt, der Kampf geht ruhig weiter.
- Gespeichert wird in `localStorage` unter `om_shard_…`: Bestzeit je Boss, Bestzeit im Boss-Rush, gewählter Boss, Grafik, Ton.
