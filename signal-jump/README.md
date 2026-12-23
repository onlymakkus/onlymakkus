# SIGNAL JUMP

3D-Parkour auf Zeit mit Vite, Three.js und Web Audio. Kurse, Runner, Himmel und Töne entstehen im Code, es gibt keine Modell-, Bild- oder Klangdateien und kein Backend.

```sh
npm install
npm run dev      # Entwicklung, Adresse steht im Terminal
npm test         # Kurse, Sprungregeln, Absturz, Ghost
npm run build    # fertige Dateien in dist/
npm run preview  # den fertigen Stand ansehen
```

## Veröffentlichen

`.github/workflows/deploy.yml` (im Hauptordner des Repos) testet und baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten auf GitHub Pages, dieses hier unter `/signal-jump/`. `base: './'` in `vite.config.js` sorgt dafür, dass es in jedem Unterordner läuft.

## Steuerung

| Eingabe | Wirkung |
|---|---|
| `WASD` / Pfeile | laufen, relativ zur Kamera |
| `Leertaste` | springen, in der Luft nochmal: Doppelsprung |
| `Shift` oder linke Maustaste | Dash. Lädt am Boden, auf Pads und an blauen Ringen neu |
| Maus, `Q` / `E` | Kamera drehen. Ohne Zutun schwenkt sie in Richtung des Kurses |
| `R` / `N` / `Esc` / `M` | Neustart / nächster Kurs (nach dem Ziel) / Pause / Ton |

Am Handy: links Steuerknüppel, rechts Sprung und Dash, Wischen dreht die Kamera. Windows fragt bei fünfmal `Shift` nach der Einrastfunktion, die Maustaste umgeht das.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/levels.js` | die sechs Kurse und der Baukasten dafür, Medaillenzeiten |
| `src/physics.js` | Bewegung und Spielregeln. Alle Werte für das Laufgefühl stehen in `TUNING` |
| `src/player.js` | Runner mit Skelett und Animationen, Landekreis |
| `src/ghost.js` | Bestzeiten, Freischaltung, Aufnahme und Abspielen des Ghosts |
| `src/world.js`, `src/glow.js` | Plattformen, Pads, Ringe, Laser, Tore, Himmel und die Materialien dazu |
| `src/effects.js`, `src/camera.js`, `src/stage.js` | Schweif und Funken, Verfolgerkamera, Renderer mit automatischer Bildqualität |
| `src/audio.js`, `src/input.js`, `src/ui.js`, `src/main.js` | Töne, Eingabe, Oberfläche, Ablauf |
| `tools/solve.js` | sucht für jeden Kurs eine schnelle Fahrt, die Tests spielen sie nach |
| `tools/laeufer.js` | einfacher Läufer ohne Vorausplanung, zeigt, ob ein Kurs auch ohne perfekte Eingaben geht |

## Gut zu wissen

- Die Physik rechnet in festen Schritten von 1/120 s und kennt kein DOM. Plattformen und Laser hängen nur an der Laufzeit, dadurch verläuft jede Fahrt auf jedem Rechner gleich.
- Die Zeit läuft ab der ersten Eingabe und auch während eines Absturzes weiter. Abkürzungen sind erlaubt.
- Wer Kurse oder `TUNING` ändert, erhöht `VERSION` in `ghost.js` (alte Zeiten passen dann nicht mehr) und führt `npm run loesen` aus. Findet die Suche keinen Weg, ist der Kurs vermutlich zu schwer.
- Die Medaillen sind aus den gefundenen Bestfahrten abgeleitet: Obsidian liegt rund die Hälfte darüber.
- Nach einem Hänger wird keine Zeit nachgeholt, das Spiel geht ruhig weiter.
- Gespeichert wird in `localStorage`: `om_signal_<kurs>` (Bestzeit, Torzeiten, Ghost), `om_signal_frei`, `om_signal_kurs`, `om_signal_grafik`, `om_signal_kamera`, `om_signal_maus`, `om_signal_stumm`.
