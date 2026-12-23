# Schiffe versenken (3D)

Three.js, PeerJS und Vite. Schiffe, Meer, Effekte und Geräusche entstehen im Code, es gibt keine 3D- oder Audiodateien.

```sh
npm install
npm run dev      # Entwicklung
npm test         # Regeln, KI und Protokoll
npm run build    # fertige Dateien in dist/
```

## Veröffentlichen

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` das Spiel und veröffentlicht es zusammen mit den übrigen Seiten unter `/schiffeversenken/`. Dafür muss im Repo einmalig **Settings → Pages → Source** auf **GitHub Actions** stehen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/game/` | Regeln, Partie-Protokoll, KI (ohne DOM, testbar in Node) |
| `src/net/room.js` | Raumcode, WebRTC-Verbindung, Wiederverbinden |
| `src/net/relay.js` | Ausweichweg über Supabase Realtime |
| `src/scene/` | Meer, Himmel, Schiffe, Partikel, Kamera |
| `src/ui/`, `src/style.css` | HUD |
| `src/main.js` | Ablauf und Eingabe |

Die KI ist ein normaler `Match`-Gegner und spricht dasselbe Protokoll wie ein Mensch. Beide Seiten schicken zu Rundenbeginn einen Hash ihrer Aufstellung und legen sie am Ende offen, nachträgliches Verschieben fällt also auf.

## Verbindung

Zum Verbinden nutzt das Spiel den kostenlosen PeerJS-Server und Googles STUN-Server. Lassen zwei Netze keine Direktverbindung zu (Firmennetz, Mobilfunk), wechselt es nach ein paar Sekunden auf einen Broadcast-Kanal von Supabase Realtime (`src/net/relay.js`). Dort wird nichts gespeichert. In Supabase muss dafür „Allow public access to channels“ an bleiben (Voreinstellung).

Ein eigener PeerJS-Server lässt sich per `.env` setzen: `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`.
