// Spielstand im Browser. Ohne Speicherzugriff (privater Modus) läuft das Spiel trotzdem.
const KEY = 'om_rover9_stand', MUTE = 'om_rover9_stumm';
const VERSION = 1;

export const fresh = () => ({
  v: VERSION, x: null, y: null, hp: 6, scrap: 0,
  up: { pulse: 0, emp: 0, magnet: 0, cell: 0 },
  relays: [false, false, false], orbs: [], moss: [], scans: [],
  intro: false,
  mug: 0, // 0 offen, 1 gesucht, 2 gefunden, 3 zurückgebracht
  garden: 0, // 0 offen, 1 läuft, 2 belohnt
  bed: false, // Beet ist schleimfrei
  piep: 0, // 0 verirrt, 1 um Hilfe gebeten, 2 begleitet dich
  met: false, boss: false, done: false,
  time: 0, kills: 0, beams: 0,
});

const count = (v, max) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
const ids = (v, max) => (Array.isArray(v) ? [...new Set(v)].filter((n) => Number.isInteger(n) && n >= 0 && n < max) : []);

/** Prüft jeden Wert einzeln, damit ein beschädigter Stand nie das Spiel blockiert. */
export function clean(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== VERSION) return null;
  const s = fresh(), up = raw.up || {};
  s.up = { pulse: count(up.pulse, 2), emp: count(up.emp, 2), magnet: count(up.magnet, 1), cell: count(up.cell, 2) };
  s.hp = Math.max(1, count(raw.hp, 6 + s.up.cell * 2));
  s.scrap = count(raw.scrap, 9999);
  s.relays = [0, 1, 2].map((i) => raw.relays?.[i] === true);
  s.orbs = ids(raw.orbs, 6);
  s.moss = ids(raw.moss, 7);
  s.scans = Array.isArray(raw.scans) ? raw.scans.filter((n) => typeof n === 'string').slice(0, 20) : [];
  s.mug = count(raw.mug, 3);
  s.garden = count(raw.garden, 2);
  s.piep = count(raw.piep, 2);
  for (const k of ['intro', 'bed', 'met', 'boss', 'done']) s[k] = raw[k] === true;
  s.time = Math.max(0, Number(raw.time) || 0);
  s.kills = count(raw.kills, 1e6);
  s.beams = count(raw.beams, 1e6);
  if (Number.isFinite(raw.x) && Number.isFinite(raw.y)) { s.x = raw.x; s.y = raw.y; }
  return s;
}

export function load() {
  try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return null; }
}
export function store(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch { return false; }
}
export function wipe() {
  try { localStorage.removeItem(KEY); } catch { /* privater Modus */ }
}
export function loadMute() {
  try { return localStorage.getItem(MUTE) === '1'; } catch { return false; }
}
export function storeMute(on) {
  try { localStorage.setItem(MUTE, on ? '1' : '0'); } catch { /* privater Modus */ }
}
