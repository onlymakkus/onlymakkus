// Spielregeln ohne DOM und Netzwerk. Der Spielstand ist reines JSON und liegt
// nur beim Host. view() zeigt einem Spieler, was er sehen darf.
export const COLORS = ['b', 'g', 'y', 'r'];
export const COLOR_NAMES = { b: 'Cyan', g: 'Smaragd', y: 'Bernstein', r: 'Magenta' };
export const MAX_PLAYERS = 6;
export const HAND_SIZE = 7;
const PENALTY = 2; // Strafkarten für vergessenes UNO
const DRAWS = { '+2': 2, '+4': 4 };

export const isWild = (card) => card.v === 'wild' || card.v === '+4';
export const cardPoints = (card) => (isWild(card) ? 50 : /^\d$/.test(card.v) ? Number(card.v) : 20);

export function createDeck() {
  const cards = [];
  for (const c of COLORS) {
    cards.push({ c, v: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2']) cards.push({ c, v }, { c, v });
  }
  for (let i = 0; i < 4; i++) cards.push({ c: null, v: 'wild' }, { c: null, v: '+4' });
  return cards;
}

/** Gleichverteilter Zufall aus der Krypto-Quelle des Browsers */
export function secureRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

export function shuffle(list, rng = secureRandom) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * @param {{ count:number, stack:boolean, until:boolean, starter?:number, rng?:Function }} setup
 *   stack: +2 auf +2 und +4 auf +4 erlaubt, until: ziehen bis spielbar
 */
export function createGame({ count, stack, until, starter = 0, rng = secureRandom }) {
  // Nummern erst nach dem Mischen vergeben, sonst verriete eine Nummer die Karte.
  const deck = shuffle(createDeck(), rng).map((card, id) => ({ id, ...card }));
  const hands = Array.from({ length: count }, () => []);
  for (let i = 0; i < HAND_SIZE; i++) for (const hand of hands) hand.push(deck.pop());
  // Die erste offene Karte ist immer eine Zahl, niemand startet mit Strafe.
  const first = deck.findLastIndex((card) => /^\d$/.test(card.v));
  const [top] = deck.splice(first, 1);
  return {
    stack, until, hands, deck, pile: [top], color: top.c,
    turn: starter % count, dir: 1, step: 0,
    pending: 0,   // aufgelaufene Strafkarten
    drawn: null,  // gerade gezogene, spielbare Karte
    uno: null,    // { seat, open } solange UNO nicht gerufen ist
    said: hands.map(() => false),
    winner: null,
  };
}

const next = (s, n = 1) => {
  const count = s.hands.length;
  return (((s.turn + s.dir * n) % count) + count) % count;
};

export function canPlay(s, card) {
  const top = s.pile.at(-1);
  if (s.pending) return s.stack && card.v === top.v;
  return isWild(card) || card.c === s.color || card.v === top.v;
}

/** Spielbare Karten des Spielers, der an der Reihe ist */
export function playable(s, seat) {
  if (s.winner !== null || seat !== s.turn) return [];
  return s.hands[seat].filter((card) => (s.drawn === null || card.id === s.drawn) && canPlay(s, card)).map((card) => card.id);
}

function draw(s, seat, n, events, extra, rng) {
  const cards = [];
  while (cards.length < n) {
    if (!s.deck.length) {
      if (s.pile.length < 2) break; // alle Karten sind auf den Händen
      s.deck = shuffle(s.pile.splice(0, s.pile.length - 1), rng);
      events.push({ t: 'shuffle' });
    }
    const card = s.deck.pop();
    cards.push(card);
    if (extra.until && canPlay(s, card)) break;
  }
  s.hands[seat].push(...cards);
  if (s.hands[seat].length !== 1) {
    s.said[seat] = false;
    if (s.uno?.seat === seat) s.uno = null;
  }
  events.push({ t: 'draw', seat, n: cards.length, cards, why: extra.why });
  return cards;
}

function advance(s, n = 1) {
  s.turn = next(s, n);
  s.drawn = null;
  s.step++;
}

function takePending(s, events, rng) {
  const n = s.pending;
  s.pending = 0;
  draw(s, s.turn, n, events, { why: 'penalty' }, rng);
  advance(s);
}

function playCard(s, seat, { id, color }, rng) {
  const hand = s.hands[seat];
  const card = hand.find((x) => x.id === id);
  if (!card || !playable(s, seat).includes(id)) return null;
  if (isWild(card) && !COLORS.includes(color)) return null;

  const events = [];
  // Letzte Karte gelegt, ohne UNO zu rufen: Strafe, die Partie geht weiter.
  if (hand.length === 1 && !s.said[seat]) {
    s.uno = null;
    draw(s, seat, PENALTY, events, { why: 'uno' }, rng);
  }
  hand.splice(hand.indexOf(card), 1);
  s.pile.push(card);
  s.color = isWild(card) ? color : card.c;
  s.drawn = null;
  events.push({ t: 'play', seat, card, color: s.color });

  if (!hand.length) {
    // Eine Zieh-Karte zum Schluss trifft den Nächsten noch, das zählt für die Punkte.
    if (DRAWS[card.v]) draw(s, next(s), s.pending + DRAWS[card.v], events, { why: 'penalty' }, rng);
    s.pending = 0;
    s.uno = null;
    s.winner = seat;
    s.step++;
    events.push({ t: 'win', seat });
    return events;
  }
  if (hand.length === 1) {
    s.uno = { seat, open: false };
    s.said[seat] = false;
  }

  if (card.v === 'skip') {
    events.push({ t: 'skip', seat: next(s) });
    advance(s, 2);
  } else if (card.v === 'rev') {
    s.dir *= -1;
    events.push({ t: 'rev', dir: s.dir });
    // Zu zweit wirkt der Richtungswechsel wie Aussetzen.
    if (s.hands.length === 2) events.push({ t: 'skip', seat: next(s) });
    advance(s, s.hands.length === 2 ? 2 : 1);
  } else if (DRAWS[card.v]) {
    s.pending += DRAWS[card.v];
    advance(s);
    if (!playable(s, s.turn).length) takePending(s, events, rng);
  } else advance(s);
  return events;
}

/**
 * Führt eine Aktion aus und liefert die Ereignisse, oder null, wenn sie nicht erlaubt ist.
 * Aktionen: { a:'play', id, color? } | { a:'draw' } | { a:'pass' } | { a:'uno' } | { a:'catch' }
 */
export function act(s, seat, action, rng = secureRandom) {
  if (s.winner !== null || !s.hands[seat] || !action) return null;
  const events = [];
  switch (action.a) {
    case 'play':
      return playCard(s, seat, action, rng);
    case 'draw': {
      if (seat !== s.turn || s.drawn !== null) return null;
      if (s.pending) {
        takePending(s, events, rng);
        return events;
      }
      const cards = draw(s, seat, s.until ? Infinity : 1, events, { until: s.until }, rng);
      const last = cards.at(-1);
      if (last && canPlay(s, last)) {
        s.drawn = last.id;
        s.step++;
      } else advance(s);
      return events;
    }
    case 'pass':
      if (seat !== s.turn || s.drawn === null) return null;
      advance(s);
      return [{ t: 'pass', seat }];
    case 'uno':
      if (s.uno?.seat !== seat) return null;
      s.uno = null;
      s.said[seat] = true;
      return [{ t: 'uno', seat }];
    case 'catch':
      if (!s.uno?.open || s.uno.seat === seat) return null;
      return punish(s, seat, rng);
    default:
      return null;
  }
}

/** Strafe für vergessenes UNO. by: wer es gemerkt hat, null = automatisch */
export function punish(s, by, rng = secureRandom) {
  if (!s.uno) return null;
  const { seat } = s.uno;
  const events = [{ t: 'caught', seat, by }];
  s.uno = null;
  draw(s, seat, PENALTY, events, { why: 'uno' }, rng);
  return events;
}

/** Zeitfenster vorbei, niemand hat es gemerkt */
export function forgive(s) {
  if (s.uno) s.said[s.uno.seat] = true;
  s.uno = null;
}

/** Punkte des Siegers: alles, was die anderen noch halten */
export const roundPoints = (s) => s.hands.flat().reduce((sum, card) => sum + cardPoints(card), 0);

/** Öffentlicher Stand plus eigene Hand. Fremde Karten kommen hier nie vor. */
export function view(s, seat) {
  return {
    you: seat,
    hand: s.hands[seat],
    playable: playable(s, seat),
    drawn: seat === s.turn ? s.drawn : null,
    counts: s.hands.map((h) => h.length),
    said: s.said,
    pile: s.pile.slice(-4),
    color: s.color,
    deck: s.deck.length,
    turn: s.turn,
    dir: s.dir,
    step: s.step,
    pending: s.pending,
    uno: s.uno,
    winner: s.winner,
    // Nach der Runde wird aufgedeckt.
    points: s.winner === null ? null : s.hands.map((h) => h.reduce((sum, card) => sum + cardPoints(card), 0)),
  };
}

/** Ereignisse für einen Spieler: gezogene Karten sieht nur, wer sie gezogen hat. */
export const eventsFor = (events, seat) =>
  events.map((e) => (e.t === 'draw' ? { ...e, cards: e.seat === seat ? e.cards : undefined } : e));
