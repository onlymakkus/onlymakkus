// Globale Bestenliste. Liegt wie bei den anderen Spielen der Seite in der
// Supabase-Tabelle snake_scores, den Flipper erkennt man am Präfix „PB:“.
const API = 'https://bsubsesbcxdaqofmkiqg.supabase.co/rest/v1/snake_scores';
const KEY = 'sb_publishable_fA2Dca6SVp0eB8k_WuqLrw_zplTnXBU'; // öffentlicher Schlüssel, wie auf den anderen Seiten
const PREFIX = 'PB:';
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* privater Modus */ } },
};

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
    const s = JSON.parse(store.get('om_profile_session') || 'null');
    return s?.id ? { id: s.id, name: s.displayName || s.name } : null;
  } catch { return null; }
}

export async function top(limit) {
  const query = new URLSearchParams({ select: 'name,score', name: `like.${PREFIX}*`, order: 'score.desc,id.asc', limit });
  const rows = await (await request(`?${query}`)).json();
  return rows.map((r) => ({ name: String(r.name).slice(PREFIX.length), score: r.score }));
}

export async function save(name, score) {
  const p = profile();
  const row = { name: PREFIX + (p?.name || name), score };
  if (p) row.profile_id = p.id;
  await request('', { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'return=minimal' } });
  if (!p) store.set('om_cadet_name', name);
}

export const lastName = () => store.get('om_cadet_name') || '';
export const record = () => Number(store.get('om_cadet_rekord')) || 0;
/** Merkt sich den eigenen Rekord und sagt, ob es einer war. */
export function keep(score) {
  if (score <= record()) return false;
  store.set('om_cadet_rekord', String(score));
  return true;
}
export const muted = () => store.get('om_cadet_stumm') === '1';
export const setMuted = (yes) => store.set('om_cadet_stumm', yes ? '1' : '0');
