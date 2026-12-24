// Darstellung: zeigt den Stand, den der Host geschickt hat. Eingaben gehen über
// `act` an den Host, was nur der Host darf, über `host`.
import { create as createQr } from 'qrcode';
import { atmosphere, burst, centerOf, confetti, flash, ring, shake, tapGlow } from './polish.js';
import { CATEGORIES } from './words.js';
import { MAX_PLAYERS, MIN_PLAYERS, TWO_FROM } from './game.js';

const $ = (id) => document.getElementById(id);
const { body } = document;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** el('b', 'klasse', 'Text' | [Kinder]) */
function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (Array.isArray(content)) node.append(...content.filter(Boolean));
  else if (content !== undefined) node.textContent = content;
  return node;
}
const names = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} und ${list.at(-1)}`);
const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const RULES = [
  { key: 'mode', label: 'Spielmodus', choices: [
    ['classic', 'Klassisch', 'Der Imposter weiß, dass er es ist, kennt aber das Wort nicht.'],
    ['undercover', 'Undercover', 'Der Imposter bekommt ein ähnliches Wort und ahnt selbst nichts.'],
  ] },
  { key: 'imposters', label: 'Imposter', choices: [[1, '1'], [2, '2']], note: `Zwei Imposter gehen ab ${TWO_FROM} Spielern.` },
  { key: 'hint', label: 'Kategorie-Hinweis', toggle: 'Der Imposter sieht, aus welcher Kategorie das Wort kommt.', only: 'classic' },
  { key: 'chance', label: 'Letzte Chance', toggle: 'Ein enttarnter Imposter darf das Wort einmal raten und so den Sieg stehlen.' },
  { key: 'wrong', label: 'Wenn ein Unschuldiger rausfliegt', choices: [['instant', 'Imposter gewinnt'], ['continue', 'Weiterspielen']] },
  { key: 'minutes', label: 'Diskussions-Timer', choices: [[0, 'Aus'], [1, '1'], [2, '2'], [3, '3'], [5, '5'], [8, '8 Min']] },
];

export class UI {
  constructor({ sound, act, host, kick }) {
    Object.assign(this, { sound, act, host, kick });
    this.timers = [];
    this.#bindCard();
    this.#bindButtons();
    this.#buildRules();
    // Liegt für alle Rollen gleich da und verrät deshalb nichts.
    atmosphere({ after: document.querySelector('.light') });
    tapGlow('.btn, #suspects button, .rules');
  }

  // ---------- Bildschirme ----------
  screen(name, mood = 'both') {
    if (body.dataset.screen !== name) {
      this.closeCard(true);
      body.dataset.screen = name;
    }
    if (name !== 'lobby' && $('settings').open) $('settings').close();
    body.dataset.mood = mood;
  }
  #later(fn, ms) { this.timers.push(setTimeout(fn, ms)); }
  #stop() { this.timers.forEach(clearTimeout); this.timers = []; }

  reset() {
    this.#stop();
    clearInterval(this.ticker);
    this.state = this.key = null;
    this.closeCard(true);
    $('fx').replaceChildren();
    $('tag').textContent = '';
  }

  waiting(title, text) {
    this.screen('wait');
    $('waitTitle').textContent = title;
    $('waitText').textContent = text;
  }

  /** @param {object} s Stand vom Host, @param {boolean} isHost */
  render(s, isHost) {
    const before = this.state;
    this.state = s;
    this.isHost = isHost;
    // Neue Phase? Nur dann laufen Töne und Animationen an.
    const key = `${s.phase}-${s.round}-${s.ballot}-${!!s.result?.missed}`;
    const fresh = key !== this.key;
    this.key = key;
    if (fresh) this.#stop();
    if (s.phase !== 'talk') clearInterval(this.ticker);
    $('tag').textContent = s.round && !['lobby', 'wait'].includes(s.phase) ? `Runde ${s.round}` : '';

    if (s.phase === 'wait') return this.waiting('Gleich dabei', 'Die Runde läuft schon. Bei der nächsten spielst du mit.');
    if (s.phase === 'lobby') {
      const joined = before?.phase === 'lobby' && s.seats.length > before.seats.length;
      if (joined) this.sound.join();
      this.#lobby(s);
      const chip = joined && $('crew').lastElementChild;
      if (chip) {
        const at = centerOf(chip);
        burst(at.x, at.y, { count: 20, speed: 220 });
        ring(at.x, at.y, { radius: 70 });
      }
      return;
    }
    if (s.phase === 'card' || s.phase === 'talk') return this.#play(s, fresh);
    if (s.phase === 'vote') return this.#vote(s, fresh);
    if (s.phase === 'reveal') return this.#reveal(s, fresh);
    if (s.phase === 'guess') return this.#guess(s, fresh);
    if (s.phase === 'over') return this.#over(s, fresh);
  }

  // ---------- Lobby ----------
  room({ code, link, ready }) {
    $('roomCode').textContent = ready ? code : '····';
    $('copy').disabled = $('share').disabled = !ready;
    $('share').hidden = !navigator.share;
    if (!ready) { this.qrLink = ''; return $('qr').replaceChildren(); }
    if (this.qrLink === link) return;
    this.qrLink = link;
    const { modules } = createQr(link, { errorCorrectionLevel: 'M' });
    const { size } = modules, quiet = 3;
    let path = '';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!modules.get(y, x)) continue;
        let w = 1;
        while (x + w < size && modules.get(y, x + w)) w++;
        path += `M${x} ${y}h${w}v1h-${w}z`;
        x += w - 1;
      }
    }
    $('qr').innerHTML = `<svg viewBox="${-quiet} ${-quiet} ${size + 2 * quiet} ${size + 2 * quiet}" shape-rendering="crispEdges"><path d="${path}"/></svg>`;
    $('qr').setAttribute('aria-label', `QR-Code zum Beitreten: ${link}`);
  }

  #lobby(s) {
    this.screen('lobby');
    $('lobby').classList.toggle('guest', !this.isHost);
    const n = s.seats.length;
    $('crewHead').textContent = `${n} von ${MAX_PLAYERS} dabei`;
    $('crew').replaceChildren(...s.seats.map((seat, i) => {
      const li = el('li', [i === s.you && 'me', !seat.online && 'off'].filter(Boolean).join(' '), [
        el('span', '', seat.name),
        i === 0 ? el('small', '', 'Host') : seat.wins ? el('small', '', `${seat.wins} ★`) : null,
      ]);
      if (this.isHost && i) {
        const b = el('button', '', '×');
        b.type = 'button';
        b.setAttribute('aria-label', `${seat.name} entfernen`);
        b.onclick = () => this.kick(i);
        li.append(b);
      }
      return li;
    }));
    const o = s.options, two = o.imposters === 2 && n >= TWO_FROM;
    $('rulesText').textContent = [
      o.mode === 'classic' ? 'Klassisch' : 'Undercover',
      `${two ? 2 : 1} Imposter`,
      o.minutes ? `${o.minutes} Min` : 'ohne Timer',
      o.cats.length === CATEGORIES.length ? 'alle Kategorien' : o.cats.length === 1 ? CATEGORIES.find((c) => c.id === o.cats[0]).name : `${o.cats.length} Kategorien`,
    ].join(' · ');
    $('rules').disabled = !this.isHost;
    $('rulesEdit').hidden = $('start').hidden = !this.isHost;
    const missing = MIN_PLAYERS - s.seats.filter((x) => x.online).length;
    $('start').disabled = missing > 0;
    $('start').textContent = missing > 0 ? `Noch ${missing === 1 ? 'ein Spieler fehlt' : `${missing} Spieler fehlen`}` : 'Runde starten';
    $('lobbyWait').hidden = this.isHost;
    $('lobbyWait').textContent = missing > 0 ? 'Es geht los, sobald mindestens drei da sind.' : 'Der Host startet die Runde.';
    this.#paintRules(o, n);
  }

  #buildRules() {
    const set = (key, value) => { this.sound.tap(); this.host.setOption(key, value); };
    const rows = RULES.map((r) => {
      const box = el('fieldset', '', [el('legend', '', r.label)]);
      box.dataset.rule = r.key;
      if (r.toggle) {
        const input = el('input');
        input.type = 'checkbox';
        input.onchange = () => set(r.key, input.checked);
        box.className = 'switch';
        box.append(el('label', '', [el('span', '', r.toggle), input, el('i')]));
      } else {
        box.append(el('div', 'seg', r.choices.map(([value, label]) => {
          const b = el('button', '', label);
          b.type = 'button';
          b.dataset.value = value;
          b.onclick = () => set(r.key, value);
          return b;
        })), el('p', 'note'));
      }
      return box;
    });
    const all = el('button', 'quiet', 'Alle auswählen');
    all.type = 'button';
    all.onclick = () => set('cats', CATEGORIES.map((c) => c.id));
    const cats = el('fieldset', '', [el('legend', '', 'Kategorien'), el('div', 'chips', CATEGORIES.map((c) => {
      const b = el('button', '', c.name);
      b.type = 'button';
      b.dataset.cat = c.id;
      b.onclick = () => {
        const on = this.state.options.cats;
        const next = on.length === CATEGORIES.length ? [c.id] : on.includes(c.id) ? on.filter((x) => x !== c.id) : [...on, c.id];
        if (next.length) set('cats', next);
      };
      return b;
    })), all]);
    $('settingsBody').append(...rows, cats);
  }
  #paintRules(o, n) {
    for (const r of RULES) {
      const box = document.querySelector(`[data-rule="${r.key}"]`);
      box.hidden = !!r.only && o.mode !== r.only;
      if (r.toggle) { box.querySelector('input').checked = o[r.key]; continue; }
      const value = r.key === 'imposters' && n < TWO_FROM ? 1 : o[r.key];
      for (const b of box.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', b.dataset.value === String(value));
        b.disabled = r.key === 'imposters' && b.dataset.value === '2' && n < TWO_FROM;
      }
      const note = r.note ? (n < TWO_FROM ? r.note : '') : r.choices.find(([v]) => v === value)?.[2] ?? '';
      box.querySelector('.note').textContent = note;
      box.querySelector('.note').hidden = !note;
    }
    for (const b of document.querySelectorAll('[data-cat]')) b.setAttribute('aria-pressed', o.cats.includes(b.dataset.cat));
  }

  // ---------- Geheime Karte ----------
  // Gedrückt halten zeigt sie, Loslassen verdeckt sie. Kurzes Antippen zeigt sie
  // zwei Sekunden, damit es auch ohne Halten geht (Vorlesehilfe, Tastatur).
  #bindCard() {
    const card = $('card');
    let since = 0;
    card.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      if (this.open) { since = 0; return this.closeCard(); }
      since = performance.now();
      try { card.setPointerCapture(e.pointerId); } catch { /* Finger schon weg */ }
      this.openCard();
    });
    const up = () => {
      if (!since) return;
      const quick = performance.now() - since < 260;
      since = 0;
      if (quick) this.peek = setTimeout(() => this.closeCard(), 2000);
      else this.closeCard();
    };
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', () => { since = 0; this.closeCard(); });
    card.addEventListener('contextmenu', (e) => e.preventDefault());
    // detail 0: Tastatur oder Vorlesehilfe, sonst haben die Zeiger-Ereignisse das schon erledigt.
    card.addEventListener('click', (e) => {
      if (e.detail || e.pointerType) return;
      if (this.open) return this.closeCard();
      this.openCard();
      this.peek = setTimeout(() => this.closeCard(), 4000);
    });
    addEventListener('blur', () => this.closeCard());
    document.addEventListener('visibilitychange', () => document.hidden && this.closeCard(true));
  }
  openCard() {
    const c = this.state?.card;
    if (!c || this.state.seats[this.state.you].out) return;
    clearTimeout(this.peek);
    clearTimeout(this.wipe);
    this.open = true;
    const two = this.state.count > 1;
    const parts = c.imposter
      ? [el('small', '', 'Deine Rolle'), el('strong', 'role', 'Du bist der Imposter'),
        c.category && el('em', '', `Kategorie: ${c.category}`),
        el('span', 'tip', two ? 'Es gibt noch einen zweiten. Hör gut zu und bluff dich durch.' : 'Hör gut zu und bluff dich durch.')]
      : [el('small', '', 'Dein Wort'), el('strong', 'word', c.word),
        c.category && el('em', '', `Kategorie: ${c.category}`),
        el('span', 'tip', this.state.mode === 'undercover' ? 'Vielleicht haben die anderen ein anderes Wort. Vielleicht bist du der Imposter.' : 'Beschreib es, ohne es zu verraten.')];
    $('cardUp').replaceChildren(...parts.filter(Boolean));
    $('cardUp').dataset.side = this.state.mode === 'undercover' ? 'none' : c.imposter ? 'imposter' : 'group';
    // Lange Wörter kleiner setzen, damit sie auf eine Zeile passen
    const longest = Math.max(...(c.word ?? '').split(/[\s-]/).map((w) => w.length), 1);
    $('cardUp').style.setProperty('--fit', Math.min(1, 9.5 / longest));
    $('card').classList.add('open');
    this.sound.open();
    if (this.state.phase === 'card' && !this.state.ready[this.state.you]) this.seen = true;
  }
  closeCard(silent) {
    clearTimeout(this.peek);
    if (!this.open) return;
    this.open = false;
    $('card').classList.remove('open');
    // Das Wort steht nur im Dokument, solange die Karte offen ist.
    clearTimeout(this.wipe);
    if (silent) $('cardUp').replaceChildren();
    else {
      this.wipe = setTimeout(() => $('cardUp').replaceChildren(), 260);
      this.sound.shut();
    }
    if (this.seen) {
      this.seen = false;
      this.act({ a: 'ready' });
    }
  }

  // ---------- Karte und Diskussion ----------
  #play(s, fresh) {
    this.screen('play');
    body.dataset.phase = s.phase;
    const me = s.seats[s.you], talk = s.phase === 'talk';
    if (fresh && !talk) this.sound.round();
    $('starter').textContent = s.starter === s.you ? 'Du fängst an' : s.seats[s.starter].name;
    $('card').hidden = !!me.out;
    $('cardHint').textContent = talk ? 'Halten zum Nachsehen' : 'Gedrückt halten';

    if (talk) {
      $('playInfo').textContent = me.out ? 'Du bist raus. Hör zu, aber verrate nichts.' : 'Reihum beschreibt jeder das Wort, ohne es zu verraten.';
    } else {
      const open = s.seats.filter((x, i) => !s.ready[i] && !x.gone).map((x) => x.name);
      const done = s.seats.length - open.length;
      $('playInfo').textContent = !open.length ? 'Alle haben ihre Karte gesehen.'
        : !s.ready[s.you] ? 'Sieh dir deine Karte an, ohne dass jemand mitliest.'
          : open.length <= 3 ? `Es fehlt noch: ${names(open)}` : `${done} von ${s.seats.length} haben ihre Karte gesehen.`;
    }
    $('next').hidden = $('abort').hidden = !this.isHost;
    $('next').textContent = talk ? 'Abstimmung starten' : 'Diskussion starten';
    $('next').classList.toggle('dim', !talk && s.ready.some((r, i) => !r && !s.seats[i].gone));
    this.#clock(s.timer);
  }

  #clock(t) {
    clearInterval(this.ticker);
    $('clock').hidden = !t;
    $('clockRow').hidden = !t || !this.isHost;
    if (!t) return;
    const ends = performance.now() + t.left;
    $('pause').textContent = t.on ? 'Pause' : 'Weiter';
    $('pause').disabled = t.left <= 0;
    let last = null;
    const paint = () => {
      const left = t.on ? Math.max(0, ends - performance.now()) : t.left, sec = Math.ceil(left / 1000);
      if (sec === last) return;
      $('time').textContent = left ? clock(left) : 'Zeit um';
      $('timeBar').style.transform = `scaleX(${left / t.total})`;
      $('clock').dataset.state = !t.on && left ? 'paused' : sec <= 5 ? 'end' : '';
      if (last !== null && t.on) {
        if (sec > 0 && sec <= 5) {
          this.sound.tick();
          const at = centerOf($('time'));
          ring(at.x, at.y, { color: '#ffb43d', radius: 90, width: 2 });
        } else if (!sec) {
          this.sound.timeUp();
          flash('#ffb43d', 0.45);
          shake($('clock'), 10);
          navigator.vibrate?.(200);
          $('pause').disabled = true;
        }
      }
      last = sec;
      if (!sec) clearInterval(this.ticker);
    };
    paint();
    if (t.on && t.left > 0) this.ticker = setInterval(paint, 100);
  }

  // ---------- Abstimmung ----------
  #vote(s, fresh) {
    this.screen('vote');
    const me = s.seats[s.you];
    if (fresh) { this.choice = undefined; this.sent = false; this.sound.callVote(); }
    if (s.voted[s.you]) this.sent = true;
    // Wer gerade gegangen ist, fällt als Auswahl weg.
    if (!this.sent && Number.isInteger(this.choice) && s.seats[this.choice].out) this.choice = undefined;
    const alive = s.seats.map((x, i) => ({ ...x, i })).filter((x) => !x.out);
    const missing = alive.filter((x) => !s.voted[x.i]);
    const lock = this.sent || !!me.out;
    $('voteTitle').textContent = s.count > 1 ? 'Wer ist ein Imposter?' : 'Wer ist der Imposter?';
    $('voteCount').textContent = `${alive.length - missing.length} von ${alive.length} haben abgestimmt`;
    $('pips').replaceChildren(...alive.map((_, i) => el('i', i < alive.length - missing.length ? 'on' : '')));

    // Knöpfe nur neu bauen, wenn sich die Auswahl ändert: Sonst ginge ein Tippen
    // verloren, während gerade die Stimme eines anderen eintrifft.
    const picks = [...alive.filter((x) => x.i !== s.you).map((x) => x.i), null];
    if (fresh || picks.join() !== this.picks) {
      this.picks = picks.join();
      $('suspects').style.setProperty('--rows', Math.ceil((picks.length - 1) / 2));
      $('suspects').replaceChildren(...picks.map((value) => {
        const b = el('button', value === null ? 'skip' : '', value === null ? 'Überspringen' : s.seats[value].name);
        b.type = 'button';
        b.dataset.pick = value;
        b.setAttribute('role', 'radio');
        b.onclick = () => { this.choice = value; this.sound.tap(); this.#vote(this.state); };
        return b;
      }));
    }
    for (const b of $('suspects').children) {
      b.setAttribute('aria-checked', b.dataset.pick === String(this.choice));
      b.disabled = lock;
    }

    const b = $('cast');
    b.disabled = lock || this.choice === undefined;
    b.textContent = me.out ? 'Du bist raus und stimmst nicht ab'
      : this.sent ? (missing.length && missing.length <= 3 ? `Warten auf ${names(missing.map((x) => x.name))}` : 'Stimme abgegeben')
        : this.choice === undefined ? 'Tippe auf einen Namen'
          : this.choice === null ? 'Ohne Verdacht abgeben' : `${s.seats[this.choice].name} verdächtigen`;
    $('close').hidden = !this.isHost || !missing.length || missing.length === alive.length;
  }

  // ---------- Enthüllung ----------
  #reveal(s, fresh) {
    const { accused, guilty, tally, skips, next, missed } = s.result;
    const more = next === 'talk';
    const settle = () => {
      $('onward').hidden = !(more && this.isHost);
      $('revealWait').hidden = more && this.isHost;
      $('revealWait').textContent = more ? 'Der Host lässt weiterdiskutieren.' : next === 'guess' ? 'Eine letzte Chance bleibt noch …' : '';
    };
    if (!fresh) return;
    this.screen('reveal', 'dark');
    $('onward').hidden = true;
    $('revealWait').textContent = '';
    $('verdict').replaceChildren();
    // Lange Namen kleiner setzen, damit sie auf eine Zeile passen
    $('verdict').style.setProperty('--fit', accused === null || missed ? 1 : Math.min(1, 8.5 / s.seats[accused].name.length));
    $('tally').replaceChildren();

    if (missed) {
      this.#stamp(s.guess.text ? `„${s.guess.text}“` : 'Keine Antwort', 'Daneben geraten', 'group', 'Aber ein Imposter ist noch unter euch.');
      this.sound.innocent();
      return settle();
    }

    const rows = tally.map((n, i) => ({ name: s.seats[i].name, n })).filter((r) => r.n).sort((a, b) => b.n - a.n).slice(0, 5);
    if (skips) rows.push({ name: 'Übersprungen', n: skips, skip: true });
    const most = Math.max(...rows.map((r) => r.n));
    $('tally').replaceChildren(el('h2', '', 'Die Stimmen'), ...rows.map((r, i) => {
      const row = el('div', r.skip ? 'skip' : '', [el('span', '', r.name), el('b', '', String(r.n)), el('i')]);
      row.style.setProperty('--w', r.n / most);
      row.style.setProperty('--d', `${0.25 + (rows.length - 1 - i) * 0.35}s`);
      return row;
    }));
    this.sound.suspense();
    const name = accused === null ? '' : s.seats[accused].name;
    if (accused !== null) this.#later(() => $('verdict').replaceChildren(el('p', 'name slam', name)), 2500);
    this.#later(() => {
      if (accused === null) {
        this.#stamp('Keine Einigung', 'Niemand fliegt raus', 'none');
        this.sound.nobody();
      } else if (guilty) {
        this.#stamp(name, s.count > 1 ? 'war ein Imposter' : 'war der Imposter', 'imposter');
        this.sound.guilty();
      } else {
        this.#stamp(name, 'war unschuldig', 'group', more ? 'Der Imposter ist noch da.' : '');
        this.sound.innocent();
      }
      navigator.vibrate?.(accused === null ? 60 : [120, 60, 220]);
      settle();
    }, 3900);
  }
  #stamp(name, text, side, extra) {
    $('verdict').replaceChildren(...[el('p', 'name', name), el('p', `stamp ${side}`, text), extra && el('p', 'extra', extra)].filter(Boolean));
    body.dataset.mood = side === 'none' ? 'both' : side;
    if (side !== 'none') {
      const color = side === 'imposter' ? '#ff4a26' : '#3fe0e8', at = centerOf($('verdict'));
      flash(color, 0.5);
      ring(at.x, at.y, { color, radius: 240, width: 6, life: 0.8 });
      burst(at.x, at.y, { colors: [color, '#fff'], count: 50, speed: 520 });
      shake(document.querySelector('main'), 11);
    }
    if (side !== 'none') this.shards(side);
  }

  /** Glassplitter in der Farbe der Seite */
  shards(side) {
    if (calm.matches) return;
    const colors = side === 'imposter' ? ['#ff4a26', '#ff7a1f', '#ffb43d', '#2a2728'] : ['#3fe0e8', '#2fe0a0', '#c9fbfd', '#20272a'];
    for (let i = 0; i < 26; i++) {
      const p = el('i'), a = Math.random() * Math.PI * 2, far = 140 + Math.random() * 340;
      const size = 10 + Math.random() * 30, pt = () => `${Math.random() * 100}%`;
      Object.assign(p.style, { width: `${size}px`, height: `${size * 1.5}px`, background: colors[i % 4], clipPath: `polygon(0 ${pt()}, ${pt()} 0, 100% ${pt()}, ${pt()} 100%)` });
      $('fx').append(p);
      p.animate([
        { transform: 'translate(-50%, -50%) scale(.3)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * far}px, ${Math.sin(a) * far + 90}px) rotate(${(Math.random() - 0.5) * 900}deg)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 900, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => p.remove();
    }
  }

  // ---------- Letzte Chance ----------
  #guess(s, fresh) {
    this.screen('guess', 'imposter');
    const { accused } = s.result, mine = accused === s.you;
    $('guessForm').hidden = !mine;
    $('guessText').textContent = mine
      ? s.mode === 'undercover' ? `Du warst der Imposter! Dein Wort war „${s.card.word}“. Welches Wort hatten die anderen?` : 'Du wurdest enttarnt. Triffst du das geheime Wort, gewinnst du trotzdem.'
      : `${s.seats[accused].name} darf das geheime Wort einmal raten. Verratet nichts!`;
    $('skipGuess').hidden = !this.isHost || mine;
    if (fresh) {
      $('guessWord').value = '';
      this.sound.callVote();
      if (mine) $('guessWord').focus();
    }
  }

  // ---------- Ergebnis ----------
  #over(s, fresh) {
    const e = s.end, group = e.winner === 'group', many = e.imposters.length > 1;
    const who = names(e.imposters.map((i) => s.seats[i].name));
    this.screen('over', e.winner);
    $('winner').textContent = group ? 'Die Gruppe gewinnt' : many ? 'Die Imposter gewinnen' : 'Der Imposter gewinnt';
    $('winner').dataset.side = e.winner;
    const said = e.guess?.text ? `„${e.guess.text}“` : '';
    $('why').textContent = {
      stolen: `${said} war richtig. Sieg gestohlen!`,
      caught: said ? `Enttarnt, und ${said} war falsch.` : many ? 'Alle Imposter sind enttarnt.' : 'Gut kombiniert.',
      wrong: 'Ihr habt jemand Unschuldigen gewählt.',
      parity: 'Es sind zu wenige übrig, um ihn noch zu überstimmen.',
      left: many ? 'Es ist kein Imposter mehr im Raum.' : 'Der Imposter hat den Raum verlassen.',
    }[e.why];
    $('facts').replaceChildren(...[
      el('div', 'imposter', [el('small', '', 'Imposter'), el('b', '', who), e.other && el('span', '', `hatte${many ? 'n' : ''} „${e.other}“`)]),
      el('div', 'group', [el('small', '', 'Das Wort'), el('b', '', e.word), el('span', '', e.category)]),
    ]);
    $('scores').replaceChildren(...s.seats.map((x, i) => ({ ...x, i })).filter((x) => !x.gone)
      .sort((a, b) => b.wins - a.wins)
      .map((x) => el('li', x.i === s.you ? 'me' : '', [el('span', '', x.name), el('small', '', `${x.wins} ${x.wins === 1 ? 'Sieg' : 'Siege'}`)])));
    $('again').hidden = $('toLobby').hidden = !this.isHost;
    $('overWait').hidden = this.isHost && !s.waiting.length;
    $('overWait').textContent = s.waiting.length ? `Gleich dabei: ${names(s.waiting)}` : 'Der Host startet die nächste Runde.';
    if (fresh) {
      this.sound.win(group);
      confetti({ colors: group ? ['#3fe0e8', '#2fe0a0', '#fff', '#9ff5ff'] : ['#ff2d6f', '#ff7a1f', '#ffb43d', '#fff'] });
      this.shards(e.winner);
    }
  }

  // ---------- Knöpfe ----------
  #bindButtons() {
    const on = (id, fn) => { $(id).onclick = () => { this.sound.tap(); fn(); }; };
    on('rules', () => $('settings').showModal());
    on('settingsDone', () => $('settings').close());
    $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) $('settings').close(); });
    on('start', () => this.host.start());
    on('next', () => (this.state.phase === 'talk' ? this.host.vote() : this.host.talk()));
    on('pause', () => this.host.toggleTimer());
    on('stop', () => this.host.stopTimer());
    on('close', () => this.host.closeVote());
    on('onward', () => this.host.proceed());
    on('skipGuess', () => this.host.skipGuess());
    on('again', () => this.host.start());
    on('toLobby', () => this.host.toLobby());
    on('cast', () => {
      if (this.sent || this.choice === undefined) return;
      this.sent = true;
      const at = centerOf($('cast'));
      burst(at.x, at.y, { count: 24, speed: 300 });
      this.act({ a: 'vote', target: this.choice });
      if (this.state.phase === 'vote') this.#vote(this.state);
    });
    twice($('abort'), 'Wirklich abbrechen?', () => this.host.toLobby());
    $('guessForm').onsubmit = (e) => {
      e.preventDefault();
      const text = $('guessWord').value.trim();
      if (!text) return;
      $('guessWord').blur();
      this.act({ a: 'guess', text });
    };
  }
}

/** Erst beim zweiten Tippen ausführen */
export function twice(button, question, fn, need = () => true) {
  const label = button.textContent;
  let timer;
  const reset = () => { clearTimeout(timer); button.classList.remove('sure'); button.textContent = label; };
  button.onclick = () => {
    if (!need() || button.classList.contains('sure')) { reset(); return fn(); }
    button.classList.add('sure');
    button.textContent = question;
    timer = setTimeout(reset, 2500);
  };
}
