// Regeln von Wizard ohne DOM und ohne Netz. Diese Datei läuft nur beim Host.
// Der Zustand ist reines JSON; view(seat) liefert, was ein Platz sehen darf.
export const COLORS = ['b', 'g', 'y', 'r'];
export const COLOR_NAMES = { b: 'Blau', g: 'Grün', y: 'Gelb', r: 'Rot' };
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const DECK_SIZE = 60;

/** Karten sind kurze Texte: b1 bis r13, Zauberer z1 bis z4, Narren n1 bis n4. */
export const kind = (card) => card[0];
export const value = (card) => Number(card.slice(1));
export const isWizard = (card) => card[0] === 'z';
export const isJester = (card) => card[0] === 'n';
export const isColor = (card) => !isWizard(card) && !isJester(card);

export function createDeck() {
  const deck = [];
  for (const c of COLORS) for (let v = 1; v <= 13; v++) deck.push(c + v);
  for (let i = 1; i <= 4; i++) deck.push(`z${i}`, `n${i}`);
  return deck;
}

/** Gleichverteilte Zufallszahl von 0 bis n-1 aus dem Zufallsgenerator des Systems. */
export function randomInt(n) {
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}

export function shuffle(cards, rnd = randomInt) {
  const a = [...cards];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ORDER = 'zbgyrn';
/** Zauberer links, dann die Farben absteigend, Narren rechts. Trumpf steht vorn. */
export function sortHand(hand, trump = null) {
  const rank = (c) => (c[0] === trump ? 0.5 : ORDER.indexOf(c[0]));
  return [...hand].sort((a, b) => rank(a) - rank(b) || value(b) - value(a));
}

export const fullRounds = (players) => DECK_SIZE / players;

/**
 * Geforderte Farbe eines Stichs: die erste normale Karte.
 * Mit freeAfterWizard (Schalter in der Lobby) hebt ein Zauberer, der vor der
 * ersten normalen Karte liegt, den Farbzwang für den ganzen Stich auf.
 */
export function leadColor(trick, freeAfterWizard = false) {
  for (const { card } of trick) {
    if (isColor(card)) return kind(card);
    if (freeAfterWizard && isWizard(card)) return null;
  }
  return null;
}

export function legalCards(hand, trick, freeAfterWizard = false) {
  const lead = leadColor(trick, freeAfterWizard);
  if (!lead || !hand.some((c) => kind(c) === lead)) return [...hand];
  return hand.filter((c) => kind(c) === lead || !isColor(c));
}

/** Index der Karte, die den Stich (bisher) gewinnt. */
export function winningIndex(trick, trump) {
  const wizard = trick.findIndex(({ card }) => isWizard(card));
  if (wizard >= 0) return wizard;
  const highest = (color) => {
    let best = -1;
    trick.forEach(({ card }, i) => {
      if (kind(card) === color && (best < 0 || value(card) > value(trick[best].card))) best = i;
    });
    return best;
  };
  if (trump) {
    const best = highest(trump);
    if (best >= 0) return best;
  }
  const lead = leadColor(trick);
  return lead ? highest(lead) : 0; // nur Narren: der erste
}

export const roundPoints = (bid, won) => (bid === won ? 20 + 10 * won : -10 * Math.abs(bid - won));

export class RuleError extends Error {}
const demand = (ok, text) => { if (!ok) throw new RuleError(text); };

/**
 * Phasen: trump   Geber wählt die Trumpffarbe
 *         bid     Ansagen
 *         play    Karten legen
 *         trick   Stich ist voll, collect() räumt ihn ab
 *         round   Runde gewertet, nextRound() teilt neu aus
 *         over    Spiel beendet
 */
export class Game {
  constructor({ players, rounds = 0, noEven = true, freeAfterWizard = false, dealer, random = randomInt, state }) {
    if (state) { // gespeicherte Partie fortsetzen
      Object.assign(this, state, { random });
      return;
    }
    demand(players >= MIN_PLAYERS && players <= MAX_PLAYERS, 'Es müssen 3 bis 6 Spieler sein.');
    this.random = random;
    this.n = players;
    this.noEven = noEven;
    this.freeAfterWizard = freeAfterWizard;
    this.rounds = Math.min(rounds || Infinity, fullRounds(players));
    this.totals = Array(players).fill(0);
    this.history = []; // je Runde: [{ bid, won, points, total }, …] nach Platz
    this.round = 0;
    this.dealer = (dealer ?? random(players)) - 1;
    this.#deal();
  }

  #deal() {
    this.round++;
    this.dealer = (this.dealer + 1 + this.n) % this.n;
    const deck = shuffle(createDeck(), this.random);
    this.hands = Array.from({ length: this.n }, () => []);
    for (let i = 0; i < this.round; i++) {
      for (let k = 1; k <= this.n; k++) this.hands[(this.dealer + k) % this.n].push(deck.pop());
    }
    this.trumpCard = deck.pop() ?? null; // letzte volle Runde: keine Karte mehr da
    this.trump = this.trumpCard && isColor(this.trumpCard) ? kind(this.trumpCard) : null;
    this.bids = Array(this.n).fill(null);
    this.won = Array(this.n).fill(0);
    this.trick = [];
    this.played = [];
    this.winner = null;
    if (this.trumpCard && isWizard(this.trumpCard)) {
      this.phase = 'trump';
      this.turn = this.dealer;
    } else this.#startBids();
  }

  #startBids() {
    this.phase = 'bid';
    this.turn = this.left(this.dealer);
  }

  left(seat) { return (seat + 1) % this.n; }

  #mine(seat, phase) {
    demand(this.phase === phase, 'Das geht gerade nicht.');
    demand(this.turn === seat, 'Du bist nicht dran.');
  }

  chooseTrump(seat, color) {
    this.#mine(seat, 'trump');
    demand(COLORS.includes(color), 'Diese Farbe gibt es nicht.');
    this.trump = color;
    this.#startBids();
  }

  /** Zahl, die der Geber nicht ansagen darf, sonst null. */
  forbiddenBid(seat = this.turn) {
    if (!this.noEven || this.phase !== 'bid' || seat !== this.dealer || this.turn !== seat) return null;
    const rest = this.round - this.bids.reduce((a, b) => a + (b ?? 0), 0);
    return rest >= 0 ? rest : null;
  }

  bid(seat, count) {
    this.#mine(seat, 'bid');
    demand(Number.isInteger(count) && count >= 0 && count <= this.round, `Sag eine Zahl von 0 bis ${this.round} an.`);
    demand(count !== this.forbiddenBid(seat), 'Die Ansagen dürfen nicht genau aufgehen.');
    this.bids[seat] = count;
    if (seat === this.dealer) this.phase = 'play';
    this.turn = this.left(seat); // nach dem Geber spielt der Spieler links von ihm aus
  }

  legal(seat) {
    return this.phase === 'play' && this.turn === seat
      ? legalCards(this.hands[seat], this.trick, this.freeAfterWizard) : [];
  }

  play(seat, card) {
    this.#mine(seat, 'play');
    demand(this.hands[seat].includes(card), 'Diese Karte hast du nicht.');
    demand(this.legal(seat).includes(card), 'Du musst Farbe bekennen.');
    this.hands[seat] = this.hands[seat].filter((c) => c !== card);
    this.trick.push({ seat, card });
    this.played.push(card);
    if (this.trick.length < this.n) {
      this.turn = this.left(seat);
      return;
    }
    this.winner = this.trick[winningIndex(this.trick, this.trump)].seat;
    this.won[this.winner]++;
    this.phase = 'trick';
    this.turn = null;
  }

  collect() {
    demand(this.phase === 'trick', 'Der Stich ist noch nicht voll.');
    this.trick = [];
    if (this.hands[0].length) {
      this.phase = 'play';
      this.turn = this.winner;
      this.winner = null;
      return;
    }
    this.winner = null;
    this.history.push(this.bids.map((bid, i) => {
      const points = roundPoints(bid, this.won[i]);
      this.totals[i] += points;
      return { bid, won: this.won[i], points, total: this.totals[i] };
    }));
    this.phase = this.round >= this.rounds ? 'over' : 'round';
  }

  nextRound() {
    demand(this.phase === 'round', 'Die Runde läuft noch.');
    this.#deal();
  }

  /** Plätze mit der höchsten Punktzahl (bei Gleichstand mehrere). */
  leaders() {
    const top = Math.max(...this.totals);
    return this.totals.flatMap((t, i) => (t === top ? [i] : []));
  }

  /** Alles, was dieser Platz wissen darf: eigene Hand, sonst nur Öffentliches. */
  view(seat) {
    return {
      seat,
      phase: this.phase,
      round: this.round,
      rounds: this.rounds,
      dealer: this.dealer,
      turn: this.turn,
      trump: this.trump,
      trumpCard: this.trumpCard,
      noEven: this.noEven,
      freeAfterWizard: this.freeAfterWizard,
      hand: sortHand(this.hands[seat], this.trump),
      legal: this.legal(seat),
      forbidden: this.forbiddenBid(seat),
      counts: this.hands.map((h) => h.length),
      bids: [...this.bids],
      won: [...this.won],
      trick: this.trick.map((t) => ({ ...t })),
      winner: this.winner,
      totals: [...this.totals],
      history: this.history,
      leaders: this.phase === 'over' ? this.leaders() : null,
    };
  }
}
