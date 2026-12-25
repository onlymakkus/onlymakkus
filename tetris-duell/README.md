# Tetris Duell

Vite, Canvas 2D, Web Audio und PeerJS. Blöcke, Effekte und Töne entstehen im Code, es gibt keine Bild- oder Audiodateien.

```sh
npm install
npm run dev      # Entwicklung
npm test         # Spielregeln
npm run build    # fertige Dateien in dist/
```

## Veröffentlichen

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/tetris-duell/`.

`/tetris.html` leitet hierher weiter. Einträge des alten Tetris bleiben in der Datenbank und in `admin.html` sichtbar, zählen in der Bestenliste aber nicht mehr.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/constants.js` | Steine, SRS-Kicks, Tempo (DAS, ARR, Lock Delay), Punkte, Angriff, Farben |
| `src/tetris.js` | Spielregeln ohne DOM, testbar in Node |
| `src/renderer.js` | Glas-Blöcke, Spielfelder, Räum-Animation, rote Anzeige |
| `src/particles.js` | Funken, Lichtschweife, Schockwellen, Energieflug, Schriftzüge |
| `src/background.js` | Nebel und Lichtstaub, `pulse()` |
| `src/audio.js` | alle Töne |
| `src/input.js` | Tastatur und Touch |
| `src/network.js`, `src/relay.js` | Raumcode, WebRTC, Wiederverbinden, Ausweichweg über Supabase Realtime |
| `../om-overlay.js` | Startmenü, Game Over und Top 5 (Daten: `../leaderboard-widget.js`, Präfix `TT:`) |
| `src/main.js`, `src/style.css` | Ablauf und HUD |

## 1 gegen 1

- Der Host schickt den Seed, daraus entstehen auf beiden Seiten dieselben Steine und dieselben Müll-Lücken.
- `send()` ist für alles Wichtige (Start, Angriff, Aus, Revanche) und liefert nach einem Abbruch nach. `cast()` überträgt das Gegnerfeld: Bewegungen höchstens alle 70 ms, über den Ausweichweg alle 450 ms.
- Angriff: Double 1, Triple 2, Tetris 4, T-Spin 2/4/6, Back-to-Back +1, Kombo-Bonus, Perfect Clear 10. Eigener Angriff wehrt zuerst den Eingang ab.
- `network.js` und `relay.js` stammen aus `schiffeversenken/src/net/`. Fehler dort bitte an beiden Stellen beheben.

Ein eigener Vermittlungsserver lässt sich per `.env` setzen: `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`.
