# Wordle

Reines HTML, CSS und JavaScript (ES-Module), kein Build und kein Backend. Läuft unter `/wordle/`, `/wordle.html` leitet weiter.

```sh
python3 -m http.server      # im Hauptordner, dann http://localhost:8000/wordle/
node --test test/*.test.js  # Regeln, Kalender, Serie, Übernahme
```

| Datei | Inhalt |
|---|---|
| `src/words.js` | `SOLUTIONS` (Lösungswörter, zugleich der Spielplan) und `ALLOWED_GUESSES` |
| `src/game.js` | Regeln und Kalender ohne DOM: `EPOCH`, Tageswort, Auswertung |
| `src/storage.js` | Spielstand pro Tag, Statistik, Übernahme aus dem alten Spiel |
| `src/ui.js`, `src/style.css` | Spielfeld, Tastatur, Animationen, Fenster, Archiv |
| `src/audio.js` | alle Töne |
| `src/main.js` | Ablauf |
| `src/legacy.js` | Wortliste des alten Spiels, nur für die Übernahme |

- Wort des Tages: `SOLUTIONS[(Tag - EPOCH) mod SOLUTIONS.length]`. Neue Lösungswörter nur ans Ende stellen, sonst verschieben sich die Tage. Auch das Anhängen ändert die Tage ab der zweiten Runde (nach 970 Tagen, Ende August 2028).
- Ä, Ö und Ü sind eigene Buchstaben, ß wird zu SS.
- `/wordle/?tag=2026-12-18` öffnet einen bestimmten Tag.
- Die Serie zählt nur Tage, die am Tag selbst gelöst wurden. Alles andere zählt Archiv-Tage mit.
- Die erlaubten Eingaben wurden aus häufigen deutschen Wörtern gewonnen und einzeln gegen das Wörterbuch igerman98 geprüft.
- `daily_wordle` im localStorage ist der Tagesstand für die Daily-Leiste in `gaming.html` (`saveDaily`): `date`, `status` (`solved`, `failed`, `open`), `attempts`, `streak`.
