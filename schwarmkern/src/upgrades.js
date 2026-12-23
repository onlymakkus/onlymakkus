// Karten beim Stufenaufstieg: Waffen, Passiv-Module, Risiko-Karten und Evolutionen. Ohne DOM.
import { PLAYER, SLOTS, WEAPONS, EVOLVE_AT, RARE } from './balance.js';

const pct = (n) => `${String(Math.round(n * 100)).replace('-', '−')}\u00a0%`;
const plus = (n) => `+${pct(n)}`;

export const ARMS = {
  plasma: { name: 'Plasma-Geschütz', icon: 'gun', text: 'Schießt auf das nächste Ziel', needs: 'overload', evo: 'Supernova-Kanone', evoText: 'Feuert kleine Sonnen, die beim Einschlag explodieren' },
  saw: { name: 'Orbitalsägen', icon: 'saw', text: 'Glühende Sägeblätter kreisen um dich und schneiden durch jedes Schild', needs: 'amp', evo: 'Sonnenkranz', evoText: 'Neun Blätter in zwei gegenläufigen Ringen' },
  chain: { name: 'Ketten-Blitz', icon: 'chain', text: 'Springt von Gegner zu Gegner, ignoriert Schilde', needs: 'aim', evo: 'Gewitterfront', evoText: '14 Sprünge, dazu Entladungen an den Einschlägen' },
  rail: { name: 'Railgun', icon: 'rail', text: 'Durchschlägt eine ganze Linie, zielt auf Bosse, Elite und Artillerie', needs: 'glass', evo: 'Weltenspalter', evoText: 'Ein breiter Strahl, dem kaum etwas standhält' },
  kryo: { name: 'Kryo-Feld', icon: 'kryo', text: 'Bremst und verletzt alles in deiner Nähe', needs: 'coolant', evo: 'Absoluter Nullpunkt', evoText: 'Größeres Feld, das alle 3 Sekunden alles einfriert' },
  turret: { name: 'Splitter-Drohne', icon: 'turret', text: 'Eine Drohne begleitet dich und feuert mit', needs: 'magnet', evo: 'Drohnenschwarm', evoText: 'Sechs Drohnen, deren Splitter durchschlagen' },
};
const LABELS = { dmg: 'Schaden', cd: 'Pause', shots: 'Geschosse', pierce: 'Durchschlag', count: 'Anzahl', radius: 'Radius', jumps: 'Sprünge', width: 'Breite', slow: 'Bremsung' };

// each: Wirkung je Stufe auf mods
export const PASSIVES = {
  overload: { name: 'Überladungs-Kern', icon: 'rate', max: 4, text: () => `${plus(0.1)} Feuerrate`, each: (m) => { m.rate += 0.1; } },
  amp: { name: 'Feldverstärker', icon: 'amp', max: 4, text: () => `${plus(0.11)} Reichweite und Flächen`, each: (m) => { m.area += 0.11; } },
  aim: { name: 'Zielrechner', icon: 'aim', max: 4, text: () => `${plus(0.06)} kritische Treffer, ${plus(0.15)} kritischer Schaden`, each: (m) => { m.crit += 0.06; m.critDmg += 0.15; } },
  coolant: { name: 'Kühlmittel', icon: 'coolant', max: 4, text: () => `${pct(-0.08)} Abklingzeit für 1, 2 und 3`, each: (m) => { m.cd *= 0.92; } },
  magnet: { name: 'Bergungsmagnet', icon: 'pickup', max: 3, text: () => `${plus(0.25)} Aufnahmeradius, ${plus(0.08)} XP`, each: (m) => { m.pickup += 0.25; m.xp += 0.08; } },
  plating: { name: 'Hüllenplatten', icon: 'shield', max: 4, text: () => `+20 Integrität, ${pct(-0.05)} erlittener Schaden`, each: (m) => { m.hp += 20; m.armor *= 0.95; } },
  thruster: { name: 'Schubdüsen', icon: 'speed', max: 3, text: () => `${plus(0.07)} Tempo`, each: (m) => { m.speed += 0.07; } },
  vampire: { name: 'Vampir-Kern', icon: 'vampire', max: 3, text: (lv) => `Jeder ${[25, 17, 11][lv - 1]}. Kill heilt 1\u00a0% Integrität`, each: (m, lv) => { m.vampire = [25, 17, 11][lv - 1]; } },
  gravity: { name: 'Sog-Kern', icon: 'gravity', max: 3, text: (lv) => `Saugt Crawler mit bis zu ${[18, 36, 72][lv - 1]} Integrität ein`, each: (m, lv) => { m.sog = [18, 36, 72][lv - 1]; } },
};
export const RISKS = {
  glass: { name: 'Glas-Kanone', icon: 'glass', max: 2, text: () => `${plus(0.4)} Schaden, aber ${pct(-0.15)} maximale Integrität`, each: (m) => { m.dmg += 0.4; m.hpMul *= 0.85; } },
  unstable: { name: 'Instabiler Reaktor', icon: 'over', max: 1, text: () => `${plus(0.3)} Feuerrate, aber ${plus(0.3)} Abklingzeit für 1, 2 und 3`, each: (m) => { m.rate += 0.3; m.cd *= 1.3; } },
  lure: { name: 'Köder-Signal', icon: 'aim', max: 1, text: () => `${plus(0.3)} XP, aber Gegner sind ${pct(0.1)} schneller`, each: (m) => { m.xp += 0.3; m.haste = 1.1; } },
};
const MODULES = { ...PASSIVES, ...RISKS };

const emptyMods = () => ({ dmg: 1, rate: 1, area: 1, crit: PLAYER.crit, critDmg: PLAYER.critDmg, cd: 1, pickup: 1, xp: 1, hp: 0, hpMul: 1, armor: 1, speed: 1, vampire: 0, sog: 0, haste: 1, luck: 0, drop: 1, shield: 0 });

/** Rechnet alle Werte neu aus Kern-Labor und Karten. Zusätzliche Integrität kommt sofort dazu. */
export function refresh(p) {
  const m = Object.assign(emptyMods(), p.lab), old = p.maxHp;
  for (const [key, lv] of Object.entries(p.modules)) for (let i = 1; i <= lv; i++) MODULES[key].each(m, i);
  p.mods = m;
  p.maxHp = Math.round((PLAYER.hp * (p.lab.hull || 1) + m.hp) * m.hpMul);
  p.hp = Math.min(p.maxHp, p.hp + Math.max(0, p.maxHp - old));
  p.speed = PLAYER.speed * m.speed;
  p.pickup = PLAYER.pickup * m.pickup;
  p.shield.max = m.shield;
}

const count = (o) => Object.keys(o).length;
export const canEvolve = (p, key) => p.weapons[key] >= EVOLVE_AT && !p.evolved[key] && p.modules[ARMS[key].needs] > 0;

function compare(a, b) {
  const num = (k, v) => (k === 'slow' ? pct(v) : k === 'cd' ? `${String(v).replace('.', ',')}\u00a0s` : v);
  return Object.keys(LABELS).filter((k) => a[k] !== b[k] && b[k] !== undefined).map((k) => `${LABELS[k]} ${num(k, a[k])}\u00a0→\u00a0${num(k, b[k])}`).join(', ');
}
function weaponCard(p, key, rare) {
  const a = ARMS[key], lv = p.weapons[key] || 0, to = Math.min(EVOLVE_AT, lv + (rare ? RARE.steps : 1)), { levels } = WEAPONS[key];
  const text = lv ? compare(levels[lv - 1], levels[to - 1]) : a.text;
  const needs = MODULES[a.needs].name;
  return { kind: 'weapon', key, icon: a.icon, name: a.name, group: lv ? `Stufe ${to}` : to > 1 ? `Neue Waffe, Stufe ${to}` : 'Neue Waffe', text, to, rare: rare && to - lv > 1, hint: p.modules[a.needs] ? `Wird mit Stufe ${EVOLVE_AT} zu: ${a.evo}` : `Evolution braucht: ${needs}` };
}
function moduleCard(p, key, risk, rare) {
  const c = MODULES[key], lv = p.modules[key] || 0, to = Math.min(c.max, lv + (rare ? RARE.steps : 1)), times = to - lv;
  const partner = Object.values(ARMS).find((a) => a.needs === key);
  return { kind: risk ? 'risk' : 'module', key, icon: c.icon, name: c.name, group: risk ? 'Risiko' : lv ? `Modul, Stufe ${to}` : 'Passiv-Modul', text: c.text(to) + (times > 1 && !['vampire', 'gravity'].includes(key) ? ', doppelt' : ''), to, rare: times > 1, hint: partner ? `Für ${partner.evo}` : '' };
}
const evoCard = (key) => ({ kind: 'evo', key, icon: ARMS[key].icon, name: ARMS[key].evo, group: `Evolution: ${ARMS[key].name}`, text: ARMS[key].evoText, to: 1 });
const SUPPLIES = [
  { kind: 'supply', key: 'repair', icon: 'repair', name: 'Notreparatur', group: 'Vorrat', text: 'Repariert sofort 30\u00a0% Integrität' },
  { kind: 'supply', key: 'cache', icon: 'splinter', name: 'Splitter-Fund', group: 'Vorrat', text: '+3 Kern-Splitter' },
];

/** Zieht n verschiedene Karten. Mögliche Evolutionen liegen immer zuerst. */
export function draw(p, n, rnd = Math.random) {
  const out = Object.keys(ARMS).filter((k) => canEvolve(p, k)).map(evoCard).slice(0, n), pool = [];
  const newWeapon = count(p.weapons) < SLOTS.weapons, used = Object.keys(p.modules).filter((k) => PASSIVES[k]).length;
  for (const k in ARMS) { const lv = p.weapons[k] || 0; if (lv ? lv < EVOLVE_AT : newWeapon) pool.push([lv ? 1.7 : 1.1, (r) => weaponCard(p, k, r)]); }
  for (const k in PASSIVES) { const lv = p.modules[k] || 0; if (lv ? lv < PASSIVES[k].max : used < SLOTS.passives) pool.push([lv ? 1 : 0.7, (r) => moduleCard(p, k, false, r)]); }
  // Risiko-Karten gibt es erst, wenn der Lauf schon steht
  if (p.level >= 3) for (const k in RISKS) if ((p.modules[k] || 0) < RISKS[k].max) pool.push([0.6, () => moduleCard(p, k, true, false)]);
  while (out.length < n && pool.length) {
    let roll = rnd() * pool.reduce((s, c) => s + c[0], 0), i = 0;
    while (i < pool.length - 1 && (roll -= pool[i][0]) > 0) i++;
    out.push(pool.splice(i, 1)[0][1](rnd() < RARE.base + p.mods.luck));
  }
  for (const s of SUPPLIES) if (out.length < n) out.push(s);
  return out;
}

export function take(w, card) {
  const { p } = w;
  if (card.kind === 'weapon') p.weapons[card.key] = card.to;
  else if (card.kind === 'evo') { p.evolved[card.key] = true; w.tally.evolutions++; w.fx.evolve(p); }
  else if (card.key === 'repair') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3);
  else if (card.key === 'cache') w.splinters += 3;
  else p.modules[card.key] = card.to;
  refresh(p);
}
/** Alles, was der Spieler gerade trägt, für HUD und Pause */
export const loadout = (p) => [
  ...Object.entries(p.weapons).map(([k, lv]) => ({ icon: ARMS[k].icon, name: p.evolved[k] ? ARMS[k].evo : ARMS[k].name, level: lv, evolved: !!p.evolved[k], weapon: true })),
  ...Object.entries(p.modules).map(([k, lv]) => ({ icon: MODULES[k].icon, name: MODULES[k].name, level: lv, risk: !!RISKS[k] })),
];
