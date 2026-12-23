// Dauerhafter Fortschritt, im selben Format wie im alten Spiel. Angemeldet liegt er
// in der Supabase-Tabelle game_meta_progress, sonst nur in diesem Browser.
import { emptyMeta } from './upgrades.js';

const API = 'https://bsubsesbcxdaqofmkiqg.supabase.co/rest/v1/game_meta_progress';
const KEY = 'sb_publishable_fA2Dca6SVp0eB8k_WuqLrw_zplTnXBU'; // öffentlicher Schlüssel, wie auf den anderen Seiten
const GAME = 'schwarmkern';
const LOCAL = 'meta:schwarmkern', OWED = 'schwarmkern:offen', BEST = 'schwarmkern:best';
const GAINS = ['fragments', 'bruchstuecke', 'kernkristalle'];

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privater Modus */ } };

async function request(query, options = {}) {
  const r = await fetch(API + query, {
    ...options,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...options.headers },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`Fortschritt: HTTP ${r.status}`);
  return r;
}

export function cleanMeta(raw) {
  const m = emptyMeta();
  for (const k of GAINS) m[k] = Math.max(0, Number(raw?.[k]) || 0);
  for (const k of ['tiers', 'talentTiers']) if (raw?.[k] && typeof raw[k] === 'object') m[k] = { ...raw[k] };
  return m;
}

export function createSave() {
  const profile = read('om_profile_session');
  const id = profile?.id || null;
  const save = {
    meta: emptyMeta(),
    best: { time: 0, level: 1, kills: 0, ...read(BEST) },
    name: id ? profile.displayName || profile.name || 'Profil' : null,
    // ready: Kaufen ist nur erlaubt, wenn der echte Stand bekannt ist. Sonst
    // könnte ein leerer Stand den gespeicherten überschreiben.
    ready: false,

    async load() {
      if (!id) { save.meta = cleanMeta(read(LOCAL)); save.ready = true; return true; }
      try {
        const q = new URLSearchParams({ profile_id: `eq.${id}`, game_key: `eq.${GAME}`, select: 'data' });
        const rows = await (await request(`?${q}`)).json();
        save.meta = cleanMeta(rows[0]?.data);
        save.ready = true;
      } catch (e) {
        console.warn(e);
        save.ready = false;
        return false;
      }
      const owed = read(OWED);
      if (owed?.id === id) { // Beute aus Läufen ohne Verbindung nachtragen
        try { localStorage.removeItem(OWED); } catch { /* egal */ }
        await save.gain(owed);
      }
      return true;
    },
    async store() {
      if (!save.ready) return;
      write(LOCAL, save.meta);
      if (!id) return;
      try {
        await request('?on_conflict=profile_id,game_key', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ profile_id: id, game_key: GAME, data: save.meta, updated_at: new Date().toISOString() }),
        });
      } catch (e) { console.warn(e); }
    },
    /** Schreibt Beute gut. Ist der Stand unbekannt, wird sie für später gemerkt. */
    async gain(loot) {
      if (!save.ready && !(await save.load())) {
        const old = read(OWED), sum = { id };
        for (const k of GAINS) sum[k] = (loot[k] || 0) + (old?.id === id ? old[k] || 0 : 0);
        write(OWED, sum);
        return;
      }
      for (const k of GAINS) save.meta[k] += loot[k] || 0;
      await save.store();
    },
    /** true, wenn die Zeit ein neuer Rekord ist */
    record({ time, level, kills }) {
      const b = save.best, top = time > b.time;
      save.best = { time: Math.max(b.time, time), level: Math.max(b.level, level), kills: Math.max(b.kills, kills) };
      write(BEST, save.best);
      return top;
    },
  };
  return save;
}
