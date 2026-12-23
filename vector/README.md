# VECTOR

Tägliches Winkelraten auf dem Radar. Reines HTML, CSS und JavaScript (ES-Module), kein Build und kein Backend. Läuft unter `/vector/`.

```sh
python3 -m http.server   # im Hauptordner, dann http://localhost:8000/vector/
cd vector && npm test    # Regeln, Kalender, Serie, Teilen-Text
```

- Das Rätsel entsteht aus dem Datum (Ortszeit): Winkel 1–359° und Startrichtung von Schenkel A. `EPOCH` in `src/game.js` ist VECTOR #1.
- Gemessen wird gegen den Uhrzeigersinn von A aus. Treffer bis 3° Abweichung, vier Versuche.
- Während der Runde gibt es nur Richtung und Stufe (`LEVELS`), Gradzahlen erst nach Rundenende, sonst wäre die Lösung ausrechenbar.
- Die Eingabe wird nie vorab auf dem Radar gezeigt, sonst könnte man den Winkel einfach abgleichen.
- Speicher: `om_vector_JJJJ-MM-TT` (Stand des Tages), `om_vector_stats` (Serie), `om_vector_muted`. Der Hub liest den Tagesstand mit.
- Für den Gaming-Hub: `daily_vector` = `{ date, status: "open" | "solved" | "failed", attempts: "2/4", streak }`. Ist `date` älter als gestern, ist auch die Serie verfallen.
- Training zählt nicht für Serie und Statistik.
