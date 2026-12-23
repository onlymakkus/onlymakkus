# Obsidian Disco

Begleiter für das Kartenspiel Hitster, als Bingo mit digitaler Discokugel oder klassisch mit Zeitleiste. Ein Handy scannt die echten Karten und spielt den Song verdeckt über Spotify ab. Mitspieler können eine Bingo-Tafel oder einen Buzzer aufs Handy bekommen. Vite, `html5-qrcode`, PeerJS und Web Audio, ohne eigenes Backend.

Private Fan-App. Hitster und Spotify sind Marken ihrer Inhaber und haben mit diesem Projekt nichts zu tun.

```sh
npm install
npm run dev      # Entwicklung, http://127.0.0.1:5173/
npm test         # Regeln, QR-Codes, Kartenlisten
npm run build    # fertige Dateien in dist/
npm run karten   # Kartenlisten neu holen
```

## Spotify einrichten

1. Im [Spotify Dashboard](https://developer.spotify.com/dashboard) mit einem Premium-Konto „Create app“ wählen, Name und Beschreibung eintragen.
2. Redirect URI eintragen: `https://onlymakkus.de/obsidian-disco/`, mit Schrägstrich am Ende. Für die Entwicklung zusätzlich `http://127.0.0.1:5173/`, denn `localhost` lässt Spotify nicht zu. Speichern.
3. Client-ID kopieren und in der App unter Einstellungen einfügen. Sie bleibt auf dem Gerät. Alternativ fest einbauen: `VITE_SPOTIFY_CLIENT_ID` in `.env`. Das Client Secret braucht die App nicht.

Vor dem ersten Song muss Spotify auf dem Zielgerät offen sein, sonst taucht es nicht in der Geräteliste auf.

Grenzen (Stand Dezember 2026):

- Fernsteuern geht nur mit Spotify Premium.
- Außer dem Besitzer der Client-ID können sich höchstens fünf Personen anmelden, eingetragen unter „User Management“.
- Die [Entwicklerregeln](https://developer.spotify.com/policy) von Spotify verbieten Spiele und Wiedergabe ohne sichtbares Cover und Titel. Spotify kann die Client-ID deshalb sperren. Alles außer dem automatischen Abspielen geht auch ohne.
- Die Spotify-App, der Sperrbildschirm und Boxen mit Display zeigen den Titel weiterhin an.

## Karten

Echte Karten enthalten keinen Spotify-Link, sondern Ausgabe und Nummer, z. B. `hitstergame.com/de/aaaa0019/00001`. Titel, Interpret, Jahr und ISRC dazu stehen in `public/decks/`. Die Listen stammen aus [songseeker-hitster-playlists](https://github.com/andygruber/songseeker-hitster-playlists) (MIT-Lizenz, liegt bei). Der Song wird bei Spotify über den ISRC gesucht, sonst über Titel und Interpret.

Bei unbekannten Ausgaben laufen Rad und Timer trotzdem, die Lösung steht auf der Karte. Karten mit `open.spotify.com/track/…` gehen auch, dort kommt das Jahr von Spotify und kann bei Neuauflagen falsch sein.

## Aufbau

```
obsidian-disco/
├── index.html
├── vite.config.js
├── public/decks/       Kartenlisten und Lizenz
├── scripts/karten-holen.mjs
├── src/
│   ├── main.js         Ablauf, Musik, Räume, Einstellungen
│   ├── game.js         Runden, Zeit, Tafeln, Buzzer (ohne DOM und Netz)
│   ├── cards.js        QR-Code → Song, Treffer der Spotify-Suche
│   ├── spotify.js      Login (PKCE), Geräte, Abspielen
│   ├── scanner.js      Kamera
│   ├── disco.js        Kugel, Rad und Timer-Ring (Canvas)
│   ├── ui.js, style.css, audio.js
│   └── network.js, relay.js   Räume, Ausweichweg über Supabase Realtime
└── test/game.test.js
```

`network.js` und `relay.js` sind Kopien aus `obsidian-uno/`, auch Obsidian Wizard und Obsidian Imposter nutzen sie. Fehler dort bitte an allen Stellen beheben. `html5-qrcode` ist auf eine Version festgelegt, weil `scanner.js` in dessen Bildausschnitt eingreift.

## Regeln im Detail

- Rad „Mix“: Das genaue Jahr ist der Joker, wer es weiß, kreuzt ein beliebiges Feld an. „Seite A“ und „Seite B“ haben die Kategorien der gedruckten Tafeln. Die Farben der gedruckten Tafeln sind nicht nachgebildet, es zählt der Name der Kategorie.
- Digitale Tafel: ein Kreuz pro Runde, auf Ehrenwort. Es lässt sich bis zum nächsten Dreh setzen und verschieben.
- Buzzer: Es zählt, was zuerst beim Handy der Spielleitung ankommt.
- Kein Handy bekommt Titel oder Jahr vor dem Auflösen geschickt.

Zum Testen lassen sich eigene Server per `.env` setzen: `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`, `VITE_RELAY_URL`, `VITE_SPOTIFY_API`, `VITE_SPOTIFY_ACCOUNTS`.
