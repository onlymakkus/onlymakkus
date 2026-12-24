// Globale Bestenliste. Dieselbe wie bei den anderen Spielen der Seite.
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* privater Modus */ } },
};

/** Angemeldetes Profil der Seite oder null */
export function profile() {
  try {
    const s = JSON.parse(store.get('om_profile_session') || 'null');
    return s?.id ? { id: s.id, name: s.displayName || s.name } : null;
  } catch { return null; }
}

// Laden und Speichern macht leaderboard-widget.js der Hauptseite (in index.html eingebunden).
function board() {
  if (!window.OMLeaderboard) throw new Error('Bestenliste nicht geladen');
  return window.OMLeaderboard;
}

export async function top(limit) {
  return board().top('cadet', { limit });
}

export async function save(name, score) {
  await board().submitScore('cadet', name, score);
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
