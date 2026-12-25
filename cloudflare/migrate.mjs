// Holt die bisherigen Highscores aus Supabase und schreibt import.sql für D1.
// Beliebig oft ausführbar, schon vorhandene Einträge werden übersprungen.
import { writeFileSync } from 'node:fs';

const API = 'https://bsubsesbcxdaqofmkiqg.supabase.co/rest/v1/snake_scores?select=*&order=id.asc';
const KEY = 'sb_publishable_fA2Dca6SVp0eB8k_WuqLrw_zplTnXBU'; // öffentlicher Schlüssel, wie auf der Seite
const PREFIX = { 'BB:': 'blockblast', 'TT:': 'tetris', 'FB:': 'flappy', 'PB:': 'cadet', 'GA:': 'getaway' };
const text = (value) => (value == null ? 'NULL' : `'${String(value).replace(/\0/g, '').replace(/'/g, "''")}'`);

const rows = [];
for (let from = 0; ; from += 1000) {
  const r = await fetch(API, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Range: `${from}-${from + 999}` } });
  if (!r.ok) throw new Error(`Supabase: HTTP ${r.status}`);
  const page = await r.json();
  rows.push(...page);
  if (page.length < 1000) break;
}

const sql = rows.map((row) => {
  const prefix = Object.keys(PREFIX).find((p) => row.name.startsWith(p));
  const game = text(prefix ? PREFIX[prefix] : 'snake');
  const name = text(prefix ? row.name.slice(prefix.length) : row.name);
  const score = Math.trunc(Number(row.score)) || 0;
  const created = text(new Date(row.created_at).toISOString());
  // Alte Einträge bekommen IDs weit unter null: sie kollidieren nie mit neuen und behalten ihre Reihenfolge.
  const id = Number(row.id) - 1_000_000_000;
  // Nach der Umstellung landen Ergebnisse angemeldeter Spieler auch in Supabase, die nicht doppelt holen
  return `INSERT OR IGNORE INTO scores (id, game_id, player_name, score, profile_id, created_at) SELECT ${id}, ${game}, ${name}, ${score}, ${text(row.profile_id)}, ${created}`
    + ` WHERE NOT EXISTS (SELECT 1 FROM scores WHERE id > 0 AND game_id = ${game} AND player_name = ${name} AND score = ${score} AND abs(julianday(created_at) - julianday(${created})) < 0.01);`;
});
writeFileSync(new URL('import.sql', import.meta.url), sql.join('\n') + '\n');
console.log(`${rows.length} Einträge in import.sql geschrieben.`);
