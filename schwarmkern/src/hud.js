// Anzeigen über dem laufenden Spiel. Es wird nur angefasst, was sich geändert hat.
import { isBossWave } from './balance.js';
import { SKILL_KEYS, SKILL_INFO, skillCd } from './skills.js';
import { canArm } from './waves.js';
import { phaseOf } from './enemies.js';
import { loadout } from './upgrades.js';
import { icon } from './icons.js';
import { $, NUMBER, clock, el, kitList, replay, tint } from './ui.js';

export function createHud({ onSkill, onArm }) {
  const seen = new Map();
  let wait = 0, kitKey = '', mark = null, gems = null;
  const change = (key, v) => { if (seen.get(key) === v) return false; seen.set(key, v); return true; };
  const text = (id, v) => { if (change(id, v)) $(id).textContent = v; };
  const fill = (id, value) => { const v = Math.round(Math.max(0, Math.min(1, value)) * 400) / 400; if (change(id, v)) $(id).style.transform = `scaleX(${v})`; };
  const toggle = (id, name, on) => { if (change(`${id}.${name}`, on)) $(id).classList.toggle(name, on); };

  $('coinIcon').innerHTML = icon('splinter');
  const buttons = SKILL_KEYS.map((key, i) => {
    const info = SKILL_INFO[key], b = el('button', 'skill', `<i class="dial"></i>${icon(info.icon)}<b></b><kbd>${i + 1}</kbd>`);
    b.type = 'button';
    b.style.setProperty('--tint', tint(info.icon));
    b.setAttribute('aria-label', `${info.name} (${info.keys})`);
    b.title = info.name;
    // Schon beim Auflegen, nicht erst beim Loslassen
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); onSkill(key); });
    $('skills').append(b);
    return b;
  });
  $('arm').addEventListener('pointerdown', (e) => { e.preventDefault(); onArm(); });

  return {
    clear() { seen.clear(); wait = 0; kitKey = ''; mark = gems = null; $('streak').classList.remove('on'); },
    /** Skill noch nicht bereit */
    deny(key) { replay(buttons[SKILL_KEYS.indexOf(key)], 'deny'); },
    draw(world, dt) {
      const { p, boss, flow } = world, low = p.hp < p.maxHp * 0.3 && !world.over;
      const pain = Math.round(Math.max(p.hurt * 0.9, low ? 0.45 + Math.sin(world.time * 5) * 0.2 : 0) * 20) / 20;
      if (change('pain', pain)) { $('pain').style.opacity = pain; $('pain').style.visibility = pain ? 'visible' : 'hidden'; }
      toggle('edge', 'on', p.skills.over.on > 0 && !world.over);
      if ((wait -= dt) > 0) return;
      wait = 0.08;
      const bossWave = isBossWave(world.wave), n = Math.max(1, world.wave);
      text('time', clock(world.time));
      text('wave', bossWave ? `Welle ${n}: Boss` : flow.phase === 'rest' ? 'Atempause' : `Welle ${n}${flow.overload ? ', überladen' : ''}`);
      toggle('clock', 'boss', bossWave && flow.phase === 'boss');
      toggle('clock', 'hot', flow.overload);
      fill('waveBar', bossWave ? 1 : flow.done);
      fill('xpBar', p.xp / world.need);
      text('level', p.level);
      text('hp', Math.ceil(p.hp));
      fill('hpBar', p.hp / p.maxHp);
      fill('shieldBar', p.shield.max ? p.shield.hp / p.shield.max : 0);
      text('kills', NUMBER.format(world.kills));
      text('splinters', NUMBER.format(world.splinters));
      if (gems !== null && world.splinters > gems) replay($('splinters'), 'bump');
      gems = world.splinters;
      // Alle 100 Kills ein kurzer Ruf. Der erste Blick nach dem Start merkt sich nur den Stand.
      const step = Math.floor(world.kills / 100);
      if (mark !== null && step > mark) { $('streak').textContent = `${NUMBER.format(step * 100)} Kills`; replay($('streak'), 'on'); }
      mark = step;
      if (boss) { fill('bossHp', boss.hp / boss.maxHp); text('bossPhase', `Phase ${phaseOf(boss) + 1} von 3`); toggle('bossbar', 'guard', boss.guard > 0); }
      const offer = canArm(world);
      if (change('offer', offer)) $('arm').hidden = !offer;
      if (offer && change('armed', flow.armed)) { $('arm').setAttribute('aria-pressed', flow.armed); $('armTitle').textContent = flow.armed ? 'Überladung ist scharf' : 'Überladung zünden'; }
      SKILL_KEYS.forEach((key, i) => {
        const s = p.skills[key], full = skillCd(p, key), b = buttons[i], left = Math.ceil(s.left), turn = Math.round((1 - s.left / full) * 120) / 120, on = (s.on || 0) > 0;
        if (change(`cd${i}`, turn)) b.firstElementChild.style.setProperty('--turn', `${turn * 360}deg`);
        if (change(`left${i}`, left)) { b.querySelector('b').textContent = left || ''; b.classList.toggle('ready', !left); }
        if (change(`on${i}`, on)) b.classList.toggle('active', on);
      });
      const items = loadout(p), key = items.map((x) => x.name + x.level).join();
      if (key !== kitKey) { kitKey = key; $('kit').replaceChildren(...kitList(items)); }
    },
  };
}
