// Globale Bestenliste. Liegt wie bei den anderen Spielen der Seite in der
// Supabase-Tabelle snake_scores, Tetris erkennt man am Präfix „TT:“.
const API = 'https://bsubsesbcxdaqofmkiqg.supabase.co/rest/v1/snake_scores';
const KEY = 'sb_publishable_fA2Dca6SVp0eB8k_WuqLrw_zplTnXBU'; // öffentlicher Schlüssel, wie auf den anderen Seiten
const PREFIX = 'TT:';
// Neustart der Liste: Einträge des alten Tetris bleiben gespeichert, zählen aber
// nicht mehr mit, weil es dort viel weniger Punkte gab.
const SINCE = '2026-12-23T08:20:58Z';
const NAME = 'tt_name';
export const NAME_LENGTH = 20;

async function request(query, options = {}) {
  const r = await fetch(API + query, {
    ...options,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...options.headers },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`Bestenliste: HTTP ${r.status}`);
  return r;
}

/** Angemeldetes Profil der Seite oder null */
export function profile() {
  try {
    const s = JSON.parse(localStorage.getItem('om_profile_session') || 'null');
    return s?.id ? { id: s.id, name: s.displayName || s.name } : null;
  } catch { return null; }
}

export function lastName() {
  try { return localStorage.getItem(NAME) || ''; } catch { return ''; }
}

export async function top(limit) {
  const query = new URLSearchParams({ select: 'name,score', name: `like.${PREFIX}*`, created_at: `gte.${SINCE}`, order: 'score.desc,id.asc', limit });
  const rows = await (await request(`?${query}`)).json();
  return rows.map((r) => ({ name: String(r.name).slice(PREFIX.length), score: r.score }));
}

export async function save(name, score) {
  const p = profile();
  const row = { name: PREFIX + (p?.name || name), score };
  if (p) row.profile_id = p.id;
  await request('', { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'return=minimal' } });
  if (!p) try { localStorage.setItem(NAME, name); } catch { /* privater Modus */ }
}
