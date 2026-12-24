-- Highscores aller Spiele. profile_id ist leer bei Gästen und nur für das DU-Badge da.
CREATE TABLE IF NOT EXISTS scores (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id     TEXT    NOT NULL,
  player_name TEXT    NOT NULL,
  score       INTEGER NOT NULL,
  profile_id  TEXT,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS scores_top ON scores (game_id, score DESC, id);
