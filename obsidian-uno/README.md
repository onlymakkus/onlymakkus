# Obsidian Uno

Uno für 2 bis 6 Spieler im Browser, mit Freunden über einen Raumcode oder allein gegen Bots. Vite, PeerJS und Web Audio. Karten, Effekte und Töne entstehen im Code, es gibt keine Bild- oder Audiodateien.

```sh
npm install
npm run dev      # Entwicklung
npm test         # Regeln, Bots und Tisch
npm run build    # fertige Dateien in dist/
```

Mehrspieler lokal testen: Raum erstellen, Link kopieren und in einem zweiten Browserfenster öffnen. Je Tab gibt es einen eigenen Platz.

## Veröffentlichen

`.github/workflows/deploy.yml` im Hauptordner baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/obsidian-uno/`.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/gameEngine.js` | Spielregeln ohne DOM und Netz, `view()` liefert die Sicht eines Spielers |
| `src/ai.js` | Bots, sehen nur, was ein Mensch auch sähe |
| `src/host.js` | Tisch des Hosts: Plätze, Lobby, Bots, Fristen, Verteilen |
| `src/network.js` | Räume, WebRTC, Wiederverbinden, nummerierter Nachrichtenstrom |
| `src/relay.js` | Ausweichweg über Supabase Realtime, verschlüsselt |
| `src/ui.js`, `src/cards.js`, `src/style.css` | Tisch, Handfächer, Flüge, Karten |
| `src/audio.js` | alle Töne |
| `src/main.js` | Ablauf, Menü, Lobby, Ergebnis |

## Regeln

- 108 Karten, 7 pro Spieler, die erste offene Karte ist immer eine Zahl.
- +4 darf man jederzeit legen, Anzweifeln gibt es nicht.
- Stapeln (Lobby): +2 nur auf +2, +4 nur auf +4. Wer nicht kontern kann, zieht sofort alles.
- UNO: Nach der vorletzten Karte hat der Spieler gut zwei Sekunden Vorsprung, danach können ihn die anderen erwischen (zwei Strafkarten). Mit „UNO automatisch prüfen“ kommt die Strafe von selbst. Wer die letzte Karte legt, ohne gerufen zu haben, zieht ebenfalls zwei.
- Der Sieger bekommt die Punkte aller übrigen Karten: Zahlen nach Wert, Aktionskarten 20, Joker 50.

## Netzwerk

- Stern: Alle Gäste sind nur mit dem Host verbunden. Der Host mischt, prüft jeden Zug und schickt jedem Platz nur dessen eigene Hand. Der Host selbst könnte mit Entwicklerwerkzeugen alles sehen, das lässt sich ohne Server nicht verhindern.
- Kommt in 3 Sekunden keine Direktverbindung zustande, übernimmt der Ausweichweg. Jeder Gast hat dort einen eigenen Kanal, der Inhalt ist mit ECDH und AES-GCM verschlüsselt.
- Fällt ein Gast aus, spielt nach 7 Sekunden die KI für ihn, bis er zurück ist. Neuladen bringt denselben Platz zurück, auch beim Host.
- `network.js` und `relay.js` sind spielunabhängig, Obsidian Wizard nutzt eine Kopie. Fehler dort bitte an beiden Stellen beheben.

Zum Testen lassen sich eigene Server per `.env` setzen: `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`, `VITE_RELAY_URL`.
