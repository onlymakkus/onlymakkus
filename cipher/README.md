# CIPHER

Täglicher Codeknacker (Mastermind): vier Felder, sechs Farben mit Symbol, sieben Versuche.
Reines HTML, CSS und JavaScript (ES-Module), kein Build und kein Backend.

```sh
python3 -m http.server      # im Hauptordner, dann http://localhost:8000/cipher/
node --test test/*.test.js  # Seed, Auswertung, Serie, Teilen-Text
```

| Datei | Inhalt |
|---|---|
| `src/game.js` | Regeln ohne DOM: Tages-Seed, Auswertung, Serie, Teilen-Text |
| `src/main.js` | Spielfeld, Eingabe, Speicher, Tageswechsel |
| `src/audio.js` | alle Töne (Web Audio) |
| `src/style.css` | Obsidian-Glas-Optik |

- Tages-Code: FNV-1a über `cipher:JJJJ-MM-TT` (Ortszeit), daraus `mulberry32`. `COLORS` nie umsortieren.
- `#1` ist der 23.12.2026 (`EPOCH`).
- Die Serie reißt bei einem nicht geknackten oder ausgelassenen Tag.
- Für den Hub: `daily_cipher` = `{date, status: open|solved|failed, attempts: "4/7", streak}`. `date` ist der Tag, an dem CIPHER zuletzt offen war: ist es nicht heute, gilt das Rätsel als offen.
- Speicher: `om_cipher_JJJJ-MM-TT`, `om_cipher_stats`, `om_cipher_unique`, `om_cipher_mute`. Training speichert nichts.
