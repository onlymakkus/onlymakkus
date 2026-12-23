// Bots. Sie bekommen dieselbe Sicht wie ein Mensch auf ihrem Platz plus die
// bereits gespielten Karten, die ja alle gesehen haben. Fremde Hände kennen sie nicht.
import { COLORS, createDeck, isColor, isJester, isWizard, kind, leadColor, value, winningIndex } from './gameEngine.js';

export const BOT_NAMES = ['Onyx', 'Vesper', 'Ember', 'Quarz', 'Rune', 'Nebel', 'Flint', 'Mirage'];

const unseenCards = (view, played) => {
  const known = new Set([...view.hand, ...played, view.trumpCard]);
  return createDeck().filter((c) => !known.has(c));
};
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Wahrscheinlichkeit, dass jemand mit h Karten mindestens eine von b aus u Karten hält. */
function holds(b, u, h) {
  let none = 1;
  for (let i = 0; i < Math.min(h, u); i++) none *= Math.max(0, (u - b - i) / (u - i));
  return 1 - none;
}

/**
 * Die Zahlen hier sind über einige tausend Bot-Runden auf die beste Trefferquote eingestellt.
 * Wie wahrscheinlich gewinnt diese Karte irgendwann in der Runde einen Stich?
 * Grundlage: Wie viele stärkere Karten sind noch im Umlauf, und wie oft
 * bleibt eine Farbe so lange liegen, dass niemand sticht.
 */
export function strength(card, { hand, trump, unseen, players }) {
  if (isWizard(card)) return 0.97;
  if (isJester(card)) return 0.01;
  const h = hand.length;
  const others = players - 1;
  const inPlay = clamp((others * h) / Math.max(1, unseen.length), 0, 1);
  // Je länger die Runde, desto eher sind stärkere Karten schon weggespielt.
  const fade = 1 / (1 + 0.054 * Math.max(0, h - 5.7));
  const higher = unseen.filter((c) => kind(c) === kind(card) && value(c) > value(card)).length * inPlay * fade;
  const wizards = unseen.filter(isWizard).length * inPlay;
  if (kind(card) === trump) {
    // Jeder stärkere Trumpf und jeder Zauberer kann genau einmal dazwischenkommen.
    return clamp(Math.exp(-(0.51 * higher + 0.1 * wizards) * (0.45 + 0.55 / Math.sqrt(h))) , 0.02, 0.97);
  }
  const trumps = trump ? unseen.filter((c) => kind(c) === trump).length * inPlay : 0;
  const sameUnseen = unseen.filter((c) => kind(c) === kind(card)).length * inPlay;
  const own = hand.filter((c) => kind(c) === kind(card)).length;
  // Wer die Farbe nicht (mehr) hat, sticht. Viele eigene Karten machen das wahrscheinlicher.
  const voids = clamp(Math.exp(-sameUnseen / others) + 0.05 * (own - 1), 0, 1);
  const ruffed = 1 - Math.exp(-0.84 * others * voids * clamp(trumps / others, 0, 1));
  const covered = Math.exp(-1.02 * higher - 0.12 * wizards);
  // Mit einer Karte pro Hand gewinnt die Farbe nur, wenn man selbst ausspielt oder bedient.
  const led = clamp(0.26 + 0.06 * h, 0, 1);
  return clamp(covered * (1 - ruffed) * led, 0.01, 0.95);
}

const totalStrength = (hand, ctx) => hand.reduce((sum, c) => sum + strength(c, { ...ctx, hand }), 0);

export function chooseTrump(view, played = []) {
  const unseen = unseenCards(view, played);
  const rate = (trump) => totalStrength(view.hand, { trump, unseen, players: view.counts.length })
    + 0.01 * view.hand.filter((c) => kind(c) === trump).length;
  return COLORS.reduce((best, c) => (rate(c) > rate(best) ? c : best));
}

export function chooseBid(view, played = []) {
  const { hand, round, forbidden, bids } = view;
  const n = bids.length;
  let want = totalStrength(hand, { trump: view.trump, unseen: unseenCards(view, played), players: n });
  // Haben die anderen schon viel angesagt, wird um die Stiche gekämpft.
  const said = bids.filter((b) => b !== null);
  if (said.length) want -= 0.12 * (said.reduce((a, b) => a + b, 0) - (said.length * round) / n);
  const options = Array.from({ length: round + 1 }, (_, i) => i).filter((i) => i !== forbidden);
  return options.reduce((best, i) => (Math.abs(i - want) < Math.abs(best - want) ? i : best));
}

/** Chance, dass die Karte jetzt den laufenden Stich holt. */
export function winChance(card, view, unseen) {
  const { trick, trump, counts, seat } = view;
  const after = [...trick, { seat, card }];
  if (winningIndex(after, trump) !== after.length - 1) return 0;
  if (isWizard(card)) return 1;
  const behind = counts.length - after.length;
  if (!behind) return 1;
  const h = Math.max(1, view.hand.length);
  const u = unseen.length;
  const lead = leadColor(after, view.freeAfterWizard);
  const suit = (c) => unseen.filter((x) => kind(x) === c).length;
  const wizards = holds(suit('z'), u, h) * 0.45;
  if (isJester(card)) return 0.02;
  const above = unseen.filter((x) => kind(x) === kind(card) && value(x) > value(card)).length;
  let beaten;
  if (kind(card) === trump) {
    const free = lead === trump ? 1 : 1 - holds(suit(lead), u, h);
    beaten = holds(above, u, h) * free * 0.75;
  } else {
    const empty = 1 - holds(suit(kind(card)), u, h);
    beaten = holds(above, u, h) * 0.8 + (trump ? empty * holds(suit(trump), u, h) * 0.75 : 0);
  }
  return (1 - clamp(1 - (1 - clamp(beaten, 0, 1)) * (1 - wizards), 0, 1)) ** behind;
}

/**
 * Wählt die Karte, nach der die erwartete Stichzahl am besten zur Ansage passt:
 * Chance auf diesen Stich plus Stärke der restlichen Hand.
 */
export function chooseCard(view, played = []) {
  const { legal, hand, bids, won, seat, trump } = view;
  if (legal.length === 1) return legal[0];
  const unseen = unseenCards(view, played);
  const need = bids[seat] - won[seat];
  const ctx = { trump, unseen, players: bids.length };
  let best = null;
  for (const card of legal) {
    const p = winChance(card, view, unseen);
    const rest = hand.filter((c) => c !== card);
    const later = rest.length ? totalStrength(rest, ctx) : 0;
    let cost;
    if (need <= 0) {
      cost = p * 2 + later * 0.6; // nur noch abwerfen, Gefährliches zuerst loswerden
    } else if (need >= hand.length) {
      cost = -p * 2 - later * 0.6; // jeder Stich zählt
    } else {
      cost = Math.abs(need - p - later) + 0.35 * p * (1 - p);
    }
    // Bei Gleichstand die schwächere Karte, Zauberer und Narren aufheben
    cost += isColor(card) ? value(card) * 0.0004 : 0.012;
    if (!best || cost < best.cost) best = { card, cost };
  }
  return best.card;
}
