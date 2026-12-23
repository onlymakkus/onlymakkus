// Angriffe, Treffer, Schaden und Upgrades.
import { blocked } from './world.js';

export const UPGRADES = [
  { id: 'pulse', name: 'Licht-Puls-Verstärker', costs: [12, 24], text: ['Mehr Reichweite, doppelter Schaden', 'Noch weiter, dreifacher Schaden'] },
  { id: 'emp', name: 'EMP-Blaster', costs: [10, 26], text: ['Schaltet den Energieschuss frei', 'Doppelter Schaden, lädt schneller, durchschlägt Gegner'] },
  { id: 'magnet', name: 'Magnet-Modul', costs: [10], text: ['Zieht Schrottteile und Akku-Ladung an'] },
  { id: 'cell', name: 'Akku-Erweiterung', costs: [16, 30], text: ['Eine Akku-Zelle mehr', 'Noch eine Akku-Zelle mehr'] },
];
export const maxHp = (save) => 6 + save.up.cell * 2;
export const PULSE = [{ range: 66, damage: 1 }, { range: 86, damage: 2 }, { range: 104, damage: 3 }];
export const PULSE_TIME = 0.38, SWING = 0.2;
export const EMP = [null, { damage: 1, wait: 0.7, pierce: false }, { damage: 2, wait: 0.45, pierce: true }];
const ARC = 1.35; // halber Öffnungswinkel des Pulses

export const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Ohne Maus hilft das Spiel beim Zielen: Der nächste Gegner grob in Blickrichtung zählt. */
export function assist(game, reach, spread) {
  const p = game.player;
  let best = p.face, near = reach;
  for (const e of game.enemies) {
    if (e.dead || e.calm) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y), a = Math.atan2(e.y - p.y, e.x - p.x);
    if (d < near && (Math.abs(turn(p.face, a)) < spread || d < 46)) { near = d; best = a; }
  }
  return best;
}

export function pulse(game) {
  const p = game.player, { range, damage } = PULSE[game.save.up.pulse];
  p.swing = SWING;
  p.pulseWait = PULSE_TIME;
  p.focus = 1.2;
  game.emit('sound', 'pulse');
  game.emit('arc', { x: p.x, y: p.y - 10, a: p.face, range, level: game.save.up.pulse });
  for (const e of game.enemies) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (e.dead || e.calm || d > range + e.r || (d > e.r + 22 && Math.abs(turn(p.face, Math.atan2(dy, dx))) > ARC)) continue;
    hurtEnemy(game, e, damage, dx / (d || 1), dy / (d || 1), 'pulse');
  }
  for (const c of game.crates) {
    const dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy);
    if (c.broken || d > range + 14 || (d > 34 && Math.abs(turn(p.face, Math.atan2(dy, dx))) > ARC)) continue;
    game.smash(c);
  }
}

export function shootEmp(game) {
  const p = game.player, spec = EMP[game.save.up.emp];
  p.empWait = spec.wait;
  p.focus = 1.2;
  const vx = Math.cos(p.face), vy = Math.sin(p.face);
  game.shots.push({ kind: 'emp', x: p.x + vx * 16, y: p.y + vy * 16, vx: vx * 430, vy: vy * 430, r: 9, life: 1, damage: spec.damage, pierce: spec.pierce, hit: new Set() });
  p.kx -= vx * 70;
  p.ky -= vy * 70;
  game.emit('sound', 'emp');
  game.emit('burst', { x: p.x + vx * 20, y: p.y - 10 + vy * 20, color: 'ice', n: 6, speed: 90 });
}

export function updateShots(game, dt) {
  const p = game.player;
  for (const s of game.shots) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) { s.gone = true; continue; }
    if (s.kind === 'emp') {
      for (const e of game.enemies) {
        if (e.dead || e.calm || s.hit.has(e) || Math.hypot(e.x - s.x, e.y - s.y) > e.r + s.r + 4) continue;
        s.hit.add(e);
        const l = Math.hypot(s.vx, s.vy);
        hurtEnemy(game, e, s.damage, s.vx / l, s.vy / l, 'emp');
        if (!s.pierce) { s.gone = true; break; }
      }
      for (const c of game.crates) if (!c.broken && Math.hypot(c.x - s.x, c.y - s.y) < 22) { game.smash(c); if (!s.pierce) s.gone = true; }
    } else if (Math.hypot(p.x - s.x, p.y - s.y) < p.r + s.r - 3 && hurtPlayer(game, s.x, s.y)) s.gone = true;
    if (!s.gone && blocked(s.x, s.y, game.barrier)) s.gone = true;
    if (s.gone) game.emit('burst', { x: s.x, y: s.y - 10, color: s.kind === 'emp' ? 'ice' : 'red', n: s.kind === 'emp' ? 10 : 3, speed: 110 });
  }
  game.shots = game.shots.filter((s) => !s.gone);
}

export function hurtEnemy(game, e, damage, nx, ny, by) {
  e.flash = 0.12;
  e.seen = true;
  if (e.shield > 0) {
    // Der Schild schluckt den Treffer. EMP reißt doppelt so viel heraus.
    e.shield = Math.max(0, e.shield - (by === 'emp' ? 2 : 1));
    game.emit('sound', e.shield ? 'shield' : 'shatter');
    game.emit('burst', { x: e.x + -nx * e.r, y: e.y - 24, color: 'violet', n: e.shield ? 10 : 40, speed: e.shield ? 140 : 260 });
    if (!e.shield) e.crack(game);
    else { game.player.kx -= nx * 150; game.player.ky -= ny * 150; }
    return;
  }
  e.hp -= damage;
  e.kx += nx * 300 / e.mass;
  e.ky += ny * 300 / e.mass;
  if (by === 'emp') e.stun = Math.max(e.stun, 0.9 / e.mass);
  game.stop = 0.045;
  game.emit('sound', 'hit');
  game.emit('burst', { x: e.x, y: e.y - 12, color: 'amber', n: 7, speed: 150 });
  if (e.hp <= 0) e.die(game);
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
