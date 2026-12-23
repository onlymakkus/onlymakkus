// Fenster und Karten. Hier steht nur Darstellung, entschieden wird in main.js.
import { icon } from './icons.js';

export const $ = (id) => document.getElementById(id);
export const NUMBER = new Intl.NumberFormat('de-DE');
export const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

const TINTS = { gun: '#ff8a4f', saw: '#ffb46b', chain: '#8fe6ff', rail: '#ff7a5c', kryo: '#9fe8ff', turret: '#7fd8ff', rate: '#ff8a4f', amp: '#c7a4ff', aim: '#ffd27a', coolant: '#8fdcff', pickup: '#5fe6d6', shield: '#7fe9ff', speed: '#9fb8ff', vampire: '#ff7d9a', gravity: '#ffa45e', glass: '#ff6b81', over: '#ff9a4a', emp: '#7fe9ff', stasis: '#bd92ff', repair: '#9be3a6', splinter: '#ffcf5a', hp: '#ff8b9d', reactor: '#ff8a4f', luck: '#9be3a6' };
export const tint = (name) => TINTS[name] || '#aac3ff';

/** Ein Element nach dem anderen, ohne Bibliothek */
export function el(tag, className, html = '') {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.innerHTML = html;
  return e;
}
export function replay(e, name) {
  e.classList.remove(name);
  void e.offsetWidth;
  e.classList.add(name);
}

/** Was Esc im offenen Fenster tut */
let escape = null;
export const pressEscape = () => escape?.();
export const sheetOpen = () => !$('veil').hidden;

export function openSheet(kind, title, text, { stats = [], cards = [], more = [], actions = [], esc = null } = {}) {
  const sheet = $('sheet');
  sheet.dataset.kind = kind;
  $('sheetTitle').textContent = title;
  $('sheetText').innerHTML = text;
  $('sheetStats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('cards').replaceChildren(...cards);
  $('more').replaceChildren(...more);
  $('actions').replaceChildren(...actions.map(({ label, go, href, primary, wide }) => {
    const b = el(href ? 'a' : 'button', `btn${primary ? ' primary' : ''}${wide ? ' wide' : ''}`);
    b.textContent = label;
    if (href) b.href = href; else { b.type = 'button'; b.onclick = go; }
    return b;
  }));
  escape = esc;
  $('veil').hidden = false;
  sheet.scrollTop = 0;
  sheet.focus({ preventScroll: true });
}
export function closeSheet() {
  $('veil').hidden = true;
  escape = null;
  document.activeElement?.blur();
}

/** Karte beim Stufenaufstieg */
export function upgradeCard(c, index) {
  const b = el('button', `card ${c.kind}${c.rare ? ' rare' : ''}`, `${icon(c.icon)}<em>${c.rare ? 'Selten: ' : ''}${c.group}</em><strong>${c.name}</strong><p>${c.text}</p>${c.hint ? `<small>${c.hint}</small>` : ''}<kbd>${index}</kbd>`);
  b.type = 'button';
  b.style.setProperty('--tint', c.kind === 'evo' ? '#ffcf5a' : c.kind === 'risk' ? '#ff5470' : tint(c.icon));
  return b;
}
/** Ausbau im Kern-Labor */
export function trackCard(t, tier, max, cost, funds, buy) {
  const full = cost === null, now = tier ? t.value(tier) : 'noch nichts';
  const b = el('button', `card track${full ? ' owned' : ''}`, `${icon(t.icon)}<strong>${t.name}</strong><p>${t.what}</p><p class="step"><span>${now}</span>${full ? '' : `<i>→</i><b>${t.value(tier + 1)}</b>`}</p><div class="pips" role="img" aria-label="Stufe ${tier} von ${max}">${Array.from({ length: max }, (_, i) => `<i${i < tier ? ' class="on"' : ''}></i>`).join('')}</div><span class="price">${full ? 'Voll ausgebaut' : `${icon('splinter')}${NUMBER.format(cost)}${funds < cost ? `<small>es fehlen ${NUMBER.format(cost - funds)}</small>` : ''}`}</span>`);
  b.type = 'button';
  b.style.setProperty('--tint', tint(t.icon));
  b.disabled = full || funds < cost;
  b.onclick = buy;
  return b;
}
export function kitList(items) {
  return items.map((i) => {
    const li = el('li', `${i.evolved ? 'evo' : ''}${i.risk ? 'risk' : ''}`, `${icon(i.icon)}<b>${i.evolved ? '★' : i.level}</b><span>${i.name}</span>`);
    li.style.setProperty('--tint', i.evolved ? '#ffcf5a' : i.risk ? '#ff5470' : tint(i.icon));
    return li;
  });
}
