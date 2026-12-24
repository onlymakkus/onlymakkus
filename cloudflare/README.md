# Highscores auf Cloudflare (Workers + D1)

Solange `WORKER_URL` in `../leaderboard-widget.js` leer ist, läuft alles wie bisher über Supabase.
Alle Befehle in diesem Ordner ausführen (Node 22).

## In 5 Schritten (wrangler)

1. **Anmelden** (kostenloses Konto reicht): `npx wrangler login`
2. **Datenbank anlegen:** `npx wrangler d1 create om-scores`, die angezeigte `database_id` in `wrangler.toml` eintragen.
3. **Tabelle und alte Highscores einspielen:**
   ```
   npx wrangler d1 execute om-scores --remote --file schema.sql
   node migrate.mjs
   npx wrangler d1 execute om-scores --remote --file import.sql
   ```
4. **Veröffentlichen:** `npx wrangler deploy`. Die Adresse `https://om-scores.<dein-name>.workers.dev` kopieren.
5. **Umschalten:** Adresse in `leaderboard-widget.js` bei `WORKER_URL` eintragen, in `datenschutz.html` Cloudflare ergänzen, committen.
   Danach noch einmal `node migrate.mjs` und den Import aus Schritt 3, damit nichts aus der Zwischenzeit fehlt.

## Ohne Terminal (Dashboard)

D1-Datenbank `om-scores` anlegen und `schema.sql` in ihrer Konsole ausführen. Worker `om-scores` anlegen, `worker.js`
einfügen, unter *Bindings* die Datenbank als `DB` verbinden, unter *Triggers* den Cron `0 */6 * * *` setzen, dann Schritt 5.
Die alten Highscores brauchen `node migrate.mjs` (danach den Inhalt von `import.sql` in die Konsole kopieren).

## Gut zu wissen

- Neues Spiel: in `GAMES` in `worker.js` **und** in `leaderboard-widget.js` eintragen.
- Der Cron fragt alle 6 Stunden bei Supabase an, damit Profile und Fitness-Bereich nicht pausieren.
- Gaming-Erfolge zählt Supabase. Ergebnisse angemeldeter Spieler gehen deshalb zusätzlich dorthin.
- Eintrag löschen: in der D1-Konsole `DELETE FROM scores WHERE id = …;`
- Der Schutz ist bewusst klein (Herkunft, Länge, Höchstwert). Wer will, kann trotzdem Fantasiewerte schicken.
