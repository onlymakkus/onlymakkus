// Alle Stellschrauben des Spiels an einem Ort. Hier steht nur, wie stark, wie schnell
// und wie teuer etwas ist. Wie es funktioniert, steht in den anderen Modulen.
import { HOT, TOXIN, VIOLET, ICE, RED, AMBER } from './colors.js';

// ---------- Wellen ----------
export const WAVES = {
  boss: 5, // jede wievielte Welle ein Boss kommt
  peaks: (w) => (w === 1 ? 2 : 3), // Schübe je Welle
  size: (w) => (w === 1 ? 14 : Math.min(320, Math.round(14 + 6.5 * w + 0.85 * w * w))), // Gegner je Schub
  arrive: 5, // Sekunden, über die ein Schub eintrifft
  calm: 3.5, // Atempause zwischen zwei Schüben
  rest: 4, // Pause zwischen zwei Wellen
  patience: 13, // so lange wartet der nächste Schub höchstens auf Trödler
  enough: 0.22, // unter diesem Anteil Überlebender gilt ein Schub als gebrochen
  escort: (w) => 2.5 + w * 0.32, // Begleiter pro Sekunde während eines Bosskampfs
  escortMax: (w) => 16 + w * 3,
};
export const isBossWave = (w) => w % WAVES.boss === 0;
export const isQueenWave = (w) => w % (WAVES.boss * 2) === 0;

/** Zähigkeit, Schaden und Tempo der Gegner in Welle w */
export const SCALE = {
  hp: (w) => 1 + (w - 1) * 0.2 + (w - 1) ** 2 * 0.05,
  dmg: (w) => 0.8 + (w - 1) * 0.1,
  speed: (w) => 1 + Math.min(0.42, (w - 1) * 0.03),
};
export const OVERLOAD = { strength: 1.3, splinters: 1.6 };

// ---------- Gegner ----------
export const MAX_ENEMIES = 1000;
export const CAGE = 540; // Radius des Kraftfelds im Bosskampf
// share: Anteil am Nachschub ab Welle `from`, wächst je Welle um `grow`. drop: Chance auf einen Kern-Splitter.
export const TYPES = {
  crawler: { r: 9, hp: 9, speed: 128, dmg: 9, xp: 2, share: 60, from: 1, grow: 0, drop: 0.004, color: TOXIN, goo: 0, stride: 26 },
  drohne: { r: 10, hp: 13, speed: 158, dmg: 10, xp: 3, share: 12, from: 2, grow: 0.4, drop: 0.008, color: AMBER, goo: 2, stride: 12, fly: 14 },
  sprinter: { r: 11, hp: 22, speed: 150, dmg: 0, xp: 6, share: 5, from: 2, grow: 0.6, drop: 0.015, color: RED, goo: 2, stride: 12, fly: 12 },
  spitter: { r: 15, hp: 30, speed: 105, dmg: 10, xp: 8, share: 4.5, from: 3, grow: 0.5, drop: 0.02, color: RED, goo: 1, stride: 34 },
  stalker: { r: 14, hp: 30, speed: 146, dmg: 14, xp: 7, share: 5, from: 4, grow: 0.7, drop: 0.012, color: VIOLET, goo: 1, stride: 46 },
  koloss: { r: 28, hp: 150, speed: 58, dmg: 26, xp: 26, share: 1.6, from: 4, grow: 0.3, drop: 0.05, color: ICE, goo: 1, stride: 52, big: true },
  panzer: { r: 14, hp: 52, speed: 100, dmg: 15, xp: 8, share: 7, from: 6, grow: 1.4, drop: 0.012, color: HOT, goo: 2, stride: 34 },
  brueter: { r: 26, hp: 115, speed: 60, dmg: 20, xp: 20, share: 1.8, from: 7, grow: 0.25, drop: 0.04, color: TOXIN, goo: 0, stride: 48, big: true },
  mech: { r: 44, hp: 1500, speed: 84, dmg: 26, xp: 110, color: RED, goo: 2, stride: 90, boss: true },
  queen: { r: 66, hp: 6200, speed: 66, dmg: 30, xp: 300, color: VIOLET, goo: 1, stride: 110, boss: true },
};
export const HORDE = ['crawler', 'drohne', 'sprinter', 'spitter', 'stalker', 'koloss', 'panzer', 'brueter'];
export const AI = {
  spitter: { range: 330, aim: 1.15, lock: 0.35, pause: 2.6, shot: 640, dmg: 17 },
  sprinter: { sight: 270, fuse: 0.7, dash: 600, time: 0.75, blast: 82, dmg: 27 },
  shield: { front: 0.18, rail: 0.55, weak: 1.6, arc: 1.15, turn: 1.3 }, // arc: halber Winkel des Schilds
};
export const ELITE = {
  from: 5,
  count: (w) => (w < 5 ? 0 : Math.min(7, 2 + Math.floor((w - 5) / 2))),
  size: 1.4, hp: 5, shield: 0.5, dmg: 1.4, speed: 1.05, xp: 5, splinters: 3,
};
export const BOSS = {
  hp: (tier) => 1 + (tier - 1) * 2.1, // tier: der wievielte Boss dieser Art
  dmg: (tier) => 1 + (tier - 1) * 0.18,
  splinters: (wave) => 8 + wave * 1.4,
  guard: 1.5, // Sekunden fast unverwundbar beim Phasenwechsel
};

// ---------- Spieler ----------
export const PLAYER = { hp: 100, speed: 228, pickup: 80, crit: 0.05, critDmg: 2, xp0: 18, nextXp: (n) => Math.floor(n * 1.17 + 9), safe: 0.3 };
export const SLOTS = { weapons: 4, passives: 5 };

// ---------- Waffen: Werte je Stufe, zuletzt die Evolution ----------
export const WEAPONS = {
  plasma: {
    levels: [{ dmg: 12, cd: 0.42, shots: 1, pierce: 0 }, { dmg: 16, cd: 0.38, shots: 1, pierce: 0 }, { dmg: 17, cd: 0.38, shots: 2, pierce: 0 }, { dmg: 21, cd: 0.35, shots: 2, pierce: 1 }, { dmg: 25, cd: 0.33, shots: 3, pierce: 1 }],
    evo: { dmg: 44, cd: 0.4, shots: 3, pierce: 0, blast: 78 },
  },
  saw: {
    levels: [{ dmg: 11, count: 2, radius: 78 }, { dmg: 15, count: 2, radius: 80 }, { dmg: 17, count: 3, radius: 84 }, { dmg: 21, count: 4, radius: 88 }, { dmg: 26, count: 5, radius: 94 }],
    evo: { dmg: 42, count: 9, radius: 104 }, spin: 2.3,
  },
  chain: {
    levels: [{ dmg: 18, cd: 1.7, jumps: 3 }, { dmg: 23, cd: 1.6, jumps: 4 }, { dmg: 30, cd: 1.5, jumps: 4 }, { dmg: 37, cd: 1.4, jumps: 5 }, { dmg: 46, cd: 1.25, jumps: 6 }],
    evo: { dmg: 66, cd: 0.95, jumps: 14, blast: 52 },
  },
  rail: {
    levels: [{ dmg: 55, cd: 2.4, width: 13 }, { dmg: 74, cd: 2.3, width: 14 }, { dmg: 98, cd: 2.1, width: 16 }, { dmg: 128, cd: 2, width: 18 }, { dmg: 165, cd: 1.8, width: 20 }],
    evo: { dmg: 330, cd: 1.5, width: 40 }, length: 860,
  },
  kryo: {
    levels: [{ dmg: 5, radius: 112, slow: 0.28 }, { dmg: 8, radius: 122, slow: 0.33 }, { dmg: 12, radius: 134, slow: 0.38 }, { dmg: 17, radius: 146, slow: 0.43 }, { dmg: 23, radius: 158, slow: 0.48 }],
    evo: { dmg: 46, radius: 205, slow: 0.58, freeze: 0.9 }, freezeEvery: 3,
  },
  turret: {
    levels: [{ dmg: 11, cd: 0.6, count: 1 }, { dmg: 15, cd: 0.55, count: 1 }, { dmg: 16, cd: 0.55, count: 2 }, { dmg: 21, cd: 0.5, count: 2 }, { dmg: 24, cd: 0.46, count: 3 }],
    evo: { dmg: 33, cd: 0.36, count: 6 },
  },
};
export const EVOLVE_AT = 5;
export const RARE = { base: 0.08, steps: 2 }; // seltene Karten zählen für zwei Stufen

// ---------- Aktive Skills ----------
export const SKILLS = {
  emp: { cd: 14, radius: 330, dmg: 22, force: 620, stun: 1.3, boss: 0.9 },
  over: { cd: 26, time: 5, rate: 2 },
  stasis: { cd: 42, time: 4.5, radius: 350, slow: 0.78, heal: 0.2 },
};

// ---------- Kern-Labor ----------
// costs: Preis je Stufe in Kern-Splittern
export const LAB = {
  armor: { step: 0.14, costs: [12, 28, 55, 95, 150] },
  reactor: { step: 0.09, costs: [14, 32, 62, 105, 165] },
  cooling: { step: 0.06, costs: [12, 28, 55, 95, 150] },
  magnet: { step: 0.2, drop: 0.12, costs: [10, 24, 48, 82, 130] },
  shield: { step: 14, costs: [15, 34, 65, 110, 170] },
  luck: { step: 0.05, costs: [12, 28, 55, 95, 150] },
};
export const HEADSTART = 3; // ab dieser Glück-Stufe beginnt jeder Lauf mit einer Karte
/** Splitter fürs Erreichen einer Bosswelle, gezahlt schon beim Beginn */
export const wavePay = (w) => (isBossWave(w) ? w : 0);
