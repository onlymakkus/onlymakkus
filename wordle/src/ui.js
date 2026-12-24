// Alles, was man sieht: Spielfeld, Tastatur, Animationen, Funken und Fenster.
import { burst, popup, shake as jolt } from './fx.js';
import { COLS, ROWS, dayIndex, emojiGrid, evaluate, formatDay, isPlayable, keyOf, letterStates } from './game.js';

export const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const el = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
};
const SPOKEN = { correct: 'richtig', present: 'andere Stelle', absent: 'nicht enthalten' };

/* ---------- Spielfeld ---------- */
let tiles = [];
let round = 0; // Steigt bei jedem Tageswechsel, laufende Animationen brechen dann ab.

function paint(tile, letter, state) {
  tile.textContent = letter;
  tile.className = `tile ${state ?? (letter ? 'filled' : '')}`;
  if (letter) tile.setAttribute('aria-label', state ? `${letter}, ${SPOKEN[state]}` : letter);
  else tile.removeAttribute('aria-label');
}

export function renderBoard(game) {
  round++;
  tiles = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => el('div', 'tile')));
  $('board').replaceChildren(...tiles.map((row) => { const r = el('div', 'row'); r.append(...row); return r; }));
  game.guesses.forEach((guess, r) => evaluate(guess, game.word).forEach((s, c) => paint(tiles[r][c], guess[c], s)));
  renderDraft(game);
  paintKeys(letterStates(game));
}

export function renderDraft({ guesses, draft }) {
  tiles[guesses.length]?.forEach((tile, c) => { if (tile.textContent !== (draft[c] ?? '')) paint(tile, draft[c] ?? ''); });
}

export function pop({ guesses, draft }) {
  if (calm.matches) return;
  tiles[guesses.length][draft.length - 1].animate([{ transform: 'scale(.86)' }, { transform: 'scale(1.09)', offset: 0.45 }, { transform: 'none' }], { duration: 150, easing: 'ease-out' });
}

export function shake(r) {
  if (calm.matches) return;
  const x = [0, -7, 6, -5, 4, -2, 0].map((v) => ({ transform: `translateX(${v}px)` }));
  tiles[r][0].parentNode.animate(x, { duration: 420, easing: 'ease-in-out' });
}

/** Deckt Reihe r auf. Liefert false, wenn inzwischen ein anderer Tag offen ist. */
export async function reveal(game, r, onTile) {
  const mine = round;
  const guess = game.guesses[r];
  await Promise.all(evaluate(guess, game.word).map(async (state, c) => {
    const tile = tiles[r][c];
    const show = () => {
      paint(tile, guess[c], state);
      onTile(c, state);
      if (state === 'correct') burst(tile, ['#7dffcf', '#d8fff0'], { count: 9, speed: 150, size: 6 });
      else if (state === 'present') burst(tile, ['#ffd27a', '#fff0cc'], { count: 6, speed: 120, size: 5 });
    };
    await wait(c * (calm.matches ? 60 : 230));
    if (mine !== round) return;
    if (calm.matches) { show(); return; }
    const flip = (from, to, easing) => tile.animate([{ transform: `perspective(420px) rotateX(${from}deg)` }, { transform: `perspective(420px) rotateX(${to}deg)` }], { duration: 230, easing, fill: 'forwards' });
    const down = flip(0, 90, 'ease-in');
    await down.finished;
    if (mine !== round) return;
    show();
    const up = flip(-90, 0, 'ease-out');
    down.cancel();
    await up.finished;
    up.cancel();
  }));
  if (mine !== round) return false;
  paintKeys(letterStates(game));
  return true;
}

/* ---------- Tastatur ---------- */
const LAYOUT = ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', '+YXCVBNM-'];
const keys = {};

export function buildKeyboard(onKey) {
  for (const line of LAYOUT) {
    const row = el('div', 'keys');
    for (const ch of line) {
      const value = { '+': 'Enter', '-': 'Backspace' }[ch] ?? ch;
      const b = el('button', value === ch ? 'key' : 'key big', value === ch ? ch : 'ENTER');
      b.type = 'button';
      b.dataset.key = value;
      if (ch === '-') {
        b.innerHTML = '<svg viewBox="0 0 24 20"><path d="M8 3h13v14H8l-6-7zM11.5 7.5l5 5M16.5 7.5l-5 5"/></svg>';
        b.setAttribute('aria-label', 'Löschen');
      }
      keys[value] = b;
      row.append(b);
    }
    $('keyboard').append(row);
  }
  const find = (e) => e.target.closest('[data-key]')?.dataset.key;
  // pointerdown statt click: reagiert beim Berühren und kennt mehrere Finger zugleich.
  $('keyboard').addEventListener('pointerdown', (e) => {
    if (e.button || !find(e)) return;
    e.preventDefault();
    press(find(e));
    onKey(find(e));
  });
  // Tastaturbedienung und Vorlesehilfen lösen nur click aus.
  $('keyboard').addEventListener('click', (e) => { if (e.detail === 0 && find(e)) onKey(find(e)); });
}

export function press(key) {
  const b = keys[key];
  if (!b) return;
  b.classList.add('down');
  setTimeout(() => b.classList.remove('down'), 90);
}

function paintKeys(states) {
  for (const [k, b] of Object.entries(keys)) {
    if (k.length > 1) continue;
    b.className = `key ${states[k] ?? ''}`;
    b.setAttribute('aria-label', states[k] ? `${k}, ${SPOKEN[states[k]]}` : k);
  }
}

/* ---------- Hinweise ---------- */
let toastTimer;
export function toast(text, ms = 1700) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}
export const hideToast = () => $('toast').classList.remove('show');
export const say = (text) => { $('live').textContent = text; };

/** Zeile über dem Spielfeld: heute oder Archiv, dazu die passenden Knöpfe */
export function renderDay({ key, today, status, onToday, onResult }) {
  const parts = [];
  const pill = (text, action) => { const b = el('button', 'pill', text); b.type = 'button'; b.onclick = action; parts.push(b); };
  if (key === today) parts.push(el('span', '', `Heute, ${formatDay(key, { day: 'numeric', month: 'long' })}`));
  else {
    const sameYear = key.slice(0, 4) === today.slice(0, 4);
    const date = formatDay(key, { day: 'numeric', month: 'short', ...(!sameYear && { year: 'numeric' }) }).replace(/\.$/, '');
    parts.push(el('span', 'badge', `ARCHIV · ${date}`));
    pill('Heute', onToday);
  }
  if (status === 'won' || status === 'lost') pill('Ergebnis', onResult);
  $('day').replaceChildren(...parts);
}

/* ---------- Sieg und Niederlage ---------- */
export const lost = () => jolt($('board'), 8);

export function celebrate(r) {
  const glow = document.querySelector('.glow.win');
  glow.classList.remove('on');
  void glow.offsetWidth; // Animation von vorn
  glow.classList.add('on');
  popup($('day'), ['Volltreffer!', 'Genial!', 'Stark!', 'Gelöst!', 'Geschafft!', 'Puh, knapp!'][r], '#7dffcf');
  jolt($('board'), 4);
  if (calm.matches) return;
  tiles[r].forEach((tile, c) => tile.animate(
    [{ transform: 'none' }, { transform: 'translateY(-32%)', offset: 0.36 }, { transform: 'none', offset: 0.66 }, { transform: 'translateY(-8%)', offset: 0.82 }, { transform: 'none' }],
    { duration: 720, delay: c * 95, easing: 'ease-in-out' },
  ));
  sparks(tiles[r][0].parentNode.getBoundingClientRect());
}

function sparks(box) {
  const canvas = $('sparks');
  const g = canvas.getContext('2d');
  const scale = Math.min(devicePixelRatio || 1, 2);
  // Nur so groß wie der Funkenflug, nicht das ganze Fenster
  const width = Math.min(innerWidth, box.width + 420), height = Math.min(innerHeight, 640);
  const left = Math.max(0, box.left + box.width / 2 - width / 2), top = Math.min(innerHeight - height, Math.max(0, box.top - 330));
  Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  canvas.hidden = false;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const dots = ['#7dffcf', '#ffe2a0', '#d8fff0'].map((color) => {
    const s = document.createElement('canvas');
    s.width = s.height = 32;
    const c = s.getContext('2d'), fade = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    fade.addColorStop(0, '#fff');
    fade.addColorStop(0.18, color);
    fade.addColorStop(0.4, `${color}44`);
    fade.addColorStop(1, `${color}00`);
    c.fillStyle = fade;
    c.fillRect(0, 0, 32, 32);
    return s;
  });
  const list = Array.from({ length: 64 }, (_, i) => {
    const x = Math.random();
    return {
      x: box.left - left + x * box.width, y: box.top - top + box.height / 2, vx: (x - 0.5) * 420 + (Math.random() - 0.5) * 160, vy: -120 - Math.random() * 330,
      size: 7 + Math.random() * 13, delay: x * 0.4 + Math.random() * 0.2, life: 0.9 + Math.random() * 0.9, dot: dots[i % 3],
    };
  });
  let last = performance.now(), age = 0;
  const id = (sparks.id = (sparks.id ?? 0) + 1);
  requestAnimationFrame(function frame(now) {
    if (id !== sparks.id) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    age += dt;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, width, height);
    g.globalCompositeOperation = 'lighter';
    let alive = false;
    for (const p of list) {
      const t = (age - p.delay) / p.life;
      if (t >= 1) continue;
      alive = true;
      if (t < 0) continue;
      p.vx *= 1 - 1.5 * dt;
      p.vy += 300 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.globalAlpha = Math.min(1, t * 8) * (1 - t) ** 1.4;
      g.drawImage(p.dot, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
    }
    if (alive) requestAnimationFrame(frame);
    else canvas.hidden = true;
  });
}

/* ---------- Fenster ---------- */
export function setupDialogs() {
  for (const d of document.querySelectorAll('dialog')) {
    // Klick neben das Fenster schließt es. Der Anfang zählt, damit Wischen nichts schließt.
    d.addEventListener('pointerdown', (e) => {
      const b = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) { e.preventDefault(); d.close(); }
    });
    d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
  }
}
export const dialogOpen = () => !!document.querySelector('dialog[open]');
export function openDialog(id) {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  $(id).showModal();
  $(id).focus({ preventScroll: true }); // sonst bekommt Schließen den Rahmen
  $(id).scrollTop = 0;
}

/** Ergebnis eines Tages oder, ohne game, nur die Statistik */
export function openResult({ game, status, key, today, stats }) {
  $('outcome').hidden = !game;
  if (game) {
    const n = game.guesses.length;
    $('resultTitle').textContent = status === 'won' ? ['Volltreffer!', 'Genial!', 'Stark!', 'Gelöst!', 'Geschafft!', 'Puh, knapp!'][n - 1] : 'Knapp daneben';
    const day = key === today ? 'Heute' : `Am ${formatDay(key, { day: 'numeric', month: 'long' })}`;
    $('resultText').textContent = status === 'won' ? `${day} in ${n} von ${ROWS} Versuchen gelöst.` : 'Das gesuchte Wort war:';
    $('solution').replaceChildren(...[...game.word].map((ch) => el('span', `tile ${status === 'won' ? 'correct' : 'filled'}`, ch)));
    $('emoji').textContent = emojiGrid(game);
    $('copy').textContent = 'Ergebnis kopieren';
  } else $('resultTitle').textContent = 'Statistik';

  $('numbers').replaceChildren(...[['Gespielt', stats.played], ['Gewonnen', `${stats.rate} %`], ['Serie', stats.streak], ['Beste Serie', stats.best]].map(([name, value]) => {
    const d = el('div');
    d.append(el('dt', '', name), el('dd', '', value));
    return d;
  }));
  const most = Math.max(1, ...stats.spread);
  $('spread').replaceChildren(...stats.spread.map((count, i) => {
    const li = el('li', status === 'won' && game.guesses.length === i + 1 ? 'now' : '', i + 1);
    const bar = el('span', '', count);
    bar.style.setProperty('--share', count / most);
    li.append(bar);
    return li;
  }));
  openDialog('result');
}

/* ---------- Archiv ---------- */
let month; // [Jahr, Monat 1–12]

export function openArchive({ current, today, games, onPick }) {
  month = current.split('-').slice(0, 2).map(Number);
  const total = dayIndex(today) + 1;
  const list = [...games].filter(([k]) => isPlayable(k, today)).map(([, g]) => g.status);
  const solved = list.filter((s) => s === 'won').length;
  const open = Array.from({ length: total }, (_, i) => keyOf(i)).filter((k) => (games.get(k)?.status ?? 'open') === 'open');
  $('archiveSum').textContent = `${solved} von ${total} Tagen gelöst, ${open.length} noch offen.`;
  $('random').disabled = !open.length;
  $('random').onclick = () => onPick(open[Math.floor(Math.random() * open.length)]);

  const code = ([y, m]) => `${y}-${String(m).padStart(2, '0')}`;
  const draw = () => {
    const [y, m] = month;
    const first = `${code(month)}-01`;
    $('monthName').textContent = formatDay(first, { month: 'long', year: 'numeric' });
    $('prevMonth').disabled = code(month) <= keyOf(0).slice(0, 7);
    $('nextMonth').disabled = code(month) >= today.slice(0, 7);
    const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    $('calendar').replaceChildren(...Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => {
      const key = `${code(month)}-${String(i + 1).padStart(2, '0')}`;
      const g = games.get(key);
      const status = g?.status ?? 'open';
      const playable = isPlayable(key, today);
      const b = el('button', `date ${status}${key === today ? ' today' : ''}`, i + 1);
      const spoken = { won: `gelöst in ${g?.tries} Versuchen`, lost: 'nicht geschafft', playing: 'angefangen', open: 'offen' }[status];
      b.type = 'button';
      b.disabled = !playable;
      b.setAttribute('aria-label', `${formatDay(key, { day: 'numeric', month: 'long' })}, ${playable ? spoken : 'noch gesperrt'}`);
      if (status === 'won') b.append(el('small', '', `${g.tries}/${ROWS}`));
      if (status === 'lost') b.append(el('small', '', `X/${ROWS}`));
      if (key === current) b.setAttribute('aria-current', 'date');
      if (!i) b.style.gridColumnStart = offset + 1;
      b.onclick = () => onPick(key);
      return b;
    }));
  };
  const turn = (step) => { const at = month[0] * 12 + month[1] - 1 + step; month = [Math.floor(at / 12), (at % 12) + 1]; draw(); };
  $('prevMonth').onclick = () => turn(-1);
  $('nextMonth').onclick = () => turn(1);
  draw();
  openDialog('archive');
  $('calendar').querySelector('[aria-current]')?.focus({ focusVisible: false });
}
