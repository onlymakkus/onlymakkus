// Darstellung: zeigt den Stand, den der Host geschickt hat. Kennt den Song erst,
// wenn aufgelöst ist.
import { create as createQr } from 'qrcode';
import { atmosphere, burst, centerOf, flash, ring, tapGlow } from './polish.js';
import { answerFor, category, decadeOf, isJoker, WHEELS } from './game.js';
import { Disco } from './disco.js';

export const $ = (id) => document.getElementById(id);
const { body } = document;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** el('b', 'klasse', 'Text' | [Kinder]) */
export function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (Array.isArray(content)) node.append(...content.filter(Boolean));
  else if (content !== undefined) node.textContent = content;
  return node;
}
const show = (id, on) => { $(id).hidden = !on; };
const text = (id, s) => { if ($(id).textContent !== s) $(id).textContent = s; };
const names = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} und ${list.at(-1)}`);

export class UI {
  constructor({ sound, act, host }) {
    Object.assign(this, { sound, act, host });
    this.state = null;
    this.music = { state: 'none' };
    this.shownAt = 0;
    atmosphere({ after: document.querySelector('.light') });
    tapGlow('.btn, .buzz, .modes button');
    this.disco = new Disco($('disco'), {
      onClick: (speed) => { if (this.state?.host) sound.click(speed); },
      onLand: (silent) => {
        if (!silent && this.state?.host) { sound.land(); navigator.vibrate?.(40); }
        this.#lights(false);
        this.#paint();
        const hit = this.state?.category && category(this.state.category, this.state.options.pivot);
        if (!silent && hit && $('stage').clientWidth) {
          const at = centerOf($('stage'));
          ring(at.x, at.y, { color: hit.color, radius: at.w * 0.62, width: 6, life: 0.8 });
          burst(at.x, at.y - at.h * 0.4, { colors: [hit.color, '#fff'], count: 34, speed: 380 });
          flash(hit.color, 0.3);
        }
      },
    });
    this.disco.setTimer(() => {
      const t = this.state?.timer;
      if (!t || this.state.phase !== 'round') return null;
      if (!t.total) return { frac: t.running ? 1 : 0, hot: false };
      const left = this.left();
      return { frac: left / t.total, hot: left <= 5000 && left > 0 };
    });
    this.#spots();
    for (const [grid, button] of [['grid', 'bingo'], ['ownGrid', 'ownBingo']]) {
      $(grid).onclick = (e) => {
        const cell = e.target.closest('button');
        if (cell && !cell.disabled) { act({ a: 'mark', i: Number(cell.dataset.i) }); sound.mark(); }
      };
      $(button).onclick = () => act({ a: 'bingo' });
    }
    // pointerdown statt click: beim Buzzern zählt jede Zehntelsekunde
    $('buzz').onpointerdown = () => this.#buzz();
    $('buzz').onclick = () => this.#buzz();
    for (const d of document.querySelectorAll('dialog')) {
      d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    }
    this.ticker = setInterval(() => this.#tick(), 100);
  }

  #buzz() {
    if (!this.state?.buzz.open) return;
    this.state.buzz.open = false;
    this.sound.buzz();
    navigator.vibrate?.(80);
    this.act({ a: 'buzz', round: this.state.round });
  }

  // ---------- Bildschirme ----------
  screen(name) {
    body.dataset.screen = name;
    // Es gibt nur eine Kugel, sie zieht dorthin um, wo sie gebraucht wird.
    const home = { menu: 'heroStage', board: 'boardStage', play: 'playStage' }[name];
    if (home && $('stage').parentNode.id !== home) $(home).append($('stage'));
    $('stage').disabled = name !== 'play';
    if (name === 'menu') { this.disco.setWheel([]); this.disco.clear(); this.#lights(false); $('core').replaceChildren(); }
  }
  waiting(title, info) {
    text('waitTitle', title);
    text('waitText', info);
    this.screen('wait');
  }
  reset() {
    this.state = null;
    this.key = '';
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
  }

  left() {
    const t = this.state?.timer;
    if (!t) return 0;
    return t.running && t.total ? Math.max(0, t.left - (performance.now() - this.shownAt)) : t.left;
  }

  // ---------- Stand anzeigen ----------
  render(state) {
    const old = this.state;
    this.state = state;
    this.shownAt = performance.now();
    this.screen(state.host ? 'play' : state.options.mode === 'bingo' ? 'board' : 'buzzer');
    body.dataset.mode = state.options.mode;
    body.dataset.phase = state.phase;

    const { options } = state;
    this.disco.setWheel(options.mode === 'bingo' ? [0, 1].flatMap(() => WHEELS[options.wheel].map((k) => category(k, options.pivot))) : []);
    const spin = state.spin ? `${state.round}:${state.spin.seg}` : '';
    if (spin !== this.key) {
      this.key = spin;
      if (!spin) this.disco.clear();
      else {
        this.disco.spin(state.spin.seg, state.spin.age);
        if (state.host && this.disco.spinning) this.sound.whoosh();
        this.#lights(!!this.disco.spinning);
      }
    }
    // Töne für den ganzen Tisch macht nur das Gerät der Spielleitung.
    if (state.host && old) {
      if (!old.timer.done && state.timer.done && state.phase === 'round') { this.sound.timeUp(); navigator.vibrate?.([80, 60, 80]); }
      if (old.phase !== 'solution' && state.phase === 'solution') this.sound.reveal();
      if (state.buzz.holder >= 0 && old.buzz.holder < 0) { this.sound.buzz(); navigator.vibrate?.(120); }
      if (state.players.length > old.players.length) this.sound.join();
    }
    if (state.bingo.names.length && (!old || state.bingo.n > old.bingo.n)) this.#celebrate(state, !old);
    else if (!state.bingo.names.length && $('win').open) $('win').close();
    this.#paint();
    if (old) this.#juice(old, state);
  }

  /** Nur Optik: Was hat sich seit dem letzten Stand getan? */
  #juice(old, s) {
    const at = (id) => ($(id)?.clientWidth ? centerOf($(id)) : null);
    if (old.phase !== 'solution' && s.phase === 'solution') {
      const p = at('solution') ?? at('boardStage') ?? { x: innerWidth / 2, y: innerHeight * 0.35 };
      burst(p.x, p.y - (p.h ?? 0) / 2, { colors: ['#ffc247', '#ff3d9a', '#35d6f0', '#fff'], count: 44, speed: 460 });
      flash('#ffc247', 0.28);
    }
    if (s.buzz.holder >= 0 && !(old.buzz.holder >= 0)) {
      const p = at('buzz') ?? at('buzzed');
      if (p) {
        ring(p.x, p.y, { color: '#ff3d9a', radius: 180, width: 6 });
        burst(p.x, p.y, { colors: ['#ff3d9a', '#fff'], count: 30, speed: 420 });
      }
    }
    if (!s.board || !old.board || old.board.cells.length !== s.board.cells.length) return;
    for (const grid of ['grid', 'ownGrid']) {
      if (!$(grid).clientWidth) continue;
      s.board.cells.forEach((c, i) => {
        if (!c.mark || old.board.cells[i].mark) return;
        const p = centerOf($(grid).children[i]), color = category(c.k, s.options.pivot).color;
        burst(p.x, p.y, { colors: [color, '#fff'], count: 24, speed: 260 });
        ring(p.x, p.y, { color, radius: 60 });
      });
    }
  }

  get spinning() { return !!this.disco.spinning; }

  #paint() {
    const s = this.state;
    if (!s) return;
    const { options, phase, buzz } = s, bingo = options.mode === 'bingo';
    const cat = s.category && !this.spinning ? category(s.category, options.pivot) : null;
    const accent = cat?.color ?? '';
    body.style.setProperty('--cat', accent || 'var(--amber)');

    const joker = s.category && isJoker(options, s.category) ? ' Das ist der Joker: Wer richtig liegt, kreuzt ein beliebiges Feld an.' : '';
    if (s.host) {
      const [title, hint] = phase === 'idle' ? ['Karte scannen', 'Halte den QR-Code einer Karte vor die Kamera.']
        : phase === 'ready' ? (bingo ? ['Dreh die Kugel', 'Tipp auf die Kugel, die Zeit läuft sofort mit.'] : ['Bereit', 'Tipp auf die Kugel, wenn der Song läuft.'])
          : this.spinning ? ['Kugel dreht sich', '']
            : bingo ? [cat?.name ?? '', (cat?.ask ?? '') + joker]
              : [s.timer.done ? 'Zeit ist um' : 'Wo gehört der Song hin?', 'Leg die Karte verdeckt in deine Zeitleiste.'];
      text('askTitle', title);
      text('hint', hint);
      show('ask', phase !== 'solution');
      show('playStage', phase !== 'solution');
      show('solution', phase === 'solution');
      if (phase === 'solution') this.#solution(s);

      const round = phase === 'round';
      show('controls', round || (bingo && !!s.board));
      show('pause', round && !s.timer.done);
      text('pause', s.timer.running ? 'Pause' : 'Weiter');
      show('more', round && !!s.timer.total);
      show('mine', bingo && !!s.board);
      $('mine').classList.toggle('call', !!s.board?.cells.some((c) => c.can) && !s.board.cells.some((c) => c.fresh));
      text('main', phase === 'round' ? 'Auflösen' : phase === 'solution' ? 'Nächste Karte scannen' : phase === 'ready' ? (bingo ? 'Kugel drehen' : 'Zeit starten') : 'Karte scannen');
      $('main').disabled = this.spinning;
      $('stage').disabled = this.spinning || phase === 'solution';
      $('stage').setAttribute('aria-label', phase === 'idle' ? 'Karte scannen' : phase === 'ready' ? (bingo ? 'Kugel drehen' : 'Zeit starten') : s.timer.running ? 'Pause' : 'Weiter');
      this.#buzzed(s);
      this.#paintMusic();
    } else if (bingo) {
      const [title, hint] = phase === 'solution' ? this.#shortSolution(s)
        : phase === 'round' ? (this.spinning ? ['Kugel dreht sich', ''] : [cat?.name ?? '', (s.timer.done ? 'Die Zeit ist um.' : cat?.ask ?? '')])
          : ['Gleich geht’s weiter', s.board?.cells.some((c) => c.can) ? 'Noch ein Kreuz offen? Dann jetzt.' : 'Die nächste Karte kommt.'];
      text('boardTitle', title);
      text('boardHint', hint);
      this.#board('grid', 'bingo', s);
    } else {
      const holder = s.players[buzz.holder], me = !!holder?.me;
      const [title, hint] = phase === 'solution' ? this.#shortSolution(s)
        : holder ? (me ? ['Du bist dran!', 'Nenn Titel und Interpret.'] : [`${holder.name} war schneller`, 'Kommt keine Antwort, geht es weiter.'])
          : buzz.out ? ['Diesmal nicht', 'Du bist in dieser Runde schon dran gewesen.']
            : phase === 'round' ? ['Kennst du den Song?', 'Drück, wenn du Titel und Interpret weißt.']
              : ['Gleich geht’s los', 'Die nächste Karte kommt.'];
      text('buzzTitle', title);
      text('buzzHint', hint);
      $('buzz').disabled = !buzz.open;
      $('buzz').dataset.state = me && phase !== 'solution' ? 'me' : holder ? 'locked' : buzz.open ? 'open' : 'off';
      const my = s.players.find((p) => p.me)?.tokens ?? 0;
      $('tokens').replaceChildren(...Array.from({ length: 5 }, (_, i) => el('i', i < my ? 'on' : '')));
      $('tokens').append(el('span', '', `${my} ${my === 1 ? 'Token' : 'Tokens'}`));
    }
    if (s.host && s.board) {
      this.#board('ownGrid', 'ownBingo', s);
      text('ownHint', s.board.cells.some((c) => c.can) ? (s.joker ? 'Lagst du richtig? Dann kreuz ein beliebiges Feld an.' : 'Lagst du richtig? Dann kreuz ein leuchtendes Feld an.') : 'Nach dem Auflösen kannst du hier ein Feld ankreuzen.');
    }
    this.#tick();
  }

  #solution(s) {
    const { solution: a, options } = s, node = $('solution');
    const key = JSON.stringify([a, s.category, options.pivot]);
    if (node.dataset.key === key) return;
    node.dataset.key = key;
    const parts = [];
    const cat = s.category && category(s.category, options.pivot);
    if (!a.year && !a.title) parts.push(el('h2', '', 'Dreh die Karte um'), el('p', 'by', 'Zu dieser Karte fehlen mir die Daten. Titel, Interpret und Jahr stehen auf der Rückseite.'));
    else {
      if (a.year) parts.push(el('output', 'jahr', String(a.year)));
      parts.push(el('h2', a.title.length > 28 ? 'lang' : '', a.title), el('p', 'by', a.artist));
      if (a.year) parts.push(el('div', 'chips', [el('span', '', decadeOf(a.year)), el('span', '', answerFor('pivot', a, options.pivot))]));
      if (a.source === 'spotify') parts.push(el('p', 'note', 'Jahr laut Spotify. Bei Neuauflagen gilt das Jahr auf der Karte.'));
    }
    if (cat) {
      const right = answerFor(cat.key, a, options.pivot);
      const box = el('div', 'asked glass', [el('span', '', `Gefragt: ${cat.name}`), right && el('b', '', right)]);
      if (cat.key === 'solo') box.append(el('small', '', 'Auf der Karte zeigt ein Personen-Symbol eine Gruppe. Duette zählen als Gruppe.'));
      parts.push(box);
    }
    node.replaceChildren(...parts);
  }
  #shortSolution(s) {
    const a = s.solution;
    if (!a.title) return ['Aufgelöst', 'Schaut auf die Rückseite der Karte.'];
    return [String(a.year ?? a.title), a.year ? `${a.title} – ${a.artist}` : a.artist];
  }

  #buzzed(s) {
    const holder = s.players[s.buzz.holder], box = $('buzzed');
    box.hidden = !holder;
    if (!holder) return;
    const b = (label, fn, hot) => { const n = el('button', `btn small${hot ? ' yes' : ''}`, label); n.type = 'button'; n.onclick = fn; return n; };
    if (s.phase !== 'solution') box.replaceChildren(el('p', '', [el('b', '', holder.name), ' war zuerst am Buzzer']), b('Weiß es nicht', () => this.host.release()));
    else if (!s.buzz.judged) box.replaceChildren(el('p', '', ['Hatte ', el('b', '', holder.name), ' Titel und Interpret?']), b('Nein', () => this.host.judge(false)), b('Ja, + 1 Token', () => this.host.judge(true), true));
    else box.replaceChildren(el('p', '', s.buzz.judged === 'right' ? [el('b', '', holder.name), ` hat jetzt ${holder.tokens} ${holder.tokens === 1 ? 'Token' : 'Tokens'}`] : ['Kein Token für ', el('b', '', holder.name)]));
  }

  /** state: none | loading | playing | paused | off | error */
  setMusic(music) { this.music = music; this.#paintMusic(); }
  #paintMusic() {
    const s = this.state, m = this.music;
    if (!s?.host) return;
    const active = s.phase !== 'idle';
    show('music', active && !!m.text);
    $('music').dataset.state = m.state;
    text('musicText', m.text ?? '');
    show('musicDo', !!m.button);
    text('musicDo', m.button ?? '');
    $('musicDo').onclick = m.do ?? null;
    show('extern', active && !!m.extern);
    text('extern', s.phase === 'solution' ? 'Song in Spotify öffnen' : 'Song extern in Spotify öffnen');
    show('extern2', active && !!m.youtube);
    show('rescan', s.phase === 'ready');
  }

  #board(gridId, buttonId, s) {
    const { board, options } = s, grid = $(gridId);
    if (!board) return;
    if (grid.childElementCount !== board.cells.length) {
      grid.replaceChildren(...board.cells.map((_, i) => { const b = el('button'); b.type = 'button'; b.dataset.i = i; b.append(el('span')); return b; }));
      grid.style.setProperty('--n', board.size);
    }
    const line = new Set(board.lines.flat());
    board.cells.forEach((c, i) => {
      const b = grid.children[i], k = category(c.k, options.pivot);
      b.style.setProperty('--c', k.color);
      const label = b.firstChild;
      if (label.textContent !== k.short) label.textContent = k.short;
      b.className = [c.mark && 'mark', c.can && !c.mark && 'can', line.has(i) && 'line'].filter(Boolean).join(' ');
      b.disabled = !c.can;
      b.setAttribute('aria-pressed', c.mark);
    });
    const button = $(buttonId);
    button.disabled = !board.lines.length || board.called;
    text(buttonId, board.called ? 'Bingo gerufen' : 'BINGO!');
  }

  #tick() {
    const s = this.state, core = $('core');
    if (!s || (body.dataset.screen !== 'play')) { if (core.childElementCount) core.replaceChildren(); return; }
    let big = '', small = '';
    const left = this.left(), sec = Math.ceil(left / 1000);
    if (s.phase === 'idle') small = 'Scannen';
    else if (s.phase === 'ready') small = s.options.mode === 'bingo' ? 'Drehen' : 'Start';
    else if (s.phase === 'round' && !this.spinning) {
      if (s.timer.done) small = 'Zeit um';
      else if (s.timer.total) { big = String(sec); if (!s.timer.running) small = 'Pause'; } else small = s.timer.running ? '' : 'Pause';
    }
    const key = `${big}|${small}`;
    if (core.dataset.key !== key || !core.childElementCount) {
      core.dataset.key = key;
      core.replaceChildren(...[big && el('b', '', big), small && el('small', '', small)].filter(Boolean));
      core.classList.toggle('empty', !big && !small);
    }
    const hot = s.phase === 'round' && s.timer.running && !!s.timer.total && sec <= 5 && sec > 0;
    core.classList.toggle('hot', hot);
    if (hot && this.beat !== `${s.round}:${sec}` && !this.spinning) { this.beat = `${s.round}:${sec}`; this.sound.tick(sec === 1); }
  }

  // ---------- Licht ----------
  #spots() {
    const colors = ['#ff4a26', '#ffb43d', '#35d6f0', '#fff3e0'];
    for (let i = 0; i < 120; i++) {
      const a = i * 2.39996, r = 5 + Math.sqrt(i) * 4.4, s = el('i');
      s.style.cssText = `left:${50 + Math.cos(a) * r}%;top:${50 + Math.sin(a) * r}%;background:${colors[i % 4]};--s:${0.6 + (i % 5) * 0.22}`;
      $('spots').append(s);
    }
  }
  #lights(on) { $('spots').classList.toggle('on', on && !calm.matches); }

  #celebrate(state, quiet) {
    text('winName', state.bingo.me && !state.host ? 'Du hast gewonnen!' : `${names(state.bingo.names)} ${state.bingo.names.length > 1 ? 'haben' : 'hat'} eine volle Reihe.`);
    show('again', state.host);
    text('winClose', state.host ? 'Weiterspielen' : 'Tafel ansehen');
    for (const id of ['own', 'settings', 'room', 'rules']) if ($(id).open) $(id).close();
    if (!$('win').open) $('win').showModal();
    if (quiet) return;
    this.sound.bingo();
    navigator.vibrate?.([60, 40, 60, 40, 160]);
    this.#confetti();
  }
  #confetti() {
    if (calm.matches) return;
    const cv = $('fx'), c = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    // Ein offener Dialog liegt über allem, das Konfetti muss deshalb mit hinein.
    $('win').append(cv);
    const W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
    const colors = ['#ff4a26', '#ff7a1f', '#ffb43d', '#35d6f0', '#86dd5b', '#fff3e0'];
    const bits = Array.from({ length: 150 }, (_, i) => {
      const side = i % 2 ? 1 : 0, a = side ? Math.PI * (1.1 + Math.random() * 0.35) : Math.PI * (1.55 + Math.random() * 0.35), v = H * (0.7 + Math.random() * 0.75);
      return { x: side * W, y: H * 0.8, vx: Math.cos(a) * v * 0.62, vy: Math.sin(a) * v, r: Math.random() * 6, w: (5 + Math.random() * 7) * dpr, s: 4 + Math.random() * 8, c: colors[i % 6] };
    });
    let last = performance.now();
    const end = last + 3600;
    cancelAnimationFrame(this.party);
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      c.clearRect(0, 0, W, H);
      if (now > end || !$('win').open) return;
      c.globalAlpha = Math.min(1, (end - now) / 700);
      for (const b of bits) {
        b.vy += H * 1.15 * dt; b.vx *= 1 - 0.7 * dt; b.vy *= 1 - 0.6 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.s * dt;
        c.save();
        c.translate(b.x, b.y);
        c.rotate(b.r);
        c.scale(1, Math.cos(b.r * 1.7));
        c.fillStyle = b.c;
        c.fillRect(-b.w / 2, -b.w / 2, b.w, b.w);
        c.restore();
      }
      this.party = requestAnimationFrame(step);
    };
    this.party = requestAnimationFrame(step);
  }

  // ---------- Raum ----------
  room(link, code) {
    show('openRoom', !link);
    show('invite', !!link);
    show('closeRoom', !!link);
    if (!link) return;
    text('roomCode', code);
    const { modules } = createQr(link, { errorCorrectionLevel: 'M' });
    const { size } = modules, quiet = 3;
    let path = '';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
    $('qr').innerHTML = `<svg viewBox="${-quiet} ${-quiet} ${size + 2 * quiet} ${size + 2 * quiet}" shape-rendering="crispEdges"><path d="${path}"/></svg>`;
    $('qr').setAttribute('aria-label', `QR-Code zum Beitreten: ${link}`);
  }
  crew(state) {
    const classic = state.options.mode === 'classic';
    const small = (label, aria, fn) => { const b = el('button', 'tiny', label); b.type = 'button'; b.setAttribute('aria-label', aria); b.onclick = fn; return b; };
    $('crew').replaceChildren(...state.players.map((p, n) => el('li', p.online ? '' : 'off', [
      el('span', '', p.online ? p.name : `${p.name} (weg)`),
      classic && small('−', `${p.name}: Token abziehen`, () => this.host.addToken(n, -1)),
      classic && el('b', '', String(p.tokens)),
      classic && small('+', `${p.name}: Token geben`, () => this.host.addToken(n, 1)),
      small('×', `${p.name} entfernen`, () => this.host.kick(n)),
    ])));
  }
}
