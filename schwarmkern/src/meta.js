// Kern-Labor: dauerhafte Verbesserungen und Meilensteine. Ohne DOM und ohne Speicher.
import { LAB, HEADSTART } from './balance.js';
import { ARMS } from './upgrades.js';

const pct = (n) => `${Math.round(n * 100)}\u00a0%`;

export const TRACKS = [
  { key: 'armor', name: 'Kern-Panzerung', icon: 'hp', what: 'Maximale Integrität', value: (t) => `+${pct(LAB.armor.step * t)}` },
  { key: 'reactor', name: 'Reaktor-Ausgang', icon: 'reactor', what: 'Schaden aller Waffen', value: (t) => `+${pct(LAB.reactor.step * t)}` },
  { key: 'cooling', name: 'Kühlsystem', icon: 'coolant', what: 'Abklingzeit der Skills 1, 2 und 3', value: (t) => `−${pct(LAB.cooling.step * t)}` },
  { key: 'magnet', name: 'Magnet-Feld', icon: 'pickup', what: 'Aufnahmeradius und Splitter-Chance', value: (t) => `+${pct(LAB.magnet.step * t)} und +${pct(LAB.magnet.drop * t)}` },
  { key: 'shield', name: 'Schwarm-Schild', icon: 'shield', what: 'Notfall-Schild, lädt zu jeder Welle voll auf', value: (t) => `${LAB.shield.step * t} Schaden` },
  { key: 'luck', name: 'Glück', icon: 'luck', what: `Chance auf seltene Karten, ab Stufe ${HEADSTART} eine Karte zum Start`, value: (t) => `+${pct(LAB.luck.step * t)}` },
];

// Einmalige Ziele. `weapon` schaltet eine Startwaffe frei, `bonus` gilt dauerhaft.
export const MILESTONES = [
  { key: 'wave5', name: 'Welle 5 erreicht', done: (s) => s.best.wave >= 5, reward: '+5 Integrität', bonus: (b) => { b.hp += 5; } },
  { key: 'boss1', name: 'Erster Boss besiegt', done: (s) => s.totals.bosses >= 1, reward: 'Startwaffe Orbitalsägen', weapon: 'saw' },
  { key: 'evo1', name: 'Erste Evolution', done: (s) => s.totals.evolutions >= 1, reward: '+5\u00a0% Feuerrate', bonus: (b) => { b.rate += 0.05; } },
  { key: 'wave10', name: 'Welle 10 erreicht', done: (s) => s.best.wave >= 10, reward: 'Startwaffe Ketten-Blitz', weapon: 'chain' },
  { key: 'overload3', name: '3 Überladungs-Wellen überstanden', done: (s) => s.totals.overloads >= 3, goal: 3, now: (s) => s.totals.overloads, reward: '+10\u00a0% Splitter-Chance', bonus: (b) => { b.drop += 0.1; } },
  { key: 'elite25', name: '25 Elite-Gegner zerstört', done: (s) => s.totals.elites >= 25, goal: 25, now: (s) => s.totals.elites, reward: 'Startwaffe Railgun', weapon: 'rail' },
  { key: 'queen1', name: 'Erste Königin besiegt', done: (s) => s.totals.queens >= 1, reward: 'Startwaffe Kryo-Feld', weapon: 'kryo' },
  { key: 'kills10k', name: '10.000 Gegner zerstört', done: (s) => s.totals.kills >= 10000, goal: 10000, now: (s) => s.totals.kills, reward: '+5\u00a0% Schaden', bonus: (b) => { b.dmg += 0.05; } },
  { key: 'wave15', name: 'Welle 15 erreicht', done: (s) => s.best.wave >= 15, reward: 'Startwaffe Splitter-Drohne', weapon: 'turret' },
  { key: 'wave20', name: 'Welle 20 erreicht', done: (s) => s.best.wave >= 20, reward: '+4\u00a0% kritische Treffer', bonus: (b) => { b.crit += 0.04; } },
];

export const emptyLab = () => ({ v: 1, splinters: 0, tracks: {}, milestones: {}, start: 'plasma', totals: { runs: 0, kills: 0, elites: 0, bosses: 0, queens: 0, overloads: 0, evolutions: 0 }, best: { wave: 0, time: 0, kills: 0 } });

const whole = (n, max = 1e9) => Math.min(max, Math.max(0, Math.floor(Number(n)) || 0));
/** Macht aus gespeicherten Daten einen gültigen Stand, auch wenn etwas fehlt oder kaputt ist. */
export function cleanLab(raw) {
  const s = emptyLab();
  if (!raw || typeof raw !== 'object') return s;
  s.splinters = whole(raw.splinters);
  for (const { key } of TRACKS) { const t = whole(raw.tracks?.[key], LAB[key].costs.length); if (t) s.tracks[key] = t; }
  for (const { key } of MILESTONES) if (raw.milestones?.[key]) s.milestones[key] = true;
  for (const part of ['totals', 'best']) for (const k in s[part]) s[part][k] = whole(raw[part]?.[k]);
  if (startWeapons(s).includes(raw.start)) s.start = raw.start;
  return s;
}

export const nextCost = (s, key) => LAB[key].costs[s.tracks[key] || 0] ?? null;
export function buy(s, key) {
  const cost = nextCost(s, key);
  if (cost === null || s.splinters < cost) return false;
  s.splinters -= cost;
  s.tracks[key] = (s.tracks[key] || 0) + 1;
  return true;
}
export const startWeapons = (s) => ['plasma', ...MILESTONES.filter((m) => m.weapon && s.milestones[m.key]).map((m) => m.weapon)];
export const unlockName = (key) => { const m = MILESTONES.find((x) => x.weapon === key); return { weapon: ARMS[key].name, by: m?.name }; };

/** Dauerhafte Boni als Grundlage für einen Lauf */
export function labMods(s) {
  const t = (k) => s.tracks[k] || 0, b = { hp: 0, rate: 1, dmg: 1 + LAB.reactor.step * t('reactor'), crit: 0, drop: 1 + LAB.magnet.drop * t('magnet') };
  for (const m of MILESTONES) if (m.bonus && s.milestones[m.key]) m.bonus(b);
  const out = { hull: 1 + LAB.armor.step * t('armor'), hp: b.hp, rate: b.rate, dmg: b.dmg, drop: b.drop, cd: 1 - LAB.cooling.step * t('cooling'), pickup: 1 + LAB.magnet.step * t('magnet'), shield: LAB.shield.step * t('shield'), luck: LAB.luck.step * t('luck'), bonusCrit: b.crit };
  return out;
}

/** Verbucht einen Lauf und liefert neue Meilensteine und Rekord. */
export function settle(s, { splinters, time, kills, tally }) {
  const record = tally.wave > s.best.wave || (tally.wave === s.best.wave && time > s.best.time);
  s.splinters += splinters;
  s.totals.runs++;
  s.totals.kills += kills;
  for (const k of ['elites', 'bosses', 'queens', 'overloads', 'evolutions']) s.totals[k] += tally[k];
  if (record) { s.best.wave = tally.wave; s.best.time = Math.floor(time); }
  s.best.kills = Math.max(s.best.kills, kills);
  const fresh = MILESTONES.filter((m) => !s.milestones[m.key] && m.done(s));
  for (const m of fresh) s.milestones[m.key] = true;
  return { record, fresh };
}
