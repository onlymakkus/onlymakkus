# Obsidian Imposter

Wort-Imposter für 3 bis 12 Spieler am selben Tisch, jeder am eigenen Handy. Einer erstellt den Raum, die anderen scannen den QR-Code. Vite, PeerJS, `qrcode` und Web Audio, ohne eigenes Backend.

```sh
npm install
npm run dev      # Entwicklung
npm test         # Regeln, Geheimhaltung, Wörter
npm run build    # fertige Dateien in dist/
```

## Lokal testen

`npm run dev` starten, Raum erstellen, Link kopieren und in zwei weiteren Tabs öffnen: Jeder Tab ist ein eigener Spieler. Mit echten Handys testet man am besten auf der veröffentlichten Seite: Der QR-Code verlinkt auf die Adresse, die gerade im Browser steht, und bei `localhost` wäre das für das Handy das eigene Gerät. Im selben WLAN geht auch `npm run dev -- --host` mit der angezeigten Netzwerk-Adresse, dann aber nur mit Direktverbindung und ohne Bildschirmsperren-Schutz (beides braucht sonst https).

## Veröffentlichen

`.github/workflows/deploy.yml` im Hauptordner baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/obsidian-imposter/`. Nötige Einstellung (einmalig, schon gesetzt): Settings → Pages → Source: „GitHub Actions“.

## Aufbau

```
obsidian-imposter/
├── index.html          alle Bildschirme
├── package.json
├── vite.config.js
├── public/favicon.svg
├── src/
│   ├── main.js         Start, Raum öffnen und beitreten
│   ├── game.js         Tisch des Hosts: Rollen, Stimmen, Auswertung (ohne DOM und Netz)
│   ├── words.js        Wort-Datenbank und Vergleich beim Raten
│   ├── ui.js           Darstellung, Karte, QR-Code, Enthüllung
│   ├── style.css
│   ├── audio.js        alle Töne
│   ├── network.js      Räume, WebRTC, Wiederverbinden
│   └── relay.js        Ausweichweg über Supabase Realtime, verschlüsselt
└── test/game.test.js
```

`network.js` und `relay.js` sind Kopien aus `obsidian-uno/`, auch Obsidian Wizard nutzt sie. Fehler dort bitte an allen Stellen beheben.

## Regeln im Detail

- Zwei Imposter gibt es ab 6 Spielern. Sie erfahren nicht, wer der andere ist.
- Wer allein die meisten Stimmen hat, fliegt raus. Bei Gleichstand oder mindestens so vielen Enthaltungen fliegt niemand, und es wird weiter diskutiert.
- Weiterspielen: Der Imposter gewinnt, sobald es genauso viele Imposter wie Unschuldige gibt.
- Letzte Chance: Jeder enttarnte Imposter darf einmal raten. Groß- und Kleinschreibung, Artikel, Umlaute und kleine Tippfehler sind egal, ein anderes Wort aus der Datenbank zählt nie.
- Wörter wiederholen sich erst, wenn die gewählten Kategorien durchgespielt sind.

## Geheimhaltung

- Der Host verteilt die Rollen und schickt jedem Handy nur dessen eigene Karte. Im Undercover-Modus steht in den Daten auch nicht, dass jemand der Imposter ist. Wer für wen gestimmt hat, verlässt das Host-Handy nie.
- Das Host-Handy kennt alles. Mit Entwicklerwerkzeugen könnte sein Besitzer nachsehen, das lässt sich ohne Server nicht verhindern.
- Das Wort steht nur im Dokument, solange die Karte offen ist. Farblicht und Töne sind für alle gleich, solange die Rollen geheim sind.

## Verbindung

- Schließt jemand den Tab und scannt den QR-Code neu, bekommt er seinen Platz zurück. Neuladen geht auch beim Host.
- Geht der Host endgültig, endet der Raum.
- Zum Testen lassen sich eigene Server per `.env` setzen: `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`, `VITE_RELAY_URL`.
