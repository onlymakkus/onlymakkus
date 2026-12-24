// Globale Bestenliste. Dieselbe wie bei den anderen Spielen der Seite.
const NAME = 'tt_name';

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

// Laden und Speichern macht leaderboard-widget.js der Hauptseite (in index.html eingebunden).
function board() {
  if (!window.OMLeaderboard) throw new Error('Bestenliste nicht geladen');
  return window.OMLeaderboard;
}

export async function top(limit) {
  return board().top('tetris', { limit });
}

export async function save(name, score) {
  await board().submitScore('tetris', name, score);
}
