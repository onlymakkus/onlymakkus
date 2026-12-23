// Spielt automatisch. `skill` 0..1: wie oft der Bot rechtzeitig reagiert.
// Direkt gestartet misst er die Schwierigkeit: node test/bot.js [Kämpfe]
import { BOSSES } from '../src/bosses.js';
import { Fight, inZone } from '../src/combat.js';

export function seeded(seed) {
  let h = seed * 2654435761 >>> 0;
  return () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Trifft den Wächter in den nächsten `t` Sekunden etwas? */
function threat(f, t) {
  const p = f.player;
  for (const z of f.zones) { const left = z.warn - z.t; if (left < t && left > -0.05 && !z.done && inZone(z, p, 0.4)) return z.parry ? 'parry' : 'dash'; }
  for (const w of f.waves) { const d = Math.hypot(p.x - w.x, p.z - w.z) - w.r; if (!w.done && d > -0.5 && d < w.v * t + 0.7) return 'dash'; }
  for (const b of f.beams) {
    if (b.t < b.warn - t || b.t > b.warn + b.dur) continue;
    const a = Math.atan2(p.x - b.x, p.z - b.z), d = Math.hypot(p.x - b.x, p.z - b.z);
    let off = a - b.dir; off -= 6.2832 * Math.round(off / 6.2832);
    if (Math.abs(off) * d < b.w / 2 + 0.6 + Math.max(0, Math.sign(off) * b.spin) * d * t) return 'dash';
  }
  for (const s of f.bullets) {
    if (s.mine || s.dodged) continue;
    const x = s.x - p.x, z = s.z - p.z, v2 = s.vx * s.vx + s.vz * s.vz, tt = -(x * s.vx + z * s.vz) / v2;
    if (tt < 0 || tt > t) continue;
    if (Math.hypot(x + s.vx * tt, z + s.vz * tt) < s.r + 0.45) return s.parry ? 'parry' : 'dash';
  }
  return null;
}

/** Ein Spieler zum Aufrufen: drive(fight) einmal je Bild vor fight.update() */
export function createBot({ seed = 1, skill = 1, attack = true } = {}) {
  const r = seeded(seed + 99);
  let busy = 0;
  return (f) => {
    const p = f.player, goal = f.target();
    busy -= 1 / 60;
    f.input.x = f.input.z = 0;
    const danger = busy <= 0 ? threat(f, 0.14) : null;
    if (danger) {
      if (r() < skill) {
        if (danger === 'dash') { const a = r() < 0.5 ? 1 : -1, d = Math.atan2(f.boss.x - p.x, f.boss.z - p.z) + a * 1.3; f.input.x = Math.sin(d); f.input.z = Math.cos(d); }
        f.press(danger); busy = 0.12;
      } else busy = 0.5;
    } else if (attack && goal) {
      const d = Math.hypot(goal.x - p.x, goal.z - p.z) - goal.r, far = d + goal.r || 1, x = (goal.x - p.x) / far, z = (goal.z - p.z) / far;
      // Im dichten Geschossregen Abstand halten: weiter außen sind die Lücken größer
      if (f.bullets.filter((s) => !s.mine).length > 8 && r() < skill * 1.2) {
        const s = d < 6.5 ? -1 : 0.1;
        f.input.x = x * s + z * 0.35; f.input.z = z * s - x * 0.35;
        if (p.energy >= 25 && r() < 0.1) f.press('lance');
      } else if (d > 2) { f.input.x = x; f.input.z = z; if (p.energy > 60 && r() < 0.03) f.press('lance'); } else if (!p.want) f.press('slash');
    }
  };
}

export function play(def, { seed = 1, skill = 1, max = 400, attack = true, onStep } = {}) {
  const f = new Fight(def, { rand: seeded(seed), intro: 0.2 }), drive = createBot({ seed, skill, attack });
  for (let t = 0; t < max && f.state !== 'won' && f.state !== 'lost'; t += 1 / 60) {
    drive(f);
    f.update(1 / 60);
    onStep?.(f);
    f.events.length = 0;
  }
  return f;
}

if (globalThis.process?.argv[1]?.endsWith('bot.js')) {
  const n = +process.argv[2] || 40;
  for (const def of BOSSES) for (const skill of [1, 0.85, 0.7, 0.5]) {
    let won = 0, time = 0, hp = 0, hurt = 0, parry = 0, perfect = 0;
    for (let i = 0; i < n; i++) { const f = play(def, { seed: i + 1, skill }); hurt += f.count.hurt; parry += f.count.parry; perfect += f.count.perfect; if (f.state === 'won') { won++; time += f.time; hp += f.player.hp; } }
    console.log(def.name.padEnd(12), `Können ${skill}`.padEnd(12), `gewonnen ${Math.round((won / n) * 100)} %`.padEnd(16), `Zeit ${(time / won).toFixed(0)} s, Rest-HP ${(hp / won).toFixed(0)}, Treffer ${(hurt / n).toFixed(1)}, Paraden ${(parry / n).toFixed(1)}, perfekt ${(perfect / n).toFixed(1)}`);
  }
}
