# Obsidian Wizard

Stichspiel für 3 bis 6 Spieler mit Vite, Web Audio und PeerJS. Standard sind die gezeichneten SVG-Karten (`src/originalCards.js`); über „Design“ gibt es zwei Bild-Designs, deren 60 Karten aus sieben Bildern in `src/assets/obsidian/` oder `src/assets/wizard/` (Pergament, umschaltbar oben rechts) (Rahmen, Figur, Banner), Eckwerte und Farbzeichen setzt HTML darüber. Töne entstehen im Code.

```sh
npm install
npm run dev      # Entwicklung, http://localhost:5173
npm test         # Regeln, Spielleitung und komplette Bot-Partien
npm run build    # fertige Dateien in dist/
npm run preview  # dist/ ansehen
```

Mehrspieler allein testen: Raum erstellen, Link kopieren und in einem zweiten Browserfenster öffnen (am besten privat, dann merkt sich jedes Fenster einen eigenen Namen).

## Veröffentlichen

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/obsidian-wizard/`. In einem eigenen Repository reicht derselbe Ablauf mit nur diesem Ordner, `base: './'` passt überall. Nötig ist einmalig Settings → Pages → Source: „GitHub Actions“.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/gameEngine.js` | Regeln ohne DOM und Netz: Deck, Trumpf, Ansagen, Farbzwang, Stich, Punkte, `view(seat)` |
| `src/host.js` | Spielleitung beim Host: Plätze, Tempo, Bots, Ersatz für verlorene Mitspieler |
| `src/ai.js` | Bots. Sie sehen nur ihre Hand und die gespielten Karten |
| `src/network.js`, `src/relay.js` | Raumcode, WebRTC, Wiederverbinden, verschlüsselter Ausweichweg über Supabase Realtime |
| `src/ui.js`, `src/cards.js` | Tisch, Hand, Animationen, Wahrheitsblock, 60 Karten aus Bild und HTML |
| `src/audio.js` | alle Töne |
| `src/main.js`, `src/style.css` | Menü, Lobby, Ablauf und Aussehen |

## Gut zu wissen

- Nur der Host kennt alle Karten. Jeder Gast bekommt ausschließlich `view(seat)`: eigene Hand und Öffentliches.
- Fällt ein Gast aus, spielt nach 20 Sekunden ein Bot für ihn, bis er zurück ist. Lädt der Host neu, geht die Partie weiter. Schließt er den Tab, ist sie vorbei.
- Schalter „Zauberer hebt Farbzwang auf“: aus heißt, die erste Farbkarte muss immer bedient werden, auch wenn vorher ein Zauberer lag.
- `network.js` und `relay.js` sind dieselben Dateien wie in `obsidian-uno/src/`. Fehler dort bitte an beiden Stellen beheben.
- Eigener Vermittlungsserver per `.env`: `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`, `VITE_RELAY_URL`.
