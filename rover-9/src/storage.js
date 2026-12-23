// Spielstand im Browser. Ohne Speicherzugriff (privater Modus) läuft das Spiel trotzdem.
const KEY = 'om_rover9_stand', MUTE = 'om_rover9_stumm';
const VERSION = 2;
/** Höchste Ausbaustufe je Werkzeug */
export const TIERS = { pulse: 3, emp: 3, magnet: 3, cell: 3, dash: 3, frost: 2, hammer: 2, gun: 2 };
export const TOOLS = ['emp', 'frost', 'hammer', 'gun'];
export const CELLS = 3;

const zeros = (keys, v = 0) => Object.fromEntries(keys.map((k) => [k, v]));
export const fresh = () => ({
  v: VERSION, x: null, y: null, hp: CELLS * 2, scrap: 0,
  currentSector: 1, unlockedSectors: 1,
  upgradeTiers: zeros(Object.keys(TIERS)),
  tools: zeros(TOOLS, false), // gefundene oder verdiente Werkzeuge
  parts: { kryo: 0, alloy: 0 },
  flags: {}, // Aufgaben, Tore, Bosse, Leuchttürme
  got: [], // eingesammelte Fundstücke und geöffnete Kisten
  logs: [],
  time: 0, kills: 0, beams: 0,
});

const count = (v, max) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
const names = (v, max) => (Array.isArray(v) ? [...new Set(v.filter((n) => typeof n === 'string' && n.length < 40))].slice(0, max) : []);

/** Stand der ersten Fassung (nur der Mond) in das neue Format übertragen */
export function migrate(old) {
  const s = fresh(), up = old.up || {}, relays = [0, 1, 2].map((i) => old.relays?.[i] === true);
  for (const k of ['x', 'y', 'hp', 'scrap', 'time', 'kills', 'beams']) s[k] = old[k];
  // Den Blaster gab es früher zu kaufen: Stufe 1 war das Freischalten, Stufe 2 ist heute die erste Verbesserung.
  s.tools.emp = count(up.emp, 2) > 0 || count(old.garden, 2) === 2 || (relays[0] && relays[1]);
  Object.assign(s.upgradeTiers, { pulse: count(up.pulse, 2), emp: Math.max(0, count(up.emp, 2) - 1), magnet: count(up.magnet, 1), cell: count(up.cell, 2) });
  const list = (v) => (Array.isArray(v) ? v : []);
  s.got = [...list(old.orbs).map((i) => `orb${i}`), ...list(old.moss).map((i) => `moss${i}`), ...list(old.scans).map((id) => `scan:${id}`), ...(count(old.mug, 3) >= 2 ? ['mug'] : [])];
  s.flags = { intro: +(old.intro === true), mug: count(old.mug, 3), garden: count(old.garden, 2), bed: +(old.bed === true), piep: count(old.piep, 2), met1: +(old.met === true), boss1: +(old.boss === true), lit1: +(old.done === true) };
  relays.forEach((on, i) => { s.flags[`relay${i}`] = +on; });
  if (old.done === true) s.unlockedSectors = 2;
  return s;
}

/** Prüft jeden Wert einzeln, damit ein beschädigter Stand nie das Spiel blockiert. */
export function clean(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.v === 1) raw = migrate(raw);
  if (raw.v !== VERSION) return null;
  const s = fresh();
  for (const k in TIERS) s.upgradeTiers[k] = count(raw.upgradeTiers?.[k], TIERS[k]);
  for (const k of TOOLS) s.tools[k] = raw.tools?.[k] === true;
  for (const k in s.parts) s.parts[k] = count(raw.parts?.[k], 99);
  s.hp = Math.max(1, count(raw.hp, (CELLS + s.upgradeTiers.cell) * 2));
  s.scrap = count(raw.scrap, 99999);
  s.unlockedSectors = Math.max(1, count(raw.unlockedSectors, 4));
  s.currentSector = Math.min(s.unlockedSectors, Math.max(1, count(raw.currentSector, 4)));
  if (raw.flags && typeof raw.flags === 'object') for (const [k, v] of Object.entries(raw.flags).slice(0, 80)) if (k.length < 30 && Number.isFinite(v)) s.flags[k] = count(v, 99);
  s.got = names(raw.got, 200);
  s.logs = names(raw.logs, 40);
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
