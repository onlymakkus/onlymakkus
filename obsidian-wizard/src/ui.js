// Zeichnet den Tisch aus der Sicht, die der Host schickt. Animationen ergeben
// sich aus dem Unterschied zur vorherigen Sicht, hier wird nichts entschieden.
import { COLORS, COLOR_NAMES, isJester, isWizard, leadColor } from './gameEngine.js';
import { DESIGN_NAMES, TINT, applyDesign, defs, cardBack, cardFace, cardName, cardRatio, glyph, nextDesign, preload } from './cards.js';
import { atmosphere, burst, confetti, flash, popup, ring, shake, tapGlow } from './polish.js';

const GOLD = '#ffd27a', VIOLET = '#a46bff';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const signed = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));
const plain = (n) => String(n).replace('-', '−');

export function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
}

function slab() {
  // Muschelige Bruchringe: exzentrische Bögen, die sich um zwei Schlagpunkte legen
  let d = '';
  for (let i = 1; i < 26; i++) {
    const r = 40 + i * i * 1.500 + i * 14;
    d += `<ellipse cx="${340 - i * 5}" cy="${900 - i * 9}" rx="${r}" ry="${r * 0.72}" opacity="${(1 - i / 30).toFixed(2)}"/>`;
  }
  for (let i = 1; i < 15; i++) d += `<circle cx="${1290 + i * 4}" cy="${-40 + i * 5}" r="${30 + i * i * 1.700 + i * 10}" opacity="${(0.8 - i / 20).toFixed(2)}"/>`;
  const light = (key, c, a) => `<div class="light" data-c="${key}" style="background:radial-gradient(58% 52% at 50% 47%,color-mix(in srgb,${c} ${a}%,transparent),transparent 74%),radial-gradient(90% 24% at 50% 104%,color-mix(in srgb,${c} ${a * 0.9}%,transparent),transparent)"></div>`;
  $('slab').innerHTML = `${Object.entries(TINT).map(([k, c]) => light(k, c, 30)).join('')}${light('none', '#8c99b5', 22)}${light('ember', '#ff6a2c', 24)}
    <svg class="rings" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><g fill="none" stroke="currentColor" stroke-width="1.100">${d}</g></svg>`;
}

export function createUI({ sound, act, isHost }) {
  $('defs').innerHTML = defs();
  applyDesign();
  preload();
  slab();
  atmosphere({ after: $('slab'), grid: false });
  tapGlow('.btn, #panel button');

  let msg = null; // letzte Nachricht vom Host
  let geo = {};
  let turnSince = 0;
  let nudgeTimer, resultTimer;
  let lifted = null;
  const hand = new Map(); // Karte → Element

  const light = (key) => document.querySelectorAll('#slab .light').forEach((l) => l.classList.toggle('on', l.dataset.c === key));

  // ---------- Aufteilung ----------
  const rel = (seat) => { const { view } = msg; return (seat - view.seat + view.counts.length) % view.counts.length; };

  function measure() {
    const W = innerWidth, H = innerHeight, n = msg.view.counts.length, m = n - 1;
    const narrow = W < 760 && H > W, flat = H < 520;
    document.body.classList.toggle('narrow', narrow);
    document.body.classList.toggle('flat', flat);
    const safe = parseFloat(getComputedStyle(document.querySelector('.top')).paddingTop) || 10;
    const top = safe + 50;
    const cw = narrow ? clamp(W * 0.175, 58, 84) : flat ? 62 : clamp(H * 0.15, 78, 128);
    const rows = narrow && msg.view.hand.length > 8 ? 2 : 1;
    const tw = narrow ? clamp(W * 0.17, 56, 80) : flat ? 50 : cw * 0.9;
    const lineGap = cw * cardRatio() * 0.62;
    const handTop = H - cw * cardRatio() * (narrow ? 1 : 1.04) - (rows - 1) * lineGap - (narrow ? 14 : 4);
    const seats = [];
    const sw = narrow ? Math.min(92, (W - 16 - (m - 1) * 5) / m) : flat ? 118 : 166;
    const seatH = narrow ? 56 : flat ? 48 : 64;
    let cy;
    if (narrow) {
      const rowW = m * sw + (m - 1) * 5;
      for (let k = 0; k < m; k++) seats.push([(W - rowW) / 2 + sw / 2 + k * (sw + 5), top + 12 + seatH / 2]);
      cy = (top + 12 + seatH + handTop - 78) / 2;
    } else {
      cy = (top + seatH + handTop - 30) / 2 + (flat ? 8 : 0);
      const from = m === 2 ? 38 : m === 3 ? 14 : 4, rx = Math.min(W / 2 - sw / 2 - 16, flat ? 360 : 620), ry = cy - top - seatH / 2 - 4;
      for (let k = 0; k < m; k++) {
        const a = (from + ((180 - 2 * from) * k) / (m - 1)) * (Math.PI / 180);
        seats.push([W / 2 - Math.cos(a) * rx, cy - Math.sin(a) * ry]);
      }
    }
    const own = narrow ? [8 + 64, handTop - 42] : [16 + sw / 2, H - seatH / 2 - 14];
    geo = { W, H, n, narrow, flat, cw, tw, rows, lineGap, handTop, sw, cx: W / 2, cy, places: [own, ...seats] };
    const root = document.documentElement.style;
    root.setProperty('--cw', `${cw}px`);
    root.setProperty('--sw', `${sw}px`);
    $('trick').style.setProperty('--cw', `${tw}px`);
    const trump = $('trump');
    trump.style.setProperty('--cw', `${narrow ? 66 : flat ? 40 : cw * 0.66}px`);
    if (narrow) trump.style.cssText += `;left:6px;right:auto;top:${top + 12 + seatH + 12}px;bottom:auto`;
    else trump.style.cssText += `;left:auto;right:16px;top:auto;bottom:${flat ? 6 : 16}px`;
    $('status').style.top = `${handTop - (narrow ? 34 : flat ? 25 : 44)}px`;
    $('status').style.paddingLeft = narrow ? '142px' : '';
    $('panel').style.top = `${cy}px`;
    $('banner').style.top = `${cy - 40}px`;
  }

  /** Am schmalen Handy rückt das Ansagefeld unter den Trumpf, aber nie in die Handkarten. */
  function placePanel() {
    const box = $('panel');
    if (box.hidden) return;
    let y = geo.cy;
    if (geo.narrow) {
      const half = box.offsetHeight / 2;
      const under = $('trump').offsetTop + $('trump').offsetHeight + 8 + half;
      y = Math.max(y, Math.min(under, geo.handTop - 8 - half));
    }
    box.style.top = `${y}px`;
  }

  /** Mitte einer Karte im Stich, vom Tisch aus Richtung Spieler verschoben */
  function trickSpot(seat) {
    const { n, tw, cx, cy, narrow } = geo;
    const a = (90 + (rel(seat) * 360) / n) * (Math.PI / 180);
    return [cx + Math.cos(a) * tw * (n > 4 ? 1.350 : 1.050), cy + Math.sin(a) * tw * (narrow ? 0.950 : n > 4 ? 0.720 : 0.600), Math.cos(a) * -7];
  }
  const put = ([x, y, turn = 0], w, scale = 1) => `translate(${x - w / 2}px, ${y - (w * cardRatio()) / 2}px) rotate(${turn}deg) scale(${scale})`;

  // ---------- Hand ----------
  function layHand(fresh) {
    const { view } = msg;
    const { W, H, cw, narrow, flat, rows, lineGap, handTop } = geo;
    const box = $('hand');
    const mine = view.phase === 'play' && view.turn === view.seat;
    box.classList.toggle('turn', mine);
    for (const [card, node] of hand) if (!view.hand.includes(card)) { node.remove(); hand.delete(card); }
    const perRow = Math.ceil(view.hand.length / rows);
    const side = narrow ? 8 : flat ? 142 : 196;
    view.hand.forEach((card, i) => {
      let node = hand.get(card);
      const isNew = !node;
      if (isNew) {
        node = el('button', { type: 'button', className: 'card', innerHTML: `<span class="face">${cardFace(card)}</span>` });
        node.addEventListener('click', (e) => clickCard(card, e));
        hand.set(card, node);
      }
      const ok = view.legal.includes(card);
      node.classList.toggle('ok', ok);
      node.classList.toggle('up', ok && lifted === card);
      node.setAttribute('aria-label', cardName(card) + (mine && !ok ? ', gerade nicht spielbar' : ''));
      node.tabIndex = ok ? 0 : -1;
      const row = Math.floor(i / perRow), inRow = Math.min(perRow, view.hand.length - row * perRow), k = i - row * perRow - (inRow - 1) / 2;
      const step = Math.min(cw * (narrow ? 0.9 : 0.74), (W - 2 * side - cw) / Math.max(1, inRow - 1));
      const lean = Math.min(3.200, 30 / inRow) * (narrow ? 0.45 : 1);
      const angle = k * lean;
      const drop = (step / (lean * Math.PI / 180)) * (1 - Math.cos(angle * Math.PI / 180));
      const target = put([W / 2 + k * step, handTop - H + (cw * cardRatio()) / 2 + row * lineGap + drop, angle], cw);
      node.style.zIndex = i;
      if (box.children[i] !== node) box.insertBefore(node, box.children[i] ?? null);
      node.style.transform = target;
      if (isNew && fresh && !calm.matches && !document.hidden) {
        // Austeilen: vom Stapel in die Hand
        node.animate([{ transform: put([geo.cx, geo.cy - H, 40], cw, 0.7), opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: target }],
          { duration: 520, delay: Math.min(i * 55, 900), easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' });
      }
    });
  }

  function clickCard(card, e) {
    const { view } = msg;
    if (view.phase !== 'play' || view.turn !== view.seat) return;
    if (!view.legal.includes(card)) return refuse(`Du musst ${COLOR_NAMES[leadColor(view.trick, view.freeAfterWizard)]} bedienen.`);
    // Mit dem Finger erst anheben, dann mit dem zweiten Tippen spielen
    if (e.pointerType === 'touch' && lifted !== card) {
      lifted = card;
      sound.tap();
      layHand();
      $('status').textContent = 'Nochmal tippen zum Spielen';
      return;
    }
    lifted = null;
    act({ a: 'play', c: card });
  }

  function refuse(text) {
    const s = $('status');
    s.textContent = text;
    s.classList.remove('no');
    void s.offsetWidth;
    s.classList.add('no');
  }

  // ---------- Plätze ----------
  function drawSeats(old) {
    const { view, seats } = msg;
    const box = $('seats');
    if (box.children.length !== seats.length) box.replaceChildren(...seats.map(() => el('div', { className: 'seat glass' })));
    seats.forEach((s, i) => {
      const node = box.children[i], own = i === view.seat;
      const bid = view.bids[i], won = view.won[i];
      const going = view.phase !== 'bid' && view.phase !== 'trump';
      const mark = !s.online ? (s.auto ? 'Bot spielt' : 'offline') : s.auto ? 'Bot spielt' : i === view.dealer ? 'Geber' : '';
      const num = el('span', { className: 'bid', title: 'Stiche / Ansage' }, bid === null ? '–' : going ? `${won}/${bid}` : String(bid),
        el('small', {}, bid === null ? '' : going ? ' Stiche' : ' Ansage'));
      if (old && old.view.round === view.round && old.view.bids[i] === null && bid !== null) num.classList.add('pop');
      node.replaceChildren(
        el('div', { className: 'who' }, el('b', {}, s.name), mark ? el('i', {}, mark) : null),
        el('div', { className: 'nums' }, num, el('span', { className: 'pts' }, plain(view.totals[i]), el('span', { className: 'unit' }, ' Pkt'))),
      );
      node.className = `seat glass${own ? ' own' : ''}${view.turn === i ? ' on' : ''}${s.online ? '' : ' away'}${going && won === bid ? ' exact' : ''}${going && won > bid ? ' above' : ''}`;
      const [x, y] = geo.places[rel(i)];
      node.style.transform = `translate(calc(${x}px - 50%), calc(${y}px - 50%))`;
    });
    clearTimeout(nudgeTimer);
    const seat = view.turn;
    // Schläft jemand ein, kann der Host den Zug von einem Bot machen lassen.
    if (isHost() && seat !== null && seat !== view.seat && !seats[seat].bot && !seats[seat].auto && seats[seat].online) {
      nudgeTimer = setTimeout(() => {
        const b = el('button', { type: 'button' }, 'Bot ziehen lassen');
        b.onclick = () => act({ a: 'nudge', seat });
        box.children[seat]?.append(b);
      }, Math.max(0, 40000 - (Date.now() - turnSince)));
    }
  }

  // ---------- Trumpf, Stich ----------
  function drawTrump(fresh) {
    const { view } = msg;
    const { trumpCard, trump } = view;
    light(trump ?? 'none');
    const slot = $('trumpSlot');
    slot.className = `slot${trumpCard ? '' : ' none'}`;
    if (slot.dataset.c !== `${view.round}${trumpCard}`) {
      slot.dataset.c = `${view.round}${trumpCard}`;
      const node = trumpCard ? el('div', { className: 'card', innerHTML: `<span class="face">${cardFace(trumpCard)}</span>` }) : null;
      const deck = trumpCard ? el('div', { className: 'deck', innerHTML: cardBack() }) : null;
      slot.replaceChildren(...[deck, node].filter(Boolean));
      if (node && fresh && !calm.matches) node.animate([{ transform: 'rotateY(90deg) scale(1.150)' }, { transform: 'none' }], { duration: 420, delay: 500, easing: 'ease-out', fill: 'backwards' });
    }
    const text = $('trumpText');
    if (trump) text.innerHTML = `Trumpf<b>${glyph(trump, 17)}${COLOR_NAMES[trump]}</b>`;
    else if (view.phase === 'trump') text.textContent = 'Geber wählt den Trumpf';
    else text.innerHTML = 'Kein<b>Trumpf</b>';
  }

  function drawTrick(old) {
    const { view } = msg;
    const box = $('trick');
    const present = new Map([...box.children].filter((c) => !c.gone).map((c) => [c.dataset.c, c]));
    const cards = view.trick.map((t) => t.card);
    const leaving = [...present].filter(([c]) => !cards.includes(c)).map(([, node]) => node);
    if (leaving.length) {
      const home = old?.view.winner ?? null;
      for (const node of leaving) {
        node.gone = true;
        if (home === null || calm.matches || document.hidden) { node.remove(); continue; }
        node.classList.remove('win', 'lost');
        node.animate([{ transform: node.style.transform }, { transform: put(geo.places[rel(home)], geo.tw, 0.25), opacity: 0.2 }],
          { duration: 430, easing: 'cubic-bezier(.55,0,.85,.4)', fill: 'forwards' }).onfinish = () => node.remove();
      }
    }
    view.trick.forEach(({ seat, card }, i) => {
      let node = present.get(card);
      const target = put(trickSpot(seat), geo.tw);
      if (!node) {
        node = el('div', { className: `card ${card[0]}`, innerHTML: `<span class="face">${cardFace(card)}</span>` });
        node.dataset.c = card;
        node.setAttribute('role', 'img');
        node.setAttribute('aria-label', `${msg.seats[seat].name}: ${cardName(card)}`);
        box.append(node);
        if (!calm.matches && !document.hidden) {
          const from = hand.get(card);
          let start = put([...geo.places[rel(seat)], rel(seat) % 2 ? -50 : 50], geo.tw, 0.4);
          if (from) {
            const r = from.getBoundingClientRect();
            start = put([r.left + r.width / 2, r.top + r.height / 2, 0], geo.tw, geo.cw / geo.tw);
          }
          node.animate([{ transform: start }, { transform: target }], { duration: 460, easing: 'cubic-bezier(.2,.9,.3,1)' });
        }
        const [px, py] = trickSpot(seat), tint = TINT[card[0]] ?? GOLD;
        setTimeout(() => {
          if (!node.isConnected) return;
          if (isWizard(card)) {
            burst(px, py, { colors: [VIOLET, GOLD, '#fff'], count: 44, speed: 430, gravity: 160, life: 1 });
            ring(px, py, { color: VIOLET, radius: 150, width: 5 });
            ring(px, py, { color: GOLD, radius: 100, delay: 0.12 });
            flash(VIOLET, 0.3);
            shake($('trick'), 7);
          } else if (isJester(card)) burst(px, py, { colors: ['#c8d0e8', '#8c99b5'], count: 12, speed: 180, gravity: 120 });
          else burst(px, py, { colors: [tint, '#fff'], count: 12, speed: 220 });
        }, calm.matches ? 0 : 400);
        if (isWizard(card)) sound.wizard();
        else if (isJester(card)) sound.jester();
        sound.card();
      }
      node.style.zIndex = i;
      node.style.transform = target;
      if (view.phase === 'trick') {
        // erst landen lassen, dann aufblitzen
        setTimeout(() => { if (!node.gone) node.classList.add(seat === view.winner ? 'win' : 'lost'); }, 480);
        if (seat === view.winner) setTimeout(() => { if (!node.gone) node.style.zIndex = 9; }, 480);
      }
    });
  }

  function banner(text) {
    const node = el('div', {}, text);
    $('banner').replaceChildren(node);
    setTimeout(() => node.remove(), 1700);
  }

  // ---------- Ansage und Trumpfwahl ----------
  function drawPanel() {
    const { view } = msg;
    const box = $('panel');
    const mine = view.turn === view.seat;
    const key = mine && (view.phase === 'bid' || view.phase === 'trump') ? `${view.phase}${view.round}` : '';
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.hidden = !key;
    if (!key) return box.replaceChildren();
    if (view.phase === 'trump') {
      const colors = el('div', { className: 'colors' }, ...COLORS.map((c) => {
        const b = el('button', { type: 'button', innerHTML: `<span>${glyph(c, 36)}</span>${COLOR_NAMES[c]}` });
        b.style.setProperty('--c', TINT[c]);
        b.onclick = () => { sound.tap(); act({ a: 'trump', c }); };
        return b;
      }));
      box.replaceChildren(el('h2', {}, 'Welche Farbe wird Trumpf?'), el('p', {}, 'Ein Zauberer wurde aufgedeckt, du bist Geber.'), colors);
    } else {
      const said = view.bids.filter((b) => b !== null);
      const sum = said.reduce((a, b) => a + b, 0);
      const hint = view.forbidden !== null ? `Angesagt sind ${sum} von ${view.round}. ${view.forbidden} geht nicht, sonst geht es auf.`
        : said.length ? `Bisher angesagt: ${sum} von ${view.round}` : 'Du sagst als Erster an.';
      const bids = el('div', { className: `bids${view.round > 9 ? ' many' : ''}` }, ...Array.from({ length: view.round + 1 }, (_, i) => {
        const b = el('button', { type: 'button', disabled: i === view.forbidden }, String(i));
        b.setAttribute('aria-label', `${i} ${i === 1 ? 'Stich' : 'Stiche'} ansagen`);
        b.onclick = () => { sound.tap(); act({ a: 'bid', n: i }); };
        return b;
      }));
      box.replaceChildren(el('h2', {}, 'Wie viele Stiche machst du?'), el('p', {}, hint), bids);
    }
  }

  function drawStatus() {
    const { view, seats } = msg;
    const s = $('status');
    const mine = view.turn === view.seat, name = view.turn === null ? '' : seats[view.turn].name;
    s.className = mine ? 'me' : '';
    let text = '';
    if (view.phase === 'trump' && !mine) text = `${name} wählt den Trumpf`;
    else if (view.phase === 'bid' && !mine) text = `${name} sagt an`;
    else if (view.phase === 'play') {
      const lead = leadColor(view.trick, view.freeAfterWizard);
      text = !mine ? `${name} ist dran` : lead && view.hand.some((c) => c[0] === lead) ? `${geo.narrow ? '' : 'Du bist dran, '}${COLOR_NAMES[lead]} bedienen` : 'Du bist dran';
    }
    s.textContent = text;
    const bid = view.bids.reduce((a, b) => a + (b ?? 0), 0);
    $('roundInfo').replaceChildren(`Runde ${view.round}/${view.rounds}`, el('small', {}, view.bids.some((b) => b !== null) ? `${bid}/${view.round} angesagt` : view.round === 1 ? '1 Karte' : `${view.round} Karten`));
  }

  // ---------- Wahrheitsblock ----------
  function drawScore() {
    const { view, seats } = msg;
    const head = el('tr', {}, el('th', {}, 'Rd.'), ...seats.map((s, i) => el('th', { className: i === view.seat ? 'mine' : '', title: s.name }, s.name)));
    const rows = Array.from({ length: view.rounds }, (_, r) => {
      const done = view.history[r];
      const now = r + 1 === view.round;
      return el('tr', { className: now ? 'now' : done ? '' : 'later' }, el('th', { scope: 'row' }, String(r + 1)), ...seats.map((_s, i) => {
        if (done) {
          const c = done[i];
          return el('td', { className: c.bid === c.won ? 'hit' : 'off' }, el('b', {}, plain(c.total)), el('small', {}, `${c.bid}/${c.won}`));
        }
        return el('td', {}, now && view.bids[i] !== null ? el('small', {}, `${view.bids[i]}/${view.won[i]}`) : '');
      }));
    });
    $('scoreTable').replaceChildren(el('thead', {}, head), el('tbody', {}, ...rows));
  }

  // ---------- Rundenende ----------
  function drawResult(first) {
    const { view, seats, ready } = msg;
    const box = $('result');
    const over = view.phase === 'over';
    const mine = view.history.at(-1)[view.seat];
    const won = over && view.leaders.includes(view.seat);
    const names = over ? view.leaders.map((i) => (i === view.seat ? 'Du' : seats[i].name)) : [];
    $('resultTitle').textContent = over
      ? (names.length > 1 ? 'Gleichstand' : won ? 'Du gewinnst' : `${names[0]} gewinnt`)
      : mine.points > 0 ? 'Genau getroffen' : 'Daneben';
    $('resultText').textContent = over
      ? (names.length > 1 ? `${names.join(' und ')} teilen sich den Sieg.` : `Nach ${view.rounds} Runden mit ${plain(Math.max(...view.totals))} Punkten.`)
      : `Runde ${view.round} von ${view.rounds}: ${mine.bid} angesagt, ${mine.won} gemacht, ${signed(mine.points)} Punkte.`;
    const order = seats.map((_, i) => i).sort((a, b) => view.totals[b] - view.totals[a]);
    $('ranking').replaceChildren(...order.map((i) => {
      const c = view.history.at(-1)[i];
      return el('li', { className: i === view.seat ? 'mine' : '' },
        el('i', {}, `${1 + view.totals.filter((t) => t > view.totals[i]).length}.`),
        el('span', {}, seats[i].name), el('small', { title: 'Ansage / Stiche' }, `${c.bid}/${c.won}`),
        el('em', { className: c.points > 0 ? 'good' : 'bad' }, signed(c.points)), el('b', {}, plain(view.totals[i])));
    }));
    box.classList.toggle('victory', won);
    $('hub').hidden = !over;
    const next = $('next');
    const waiting = over ? !isHost() : ready.includes(view.seat);
    next.disabled = waiting;
    next.textContent = over ? (waiting ? 'Host startet neu' : 'Nochmal spielen') : waiting ? 'Warte auf andere' : 'Weiter';
    if (!first) return;
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => {
      if (!msg || !['round', 'over'].includes(msg.view.phase)) return;
      if (!box.open) box.showModal();
      if (!next.disabled) next.focus();
      if (won) sound.victory(); else if (over || mine.points < 0) sound.miss(); else sound.hit();
      if (won) confetti({ colors: [GOLD, VIOLET, '#fff', '#6fd3ff'], count: 140 });
      else if (!over && mine.points > 0) {
        const r = $('resultTitle').getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2, { colors: [GOLD, '#fff', VIOLET], count: 46, speed: 430 });
        popup(signed(mine.points), r.left + r.width / 2, r.top - 8, { color: GOLD, size: 46 });
      }
    }, 650);
  }

  function hideResult() {
    clearTimeout(resultTimer);
    if ($('result').open) $('result').close();
  }

  // ---------- Einstieg ----------
  function render(next) {
    const old = msg?.t === 'game' ? msg : null;
    msg = next;
    const { view } = msg;
    const fresh = !old || old.view.round !== view.round || view.history.length < old.view.history.length;
    const turned = fresh || old.view.turn !== view.turn || old.view.phase !== view.phase;
    if (turned) { turnSince = Date.now(); lifted = null; }
    measure();
    drawTrump(fresh);
    drawTrick(fresh ? null : old); // vor der Hand, damit der Wurf an der Handkarte beginnt
    layHand(fresh);
    drawSeats(old);
    drawPanel();
    placePanel();
    drawStatus();
    drawScore();
    if (fresh) sound.deal(view.round);
    const ended = view.phase === 'round' || view.phase === 'over';
    if (ended) drawResult(turned); else hideResult();
    if (fresh && old && view.turn !== view.seat) banner(`Runde ${view.round}`);
    if (turned && view.phase === 'trick') {
      const mine = view.winner === view.seat;
      setTimeout(() => {
        banner(mine ? 'Dein Stich' : `Stich für ${msg.seats[view.winner]?.name ?? ''}`);
        sound.trick(mine);
        const [px, py] = trickSpot(view.winner);
        burst(px, py, { colors: mine ? [GOLD, '#fff', VIOLET] : [VIOLET, '#c8b8ff'], count: mine ? 36 : 18, speed: mine ? 380 : 260 });
        ring(px, py, { color: mine ? GOLD : VIOLET, radius: mine ? 130 : 80, width: 4 });
        if (mine) popup('+1 Stich', px, py - geo.tw, { color: GOLD, size: 34 });
      }, 560);
    } else if (turned && view.turn === view.seat) setTimeout(() => sound.turn(), fresh ? 700 : 150);
  }

  let frame;
  addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (msg?.t !== 'game') return;
      measure(); layHand(); drawSeats(msg); drawTrick(msg); placePanel();
    });
  });

  const toggleScore = () => { const d = $('score'); if (d.open) d.close(); else if (msg) d.showModal(); };
  $('openScore').onclick = toggleScore;
  $('showScore').onclick = toggleScore;
  $('closeScore').onclick = toggleScore;
  $('score').addEventListener('click', (e) => { if (e.target === $('score')) toggleScore(); });
  $('result').addEventListener('cancel', (e) => e.preventDefault());
  $('next').onclick = () => { sound.tap(); act({ a: msg.view.phase === 'over' ? 'again' : 'ready' }); };
  addEventListener('keydown', (e) => {
    if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey || !msg) return;
    if (e.key.toLowerCase() === 'b') toggleScore();
  });

  // Kartendesign wechseln: nur Bilder und Maße neu, der Spielstand bleibt.
  $('design').onclick = () => {
    sound.tap();
    const name = nextDesign();
    $('design').title = `Kartendesign: ${DESIGN_NAMES[name]}`;
    if (msg?.t === 'game') banner(`Karten: ${DESIGN_NAMES[name]}`);
    document.querySelectorAll('.art').forEach((a) => { a.outerHTML = cardFace(a.dataset.card); });
    document.querySelectorAll('.back-art').forEach((b) => { b.outerHTML = cardBack(); });
    if (msg?.t !== 'game') return;
    measure(); drawTrump(false); layHand(); drawTrick(msg); drawSeats(msg);
    $('panel').dataset.key = '';
    drawPanel();
    placePanel();
  };

  light('ember');
  return {
    render,
    refuse,
    /** Tisch leeren, z. B. zurück in Lobby oder Menü */
    reset() {
      msg = null;
      hideResult();
      clearTimeout(nudgeTimer);
      if ($('score').open) $('score').close();
      hand.forEach((node) => node.remove());
      hand.clear();
      for (const id of ['trick', 'seats', 'banner', 'panel', 'trumpSlot']) $(id).replaceChildren();
      $('trumpSlot').dataset.c = '';
      $('panel').dataset.key = '';
      $('panel').hidden = true;
      light('ember');
    },
  };
}
