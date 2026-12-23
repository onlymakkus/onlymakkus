// Kleiner Speicher im Browser. Ist er gesperrt, läuft das Spiel trotzdem.
const PRE = 'om_shard_';
export const read = (key) => { try { return localStorage.getItem(PRE + key); } catch { return null; } };
export const save = (key, value) => { try { localStorage.setItem(PRE + key, value); } catch { /* gesperrt */ } };
