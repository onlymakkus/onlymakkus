// Karten beim Level-Up, dauerhafter Ausbau und Talente. Alles ohne DOM.
const pct = (n) => `${n}\u00a0%`;

/** Werte eines frischen Laufs. Der dauerhafte Ausbau kommt in applyMeta dazu. */
export function basePlayer() {
  return {
    x: 0, y: 0, vx: 0, vy: 0, r: 13, face: Math.PI / 2, aimX: 0, aimY: 1, speed: 225,
    hp: 100, maxHp: 100, regen: 0, xp: 0, level: 1, pickup: 74, safe: 0, hurt: 0,
    gravity: 1, crush: 1, absorbed: 0, revive: false, revived: false,
    gun: { dmg: 12, cooldown: 0.38, timer: 0, shots: 1, pierce: 0, speed: 560, kick: 0, side: 0 },
    saw: { count: 0, max: 6, dmg: 10, radius: 80, spin: 2, angle: 0 },
    laser: { count: 0, dmg: 8, length: 230, spin: 0.85, angle: 0 },
    chain: { jumps: 0, dmg: 20, cooldown: 2, timer: 0 },
    shield: { owned: false, hp: 0, max: 0, recharge: 9, wait: 0 },
    nova: { owned: false, dmg: 16, radius: 115, cooldown: 3.2, timer: 0 },
    emp: { owned: false, charge: 0, need: 60, dmg: 60, stun: 2.2, radius: 620 },
  };
}

// max: so oft lässt sich eine Karte nehmen. when: erst dann im Stapel.
export const CARDS = [
  { key: 'dmg', group: 'Plasma-Geschütz', name: 'Heißes Plasma', icon: 'gun', text: `${pct('+30')} Schaden je Schuss`, max: 9, apply: (p) => { p.gun.dmg *= 1.3; } },
  { key: 'rate', group: 'Plasma-Geschütz', name: 'Schnellfeuer', icon: 'rate', text: `${pct('16')} kürzere Feuerpause`, max: 7, apply: (p) => { p.gun.cooldown *= 0.84; } },
  { key: 'multi', group: 'Plasma-Geschütz', name: 'Zusatzlauf', icon: 'multi', text: '+1 Geschoss je Salve', max: 5, apply: (p) => { p.gun.shots++; } },
  { key: 'pierce', group: 'Plasma-Geschütz', name: 'Durchschlag', icon: 'pierce', text: 'Schüsse durchdringen 1 Ziel mehr', max: 5, apply: (p) => { p.gun.pierce++; } },

  { key: 'saw', group: 'Neue Waffe', name: 'Plasma-Säge', icon: 'saw', text: 'Ein glühendes Sägeblatt kreist um dich', max: 1, weapon: true, when: (p) => !p.saw.count, apply: (p) => { p.saw.count = 1; } },
  { key: 'saw+', group: 'Plasma-Säge', name: 'Weiteres Blatt', icon: 'saw', text: '+1 kreisendes Sägeblatt', max: 6, when: (p) => p.saw.count > 0 && p.saw.count < p.saw.max, apply: (p) => { p.saw.count++; } },
  { key: 'sawDmg', group: 'Plasma-Säge', name: 'Glutzähne', icon: 'saw', text: `${pct('+35')} Sägeschaden, ${pct('+15')} Tempo`, max: 6, when: (p) => p.saw.count > 0, apply: (p) => { p.saw.dmg *= 1.35; p.saw.spin *= 1.15; } },

  { key: 'laser', group: 'Neue Waffe', name: 'Laser-Orbital', icon: 'laser', text: 'Ein Dauerstrahl schwenkt um dich herum', max: 1, weapon: true, when: (p) => !p.laser.count, apply: (p) => { p.laser.count = 1; } },
  { key: 'laser+', group: 'Laser-Orbital', name: 'Zweiter Emitter', icon: 'laser', text: '+1 Laserstrahl', max: 2, when: (p) => p.laser.count > 0, apply: (p) => { p.laser.count++; } },
  { key: 'laserDmg', group: 'Laser-Orbital', name: 'Fokuslinse', icon: 'laser', text: `${pct('+35')} Laserschaden, ${pct('+12')} Reichweite`, max: 6, when: (p) => p.laser.count > 0, apply: (p) => { p.laser.dmg *= 1.35; p.laser.length *= 1.12; } },

  { key: 'chain', group: 'Neue Waffe', name: 'Ketten-Blitz', icon: 'chain', text: 'Blitze springen über 4 Gegner', max: 1, weapon: true, when: (p) => !p.chain.jumps, apply: (p) => { p.chain.jumps = 4; } },
  { key: 'chain+', group: 'Ketten-Blitz', name: 'Verzweigung', icon: 'chain', text: '+2 Sprünge', max: 4, when: (p) => p.chain.jumps > 0, apply: (p) => { p.chain.jumps += 2; } },
  { key: 'chainDmg', group: 'Ketten-Blitz', name: 'Hochspannung', icon: 'chain', text: `${pct('+35')} Blitzschaden, ${pct('10')} kürzere Pause`, max: 6, when: (p) => p.chain.jumps > 0, apply: (p) => { p.chain.dmg *= 1.35; p.chain.cooldown *= 0.9; } },

  { key: 'nova', group: 'Neue Waffe', name: 'Massenauswurf', icon: 'nova', text: 'Stößt regelmäßig alles in deiner Nähe weg', max: 1, weapon: true, when: (p) => !p.nova.owned, apply: (p) => { p.nova.owned = true; } },
  { key: 'novaDmg', group: 'Massenauswurf', name: 'Druckwelle', icon: 'nova', text: `${pct('+35')} Schaden, ${pct('+12')} Radius`, max: 6, when: (p) => p.nova.owned, apply: (p) => { p.nova.dmg *= 1.35; p.nova.radius *= 1.12; } },
  { key: 'novaRate', group: 'Massenauswurf', name: 'Schneller Puls', icon: 'nova', text: `${pct('15')} kürzere Pause`, max: 5, when: (p) => p.nova.owned, apply: (p) => { p.nova.cooldown *= 0.85; } },

  { key: 'shield', group: 'Neue Technik', name: 'Schild-Generator', icon: 'shield', text: 'Fängt 25 Schaden ab und lädt sich nach', max: 1, weapon: true, when: (p) => !p.shield.owned, apply: (p) => { p.shield.owned = true; p.shield.max += 25; p.shield.hp = p.shield.max; } },
  { key: 'shield+', group: 'Schild-Generator', name: 'Zusatzzelle', icon: 'shield', text: `+15 Schild, ${pct('12')} schneller geladen`, max: 5, when: (p) => p.shield.owned, apply: (p) => { p.shield.max += 15; p.shield.recharge *= 0.88; } },

  { key: 'emp', group: 'Neue Waffe', name: 'Schwarm-EMP', icon: 'emp', text: 'Eingesogene Gegner laden sie auf. Zünden mit Leertaste oder Knopf', max: 1, weapon: true, when: (p) => !p.emp.owned, apply: (p) => { p.emp.owned = true; p.emp.charge = p.emp.need / 2; } },
  { key: 'empDmg', group: 'Schwarm-EMP', name: 'Überladung', icon: 'emp', text: `${pct('+40')} Schaden, 0,5 s längere Lähmung`, max: 5, when: (p) => p.emp.owned, apply: (p) => { p.emp.dmg *= 1.4; p.emp.stun += 0.5; } },
  { key: 'empNeed', group: 'Schwarm-EMP', name: 'Kondensator', icon: 'emp', text: `${pct('15')} weniger Ladung nötig`, max: 4, when: (p) => p.emp.owned, apply: (p) => { p.emp.need *= 0.85; } },

  { key: 'gravity', group: 'Schwerkraft-Kern', name: 'Zugkraft', icon: 'gravity', text: `${pct('+25')} Sogreichweite`, max: 4, apply: (p) => { p.gravity *= 1.25; } },
  { key: 'crush', group: 'Schwerkraft-Kern', name: 'Verdichtung', icon: 'crush', text: 'Saugt auch schwerere Gegner ein', max: 5, apply: (p) => { p.crush *= 1.3; } },
  { key: 'hp', group: 'Exosuit', name: 'Panzerung', icon: 'hp', text: '+25 Integrität und volle Reparatur', max: 6, apply: (p) => { p.maxHp += 25; p.hp = p.maxHp; } },
  { key: 'speed', group: 'Exosuit', name: 'Schubdüsen', icon: 'speed', text: `${pct('+10')} Tempo`, max: 4, apply: (p) => { p.speed *= 1.1; } },
  { key: 'pickup', group: 'Exosuit', name: 'Magnetfeld', icon: 'pickup', text: `${pct('+40')} Aufnahmeradius`, max: 4, apply: (p) => { p.pickup *= 1.4; } },
  { key: 'repair', group: 'Exosuit', name: 'Notreparatur', icon: 'repair', text: 'Repariert sofort 40 Integrität', max: Infinity, when: (p) => p.hp < p.maxHp * 0.75, apply: (p) => { p.hp = Math.min(p.maxHp, p.hp + 40); } },
];

/** Zieht n verschiedene Karten. taken zählt, was in diesem Lauf schon genommen wurde. */
export function draw(p, taken, n, rnd = Math.random) {
  const pool = CARDS.filter((c) => (taken[c.key] || 0) < c.max && (!c.when || c.when(p)));
  const weight = (c) => (c.weapon ? 1.5 : c.key === 'repair' ? 1.4 : 1);
  const out = [];
  while (out.length < n && pool.length) {
    let roll = rnd() * pool.reduce((s, c) => s + weight(c), 0), i = 0;
    while (i < pool.length - 1 && (roll -= weight(pool[i])) > 0) i++;
    out.push(...pool.splice(i, 1));
  }
  return out;
}

export const nextXp = (xp) => Math.floor(xp * 1.28 + 16);

// ---------- Dauerhafter Ausbau. Schlüssel und Preise wie im alten Spiel, damit Spielstände gelten. ----------
export const META = [
  { key: 'vitality', name: 'Vitalität', icon: 'hp', text: '+8 Integrität beim Start', max: 5, cost: (t) => 9 * (t + 1) },
  { key: 'power', name: 'Wucht', icon: 'gun', text: `${pct('+6')} Geschützschaden`, max: 5, cost: (t) => 9 * (t + 1) },
  { key: 'momentum', name: 'Trieb', icon: 'speed', text: `${pct('+4')} Tempo`, max: 3, cost: (t) => 11 * (t + 1) },
  { key: 'magnetism', name: 'Sog', icon: 'pickup', text: `${pct('+15')} Aufnahmeradius`, max: 3, cost: (t) => 11 * (t + 1) },
  { key: 'regen', name: 'Regeneration', icon: 'repair', text: '+0,5 Integrität pro Sekunde', max: 3, cost: (t) => 13 * (t + 1) },
  { key: 'gravFound', name: 'Kernfundament', icon: 'gravity', text: `${pct('+15')} Sogreichweite`, max: 3, cost: (t) => 12 * (t + 1) },
  { key: 'crushFound', name: 'Verdichtungskern', icon: 'crush', text: `Saugt ${pct('15')} schwerere Gegner ein`, max: 3, cost: (t) => 12 * (t + 1) },
  { key: 'orbitStart', name: 'Sägen-Start', icon: 'saw', text: 'Beginne mit einer Plasma-Säge', max: 1, cost: () => 55 },
  { key: 'novaStart', name: 'Auswurf-Start', icon: 'nova', text: 'Beginne mit dem Massenauswurf', max: 1, cost: () => 60 },
  { key: 'revive', name: 'Notfallkern', icon: 'emp', text: 'Überlebe einmal pro Lauf einen tödlichen Treffer', max: 1, cost: () => 90 },
];
export const TALENTS = {
  bruchstuecke: [
    { key: 't_panzerung', icon: 'hp', name: 'Kernpanzerung', text: '+15 Integrität', cost: 3 },
    { key: 't_wucht', icon: 'gun', name: 'Wuchtkern', text: `${pct('+10')} Schaden für alle Waffen`, cost: 4 },
    { key: 't_fluss', icon: 'speed', name: 'Fließkern', text: `${pct('+8')} Tempo`, cost: 4 },
    { key: 't_saett', icon: 'pickup', name: 'Übersättigung', text: `${pct('+20')} Aufnahmeradius`, cost: 5 },
  ],
  kernkristalle: [
    { key: 't_schild', icon: 'shield', name: 'Splitterschild', text: 'Beginne mit einem Schild, das 25 Schaden abfängt', cost: 2 },
    { key: 't_kopfstart', icon: 'rate', name: 'Kopfstart', text: 'Beginne auf Stufe 2', cost: 3 },
    { key: 't_expansion', icon: 'saw', name: 'Expansionskern', text: 'Platz für ein siebtes Sägeblatt', cost: 4 },
  ],
};
export const emptyMeta = () => ({ fragments: 0, tiers: {}, bruchstuecke: 0, kernkristalle: 0, talentTiers: {} });

export function applyMeta(p, meta) {
  const t = (k) => meta.tiers?.[k] || 0, has = (k) => (meta.talentTiers?.[k] || 0) > 0;
  p.maxHp += 8 * t('vitality') + (has('t_panzerung') ? 15 : 0);
  p.hp = p.maxHp;
  p.gun.dmg *= 1 + 0.06 * t('power');
  p.speed *= (1 + 0.04 * t('momentum')) * (has('t_fluss') ? 1.08 : 1);
  p.pickup *= (1 + 0.15 * t('magnetism')) * (has('t_saett') ? 1.2 : 1);
  p.regen = 0.5 * t('regen');
  p.gravity *= 1 + 0.15 * t('gravFound');
  p.crush *= 1 + 0.15 * t('crushFound');
  if (t('orbitStart')) p.saw.count = 1;
  if (t('novaStart')) p.nova.owned = true;
  p.revive = t('revive') > 0;
  if (has('t_wucht')) for (const w of [p.gun, p.saw, p.laser, p.chain, p.nova, p.emp]) w.dmg *= 1.1;
  if (has('t_expansion')) p.saw.max = 7;
  if (has('t_schild')) p.shield.hp = p.shield.max = 25;
  if (has('t_kopfstart')) p.level = 2;
  return p;
}
/** Kauft eine Ausbaustufe. false, wenn es nicht geht. */
export function buyTier(meta, key) {
  const u = META.find((m) => m.key === key), tier = meta.tiers[key] || 0;
  if (!u || tier >= u.max || meta.fragments < u.cost(tier)) return false;
  meta.fragments -= u.cost(tier);
  meta.tiers[key] = tier + 1;
  return true;
}
export const talentOpen = (meta, branch, i) => i === 0 || (meta.talentTiers[TALENTS[branch][i - 1].key] || 0) > 0;
export function buyTalent(meta, branch, i) {
  const t = TALENTS[branch][i];
  if (!t || meta.talentTiers[t.key] || !talentOpen(meta, branch, i) || meta[branch] < t.cost) return false;
  meta[branch] -= t.cost;
  meta.talentTiers[t.key] = 1;
  return true;
}
