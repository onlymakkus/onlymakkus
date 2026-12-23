// Die drei aktiven Skills. Ihre Wirkung läuft in der Welt, das HUD liest nur `left` und `cd`.
import { SKILLS } from './balance.js';

export const SKILL_KEYS = ['emp', 'over', 'stasis'];
export const SKILL_INFO = {
  emp: { name: 'EMP-Schockwelle', icon: 'emp', keys: '1 / Q', text: 'Stößt den Schwarm zurück, betäubt und bricht Schüsse, Sturmläufe und Boss-Angriffe ab.' },
  over: { name: 'Kern-Überladung', icon: 'over', keys: '2 / E', text: '5 Sekunden doppelte Feuerrate, alle Projektile durchschlagen.' },
  stasis: { name: 'Stasis-Feld', icon: 'stasis', keys: '3 / Leertaste', text: 'Bremst alles im weiten Umkreis und repariert den Kern.' },
};
export const newSkills = () => ({ emp: { left: 0 }, over: { left: 0, on: 0 }, stasis: { left: 0, on: 0 } });
export const skillCd = (p, key) => SKILLS[key].cd * p.mods.cd;

export function updateSkills(w, dt) {
  const { p } = w, s = p.skills;
  for (const k of SKILL_KEYS) s[k].left = Math.max(0, s[k].left - dt);
  s.over.on = Math.max(0, s.over.on - dt);
  if (s.stasis.on > 0) {
    s.stasis.on -= dt;
    p.hp = Math.min(p.maxHp, p.hp + (SKILLS.stasis.heal * p.maxHp * dt) / SKILLS.stasis.time);
  }
}

/** Zündet einen Skill. false, solange er abkühlt. */
export function cast(w, key) {
  const { p } = w, s = p.skills[key];
  if (w.over || !s || s.left > 0) return false;
  s.left = skillCd(p, key);
  if (key === 'emp') emp(w);
  else { s.on = SKILLS[key].time; if (key === 'over') w.fx.overdrive(p); else w.fx.stasis(p, SKILLS.stasis.radius); }
  return true;
}

function emp(w) {
  const { p } = w, c = SKILLS.emp, r = c.radius * p.mods.area;
  for (const e of [...w.near(p.x, p.y, r)]) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1, f = c.force * (1 - 0.5 * Math.min(1, d / r));
    e.stun = Math.max(e.stun, e.t.boss ? c.boss : c.stun);
    e.mode = 0;
    e.clock = Math.max(e.clock, 0.8);
    e.shield = 0;
    w.hit(e, c.dmg, 'area', (dx / d) * f, (dy / d) * f);
  }
  for (let i = w.foeShots.n - 1; i >= 0; i--) { const s = w.foeShots.items[i]; if (Math.hypot(s.x - p.x, s.y - p.y) < r) w.foeShots.free(i); }
  if (w.boss?.stun > 0) w.dropZones();
  w.fx.emp(p, r);
}
