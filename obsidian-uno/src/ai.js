// KI-Bots. Sie bekommen dieselbe Sicht wie ein Mensch: eigene Hand und
// öffentlicher Stand, nie die Karten der anderen.
import { COLORS, cardPoints, isWild } from './gameEngine.js';

export const BOT_NAMES = ['Nova', 'Pixel', 'Orbit', 'Vega', 'Turbo', 'Echo', 'Komet', 'Zara'];

/** Farbe, von der nach dem Zug am meisten auf der Hand bleibt */
export function bestColor(hand, rng = Math.random) {
  const score = Object.fromEntries(COLORS.map((c) => [c, rng() * 0.5]));
  for (const card of hand) if (card.c) score[card.c] += 1 + cardPoints(card) / 40;
  return COLORS.reduce((a, b) => (score[b] > score[a] ? b : a));
}

export function chooseMove(v, rng = Math.random) {
  if (!v.playable.length) return { a: 'draw' };
  const count = v.counts.length;
  const after = (n) => (((v.turn + v.dir * n) % count) + count) % count;
  const threat = v.counts[after(1)] <= 2;          // der Nächste ist fast fertig
  const closing = Math.min(...v.counts.filter((_, i) => i !== v.you)) <= 2;
  const options = v.hand.filter((card) => v.playable.includes(card.id));

  const rate = (card) => {
    const rest = v.hand.filter((x) => x !== card);
    if (!rest.length) return 1000;
    // Karten, die sich danach noch ohne Hilfe legen lassen
    let points = rest.filter((x) => x.c === card.c && x.c).length * 2 + cardPoints(card) / 10;
    if (['skip', 'rev', '+2'].includes(card.v)) points += threat ? 14 : 1;
    if (card.v === 'rev' && count > 2 && v.counts[after(-1)] <= 2) points -= 12;
    if (isWild(card)) {
      // Joker aufheben, bis es eng wird
      points = closing || rest.length <= 2 ? 6 : -10;
      if (card.v === '+4') points += threat ? 16 : -2;
    }
    return points + rng() * 2;
  };
  const card = options.map((c) => [rate(c), c]).sort((a, b) => b[0] - a[0])[0][1];
  return { a: 'play', id: card.id, color: isWild(card) ? bestColor(v.hand.filter((x) => x !== card), rng) : undefined };
}
