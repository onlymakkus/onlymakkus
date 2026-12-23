// Angriffe, Treffer, Schaden und die Ausbaustufen der Werkbank.
import { dist, gapTo, TAU } from './world.js';
import { CELLS } from './storage.js';

export const PARTS = { kryo: 'Kryo-Kern', alloy: 'Schmiede-Legierung' };
export const TOOL_NAMES = { emp: 'EMP-Blaster', frost: 'Frost-Granate', hammer: 'Überladungs-Hammer', gun: 'Drohnen-Geschütz' };

/** Kosten steigen je Stufe stark, die dritte braucht zusätzlich eine seltene Komponente. */
export const UPGRADES = [
  { id: 'pulse', name: 'Licht-Puls', costs: [30, 85, 180], part: 'alloy', text: ['Mehr Schaden, mehr Reichweite', 'Noch stärker, noch weiter', 'Dazu ein Schockwellen-Ring rundum'] },
  { id: 'dash', name: 'Dash-Modul', costs: [30, 80, 170], part: 'kryo', text: ['Lädt schneller nach', 'Startet mit einem EMP-Funken', 'Auch die Landung schlägt Funken'] },
  { id: 'cell', name: 'Akku', costs: [35, 90, 190], part: 'alloy', text: ['Vierte Akku-Zelle', 'Fünfte Akku-Zelle', 'Sechste Akku-Zelle'] },
  { id: 'magnet', name: 'Magnet', costs: [25, 75, 160], part: 'kryo', text: ['Zieht Schrott und Akku-Ladung an', 'Größerer Radius', 'Holt alles aus der ganzen Umgebung'] },
  { id: 'emp', tool: true, name: 'EMP-Blaster', costs: [30, 80, 170], part: 'kryo', text: ['Schießt schneller, trifft härter', 'Durchschlägt Gegner', 'Blitz springt auf Nachbarn über'], hint: () => 'Gesperrt – Hilf Moosbert im Kristallwald' },
  { id: 'frost', tool: true, name: 'Frost-Granate', costs: [45, 110], text: ['Größere Wolke, lädt schneller', 'Friert länger und beißt zu'], hint: () => 'Gesperrt – Hilf dem Archiv-Bot in der Kryo-Spalte' },
  { id: 'hammer', tool: true, name: 'Überladungs-Hammer', costs: [50, 120], text: ['Größerer Einschlag', 'Noch mehr Wucht, lädt schneller'], hint: () => 'Gesperrt – Hilf der Schmiede-Unit in der Rost-Schmiede' },
  { id: 'gun', tool: true, name: 'Drohnen-Geschütz', costs: [45, 110], text: ['Piep schießt schneller', 'Doppelter Schaden'], hint: (s) => (s.flags.piep === 2 ? 'Gesperrt – Piep sucht ein Zielmodul. Im Eis liegt eins' : 'Gesperrt – Auf dem Schrottplatz piept jemand um Hilfe') },
];
/** Was die Werkbank zu einem Ausbau sagt */
export function offer(save, u) {
  const tier = save.upgradeTiers[u.id];
  if (u.tool && !save.tools[u.id]) return { tier, locked: u.hint(save) };
  if (tier >= u.costs.length) return { tier, full: true };
  const part = tier === 2 ? u.part : null, cost = u.costs[tier], missing = part && !save.parts[part] ? `Benötigt: 1× ${PARTS[part]}` : '';
  return { tier, cost, part, missing, ok: !missing && save.scrap >= cost };
}

export const maxHp = (save) => (CELLS + save.upgradeTiers.cell) * 2;
export const PULSE = [{ range: 66, damage: 1 }, { range: 82, damage: 1.6 }, { range: 96, damage: 2.4 }, { range: 110, damage: 3.4 }];
export const PULSE_TIME = 0.38, SWING = 0.2;
const EMP = [{ damage: 1, wait: 0.7 }, { damage: 1.6, wait: 0.55 }, { damage: 2.2, wait: 0.45, pierce: true }, { damage: 2.8, wait: 0.36, pierce: true, chain: 2 }];
const FROST = [{ r: 92, wait: 5, slow: 3, damage: 1 }, { r: 112, wait: 4.2, slow: 3.6, damage: 1.5 }, { r: 130, wait: 3.4, slow: 4.6, damage: 3 }];
const HAMMER = [{ r: 100, wait: 3.2, damage: 3.5 }, { r: 120, wait: 2.7, damage: 4.5 }, { r: 138, wait: 2.1, damage: 6.5 }];
export const GUN = [{ wait: 1.15, damage: 0.8 }, { wait: 0.8, damage: 0.8 }, { wait: 0.75, damage: 1.6 }];
export const REACH = [34, 150, 210, 290];
export const DASH_WAIT = [0.75, 0.62, 0.54, 0.46];
/** Wartezeit eines Werkzeugs, für die Anzeige der Abklingzeit */
export const cooldown = (save, id) => (id === 'dash' ? DASH_WAIT : { emp: EMP, frost: FROST, hammer: HAMMER }[id].map((s) => s.wait))[save.upgradeTiers[id]];
const ARC = 1.35; // halber Öffnungswinkel des Pulses

export const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const foes = (game) => game.enemies.filter((e) => !e.dead && !e.calm);

/** Ohne Maus hilft das Spiel beim Zielen: Der nächste Gegner grob in Blickrichtung zählt. */
export function assist(game, reach, spread) {
  const p = game.player;
  let best = p.face, near = reach;
  for (const e of foes(game)) {
    const d = dist(e, p), a = Math.atan2(e.y - p.y, e.x - p.x);
    if (d < near && (Math.abs(turn(p.face, a)) < spread || d < 46)) { near = d; best = a; }
  }
  return best;
}

export function pulse(game) {
  const p = game.player, tier = game.save.upgradeTiers.pulse, { range, damage } = PULSE[tier];
  p.swing = SWING;
  p.pulseWait = PULSE_TIME;
  p.focus = 1.2;
  game.emit('sound', 'pulse');
  game.emit('arc', { x: p.x, y: p.y - 10, a: p.face, range, level: tier });
  const near = (o, r) => { const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy); return d <= range + r && (d <= r + 22 || Math.abs(turn(p.face, Math.atan2(dy, dx))) <= ARC); };
  for (const e of foes(game)) {
    const d = dist(e, p) || 1, nx = (e.x - p.x) / d, ny = (e.y - p.y) / d;
    if (near(e, e.r)) hurtEnemy(game, e, damage, nx, ny, 'pulse');
    else if (tier === 3 && d < range + e.r) hurtEnemy(game, e, damage * 0.4, nx, ny, 'ring');
  }
  if (tier === 3) game.emit('ring', { x: p.x, y: p.y - 6, color: 'amber', r: range * 1.15 });
  strike(game, (o) => near(o, 14));
}
/** Kisten und Eisblöcke, die ein Schlag trifft */
function strike(game, hit) {
  for (const c of game.crates) if (!c.broken && hit(c)) game.smash(c);
  for (const o of game.items) if (o.shell > 0 && hit(o)) game.chip(o);
}

export function shootEmp(game) {
  const p = game.player, spec = EMP[game.save.upgradeTiers.emp], vx = Math.cos(p.face), vy = Math.sin(p.face);
  p.empWait = spec.wait;
  p.focus = 1.2;
  game.shots.push({ kind: 'emp', ours: true, x: p.x + vx * 16, y: p.y + vy * 16, vx: vx * 430, vy: vy * 430, r: 9, life: 1, ...spec, hit: new Set() });
  p.kx -= vx * 70;
  p.ky -= vy * 70;
  game.emit('sound', 'emp');
  game.emit('burst', { x: p.x + vx * 20, y: p.y - 10 + vy * 20, color: 'ice', n: 6, speed: 90 });
}

/** Wirft die Granate zum Mauszeiger oder ein Stück in Blickrichtung. */
export function throwFrost(game, aim) {
  const p = game.player, spec = FROST[game.save.upgradeTiers.frost], reach = aim ? Math.min(280, Math.max(60, Math.hypot(aim.x - p.x, aim.y - p.y))) : 190;
  p.frostWait = spec.wait;
  p.focus = 1.2;
  game.shots.push({ kind: 'frost', ours: true, x: p.x + Math.cos(p.face) * 16, y: p.y + Math.sin(p.face) * 16, vx: Math.cos(p.face) * 380, vy: Math.sin(p.face) * 380, r: 9, life: reach / 380, full: reach / 380, hit: new Set(), spec });
  game.emit('sound', 'throw');
}
function frostBurst(game, s) {
  game.emit('sound', 'freeze');
  game.emit('burst', { x: s.x, y: s.y - 8, color: 'ice', n: 34, speed: 200 });
  game.emit('ring', { x: s.x, y: s.y - 4, color: 'ice', r: s.spec.r * 1.2 });
  game.fields.push({ kind: 'frost', x: s.x, y: s.y, r: s.spec.r, t: 0, life: 2.6 });
  // Frost löscht brennende Pfützen
  for (const f of game.fields) if (f.kind === 'puddle' && dist(f, s) < s.spec.r + f.r) f.gone = true;
  for (const e of foes(game)) {
    const d = dist(e, s) || 1;
    if (d > s.spec.r + e.r) continue;
    e.slow = Math.max(e.slow, s.spec.slow);
    hurtEnemy(game, e, s.spec.damage, (e.x - s.x) / d * 0.3, (e.y - s.y) / d * 0.3, 'frost');
  }
}

export function slam(game) {
  const p = game.player, spec = HAMMER[game.save.upgradeTiers.hammer];
  p.focus = 1.4;
  game.emit('sound', 'hammer');
  game.emit('shake', 8);
  for (const r of [spec.r * 0.7, spec.r * 1.25]) game.emit('ring', { x: p.x, y: p.y, color: 'amber', r });
  game.emit('burst', { x: p.x, y: p.y, color: 'amber', n: 30, speed: 260 });
  for (const e of foes(game)) {
    const d = dist(e, p) || 1;
    if (d < spec.r + e.r) hurtEnemy(game, e, spec.damage, (e.x - p.x) / d, (e.y - p.y) / d, 'hammer');
  }
  // Die Druckwelle fegt auch Geschosse weg.
  for (const s of game.shots) if (!s.ours && dist(s, p) < spec.r + 20) s.gone = true;
  strike(game, (o) => dist(o, p) < spec.r + 10);
}
export const HAMMER_WAIT = (save) => HAMMER[save.upgradeTiers.hammer].wait;

/** Kleiner EMP-Funke vom Dash-Modul */
export function spark(game, x, y) {
  const tier = game.save.upgradeTiers.dash;
  game.emit('ring', { x, y: y - 6, color: 'ice', r: 74 });
  game.emit('sound', 'zap');
  for (const e of foes(game)) {
    const d = Math.hypot(e.x - x, e.y - y) || 1;
    if (d < 62 + e.r) hurtEnemy(game, e, tier === 3 ? 1.2 : 0.6, (e.x - x) / d, (e.y - y) / d, 'spark');
  }
}

export function updateShots(game, dt) {
  const p = game.player;
  for (const s of game.shots) {
    if (s.gone) continue;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) { s.gone = true; if (s.kind === 'frost') frostBurst(game, s); continue; }
    if (s.ours) {
      for (const e of game.enemies) {
        if (e.dead || e.calm || s.hit.has(e) || dist(e, s) > e.r + s.r + 4) continue;
        s.hit.add(e);
        if (s.kind === 'frost') { s.gone = true; break; }
        const l = Math.hypot(s.vx, s.vy);
        hurtEnemy(game, e, s.damage, s.vx / l, s.vy / l, s.kind);
        if (s.chain) leap(game, e, s);
        if (!s.pierce) { s.gone = true; break; }
      }
      if (s.kind !== 'gun') strike(game, (o) => { const near = dist(o, s) < 22; if (near && !s.pierce) s.gone = true; return near; });
    } else if (dist(p, s) < p.r + s.r - 3 && hurtPlayer(game, s.x, s.y)) {
      s.gone = true;
      if (s.kind === 'ice') p.slow = 1.6;
    }
    if (!s.gone && game.world.blocked(s.x, s.y, game.gates)) s.gone = true;
    if (s.gone && s.kind === 'frost') frostBurst(game, s);
    else if (s.gone) game.emit('burst', { x: s.x, y: s.y - 10, color: s.kind === 'spark' ? 'red' : s.kind === 'gun' ? 'amber' : 'ice', n: s.kind === 'emp' ? 10 : 3, speed: 110 });
  }
  game.shots = game.shots.filter((s) => !s.gone);
}
/** Der Blitz springt vom Getroffenen auf die nächsten Nachbarn über. */
function leap(game, from, s) {
  const next = foes(game).filter((e) => !s.hit.has(e) && dist(e, from) < 150).sort((a, b) => dist(a, from) - dist(b, from)).slice(0, s.chain);
  for (const e of next) {
    s.hit.add(e);
    const d = dist(e, from) || 1;
    game.bolts.push({ x1: from.x, y1: from.y - 12, x2: e.x, y2: e.y - 12, t: 0.2 });
    hurtEnemy(game, e, s.damage * 0.5, (e.x - from.x) / d, (e.y - from.y) / d, 'spark');
  }
}

/** Schildpunkte je Werkzeug. Kleinkram prallt ab. */
const CRACK = { emp: 2, hammer: 3, pulse: 1, frost: 1 };
export function hurtEnemy(game, e, damage, nx, ny, by) {
  e.flash = 0.12;
  e.seen = true;
  if (e.shield > 0) {
    const crack = CRACK[by] || 0;
    if (!crack || e.guard > 0) return;
    e.guard = 0.42; // Schilde lassen sich nicht in einem Atemzug wegklicken
    e.shield = Math.max(0, e.shield - crack);
    game.emit('sound', e.shield ? 'shield' : 'shatter');
    game.emit('burst', { x: e.x + -nx * e.r, y: e.y - 24, color: e.glow, n: e.shield ? 10 : 40, speed: e.shield ? 140 : 260 });
    if (!e.shield) e.crack(game);
    else if (by === 'pulse') { game.player.kx -= nx * 150; game.player.ky -= ny * 150; }
    return;
  }
  // Türme sind gepanzert, der Hammer ist genau dafür gemacht.
  e.hp -= damage * (e.armor ? (by === 'hammer' ? 3 : 0.75) : 1);
  const kick = by === 'gun' || by === 'spark' ? 90 : by === 'hammer' ? 420 : 300;
  e.kx += nx * kick / e.mass;
  e.ky += ny * kick / e.mass;
  if (by === 'emp' || by === 'spark') e.stun = Math.max(e.stun, (by === 'emp' ? 0.9 : 0.7) / e.mass);
  if (by !== 'gun' && by !== 'spark') game.stop = 0.045;
  game.emit('sound', by === 'gun' ? 'tick' : 'hit');
  game.emit('burst', { x: e.x, y: e.y - 12, color: 'amber', n: by === 'gun' ? 3 : 7, speed: 150 });
  if (e.hp <= 0) e.die(game);
  else e.hurt?.(game);
}

/** Zieht eine halbe Zelle ab. Gibt false zurück, wenn ROVER-9 gerade unverwundbar ist. */
export function hurtPlayer(game, fromX, fromY) {
  const p = game.player;
  if (p.safe > 0 || game.mode !== 'play') return false;
  game.save.hp -= 1;
  p.safe = 1.2;
  p.ouch = 0.6;
  const dx = p.x - fromX, dy = p.y - fromY, l = Math.hypot(dx, dy) || 1;
  p.kx = (dx / l) * 330;
  p.ky = (dy / l) * 330;
  game.stop = 0.06;
  game.emit('shake', 7);
  game.emit('sound', 'hurt');
  game.emit('burst', { x: p.x, y: p.y - 14, color: 'red', n: 12, speed: 170 });
  if (game.save.hp <= 0) game.beamHome();
  return true;
}

// ---------- Gefahren am Boden ----------
/** Bodenplatten: 1,6 s aus, 0,8 s Vorwarnung, 0,8 s heiß */
export function plateAt(plate, t) {
  const k = (t + plate.shift) % 3.2;
  return k < 1.6 ? { state: 'off', u: 0 } : k < 2.4 ? { state: 'warn', u: (k - 1.6) / 0.8 } : { state: 'hot', u: (k - 2.4) / 0.8 };
}

/**
 * Angekündigte Flächen. warn = Zeit bis zum Schaden.
 * puddle: brennende Pfütze, drop: etwas fällt herab, wave: Ring, der nach außen läuft, laser: Strahl, frost: nur Schmuck
 */
export function updateFields(game, dt) {
  const p = game.player;
  for (const f of game.fields) {
    f.t += dt;
    if (f.kind === 'puddle') {
      if (f.t > (f.warn || 0) && !p.dash && dist(f, p) < f.r + 4) hurtPlayer(game, f.x, f.y);
    } else if (f.kind === 'drop') {
      if (f.t >= f.warn && !f.hit) {
        f.hit = true;
        game.emit('sound', f.look === 'ice' ? 'icicle' : 'thud');
        game.emit('burst', { x: f.x, y: f.y - 6, color: f.look === 'ice' ? 'ice' : f.look === 'slag' ? 'red' : 'gold', n: 14, speed: 170 });
        if (dist(f, p) < f.r + 6 && hurtPlayer(game, f.x, f.y) && f.look === 'ice') p.slow = 1.2;
        if (f.look === 'slag') game.fields.push({ kind: 'puddle', x: f.x, y: f.y, r: f.r * 0.7, t: 0, life: 2.4 });
      }
    } else if (f.kind === 'wave') {
      if (f.t < 0) continue;
      const before = f.r;
      f.r += f.speed * dt;
      const d = dist(f, p);
      if (d > before - 10 && d < f.r + 6) hurtPlayer(game, f.x, f.y);
    } else if (f.kind === 'laser') {
      f.a += (f.spin || 0) * dt;
      if (f.from) { f.x = f.from.x; f.y = f.from.y; }
      f.len = ray(game, f.x, f.y, f.a, f.max);
      if (f.t > f.warn && gapTo(p.x, p.y, f.x, f.y, f.x + Math.cos(f.a) * f.len, f.y + Math.sin(f.a) * f.len) < p.r + 3) hurtPlayer(game, p.x - Math.cos(f.a + 1.5), p.y - Math.sin(f.a + 1.5));
    }
    if (game.mode !== 'play') return;
    if (f.t > f.life) f.gone = true;
  }
  game.fields = game.fields.filter((f) => !f.gone);
  for (const b of game.bolts) b.t -= dt;
  game.bolts = game.bolts.filter((b) => b.t > 0);
  if (!p.dash) for (const h of game.def.hazards || []) if (Math.abs(p.x - h.x) < h.hw + 6 && Math.abs(p.y - h.y) < h.hh + 6 && plateAt(h, game.t).state === 'hot') { hurtPlayer(game, h.x, h.y); break; }
}
/** Wie weit kommt ein Strahl, bis etwas im Weg steht? */
export function ray(game, x, y, a, max) {
  const cx = Math.cos(a), cy = Math.sin(a);
  for (let d = 26; d < max; d += 12) if (game.world.blocked(x + cx * d, y + cy * d, game.gates)) return d;
  return max;
}
export const drop = (game, x, y, look, { r = 34, warn = 0.95, delay = 0 } = {}) => game.fields.push({ kind: 'drop', look, x, y, r, warn, t: -delay, life: warn + 0.35 });
export const wave = (game, x, y, { r = 34, speed = 250, max = 330, color = 'violet', delay = 0 } = {}) => game.fields.push({ kind: 'wave', x, y, r, speed, color, t: -delay, life: (max - r) / speed });
export const fan = (game, kind, x, y, n, { from = 0, spread = TAU, speed = 112, life = 1.35, r = 6 } = {}) => {
  for (let i = 0; i < n; i++) { const a = from + (spread === TAU ? i / n : n > 1 ? i / (n - 1) - 0.5 : 0) * spread; game.shots.push({ kind, x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, life }); }
};
