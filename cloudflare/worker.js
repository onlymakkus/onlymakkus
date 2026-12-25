// Highscore-API der OM Gaming Area auf Cloudflare Workers + D1.
//   GET  /scores?game=<id>&limit=20[&since=<ISO-Zeit>]
//   POST /scores   { game_id, player_name, score, profile_id? }
//   GET  /scores/count   (Zähler auf der Startseite)

// Erlaubte Spiele mit der höchsten glaubhaften Punktzahl. Neues Spiel = neue Zeile.
const GAMES = { snake: 500, flappy: 2000, blockblast: 100_000, tetris: 10_000_000, cadet: 100_000_000, getaway: 10_000_000 };
const ORIGINS = ['https://onlymakkus.de', 'https://www.onlymakkus.de'];
const MAX_NAME = 32;

// Hält die Supabase-Datenbank (Profile, Fitness) wach, siehe wrangler.toml.
const SUPABASE = 'https://bsubsesbcxdaqofmkiqg.supabase.co/rest/v1/snake_scores?select=id&limit=1';
const SUPABASE_KEY = 'sb_publishable_fA2Dca6SVp0eB8k_WuqLrw_zplTnXBU'; // öffentlicher Schlüssel, wie auf der Seite

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = [...ORIGINS, ...(env.EXTRA_ORIGINS || '').split(',')].includes(origin);
    const headers = {
      'Access-Control-Allow-Origin': allowed ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    const json = (data, status = 200) => Response.json(data, { status, headers });
    const url = new URL(request.url);

    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
      if (url.pathname === '/scores/count' && request.method === 'GET') {
        return json({ count: await env.DB.prepare('SELECT COUNT(*) AS n FROM scores').first('n') });
      }
      if (url.pathname !== '/scores') return json({ error: 'Nicht gefunden' }, 404);
      if (request.method === 'GET') return await list(url.searchParams, env, json);
      if (request.method === 'POST') {
        // Browser schicken bei POST immer die Herkunft mit, fremde Seiten dürfen nicht schreiben.
        if (!allowed) return json({ error: 'Herkunft nicht erlaubt' }, 403);
        return await save(request, env, json);
      }
      return json({ error: 'Methode nicht erlaubt' }, 405);
    } catch (error) {
      console.error(error);
      return json({ error: 'Serverfehler' }, 500);
    }
  },

  async scheduled() {
    const r = await fetch(SUPABASE, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
    if (!r.ok) console.error(`Supabase Keep-alive: HTTP ${r.status}`);
  },
};

async function list(params, env, json) {
  const game = params.get('game');
  if (!Object.hasOwn(GAMES, game)) return json({ error: 'Unbekanntes Spiel' }, 400);
  const limit = Math.min(Math.max(Math.trunc(Number(params.get('limit'))) || 20, 1), 100);
  const since = new Date(params.get('since') || 0);
  if (Number.isNaN(since.getTime())) return json({ error: 'since ist keine Zeit' }, 400);
  const { results } = await env.DB.prepare(
    `SELECT id, player_name, score, profile_id, created_at FROM scores
     WHERE game_id = ?1 AND created_at >= ?2 ORDER BY score DESC, id ASC LIMIT ?3`,
  ).bind(game, since.toISOString(), limit).all();
  return json(results);
}

async function save(request, env, json) {
  const text = await request.text();
  if (text.length > 1000) return json({ error: 'Zu groß' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'Kein JSON' }, 400); }
  const { game_id, player_name, score, profile_id } = body ?? {};

  if (typeof game_id !== 'string' || !Object.hasOwn(GAMES, game_id)) return json({ error: 'Unbekanntes Spiel' }, 400);
  // Steuerzeichen und unsichtbare Richtungszeichen raus
  const name = typeof player_name === 'string' ? player_name.replace(/[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, '').trim() : '';
  if (!name || name.length > MAX_NAME) return json({ error: `Name: 1 bis ${MAX_NAME} Zeichen` }, 400);
  if (!Number.isInteger(score) || score < 1 || score > GAMES[game_id]) return json({ error: 'Punktzahl nicht plausibel' }, 400);
  const profile = profile_id == null ? null : String(profile_id);
  if (profile && profile.length > 64) return json({ error: 'profile_id zu lang' }, 400);

  const row = await env.DB.prepare(
    'INSERT INTO scores (game_id, player_name, score, profile_id) VALUES (?1, ?2, ?3, ?4) RETURNING id, player_name, score, profile_id, created_at',
  ).bind(game_id, name, score, profile).first();
  return json(row, 201);
}
