// Eigener Rekord und Ton auf diesem Gerät. Die globale Bestenliste zeigt om-overlay.js.
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* privater Modus */ } },
};

export const record = () => Number(store.get('om_cadet_rekord')) || 0;
/** Merkt sich den eigenen Rekord und sagt, ob es einer war. */
export function keep(score) {
  if (score <= record()) return false;
  store.set('om_cadet_rekord', String(score));
  return true;
}
export const muted = () => store.get('om_cadet_stumm') === '1';
export const setMuted = (yes) => store.set('om_cadet_stumm', yes ? '1' : '0');
