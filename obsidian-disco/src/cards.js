// Vom QR-Code zum Song. Echte Hitster-Karten tragen keinen Spotify-Link, sondern
// Ausgabe und Kartennummer (hitstergame.com/de/aaaa0019/00001). Titel, Interpret und
// Jahr dazu stehen in public/decks/. Selbst gedruckte Karten mit Spotify-Link gehen auch.
import DECKS from './decks.json' with { type: 'json' };

/** Text aus dem QR-Code → { kind: 'track', id } | { kind: 'card', lang, sku, nr } | null */
export function parseCode(text) {
  const s = String(text ?? '').trim();
  const track = s.match(/^(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[\w-]+\/)?track\/([A-Za-z0-9]{22})(?![A-Za-z0-9])/i) ?? s.match(/^spotify:track:([A-Za-z0-9]{22})$/);
  if (track) return { kind: 'track', id: track[1] };
  const card = s.match(/^(?:https?:\/\/)?(?:[\w-]+\.)?hitstergame\.com\/([a-z-]+)\/(?:([a-z]{4}\d{4})\/)?0*(\d{1,5})\/?(?:[?#].*)?$/i);
  if (card) return { kind: 'card', lang: card[1].toLowerCase(), sku: (card[2] ?? '').toLowerCase(), nr: Number(card[3]) };
  return null;
}

/** Zu welcher Liste gehört die Karte? '' = unbekannte Ausgabe */
export function deckOf({ lang, sku }) {
  const keys = Object.keys(DECKS);
  if (sku) return keys.find((k) => k === `${lang}-${sku}`) ?? keys.find((k) => k.endsWith(`-${sku}`)) ?? '';
  return keys.find((k) => k === lang) ?? keys.find((k) => k === lang.split('-')[0]) ?? '';
}
export const deckName = (key) => DECKS[key] ?? '';
export const deckNames = () => Object.values(DECKS);

const loaded = new Map();
async function loadDeck(key) {
  if (!loaded.has(key)) {
    const res = await fetch(`./decks/${key}.json`);
    if (!res.ok) throw new Error(`decks/${key}.json: ${res.status}`);
    loaded.set(key, await res.json());
  }
  return loaded.get(key);
}

/**
 * Song zur Karte: { title, artist, year, source, youtube, isrc, track, deck }.
 * Felder fehlen, wenn sie niemand kennt. track ist die Spotify-Kennung.
 */
export async function lookup(code, load = loadDeck) {
  if (code.kind === 'track') return { track: code.id };
  const key = deckOf(code);
  if (!key) return { unknown: true };
  const card = (await load(key))[code.nr];
  if (!card) return { unknown: true, deck: deckName(key) };
  const [title, artist, year, youtube = '', isrc = ''] = card;
  return { title, artist, year, source: 'card', youtube, isrc, deck: deckName(key) };
}

// ---------- Den richtigen Treffer in der Spotify-Suche finden ----------
const plain = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/&/g, ' and ').replace(/['’`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Titel ohne Zusätze wie „(Radio Edit)“, „- 2011 Remaster“, „feat. …“ */
const core = (s) => plain(String(s ?? '').replace(/\s*[([].*?[)\]]/g, ' ').replace(/\s+-\s+.*$/, ' ').replace(/\s(feat|ft)\.?\s.*$/i, ' ')) || plain(s);
const OTHER = /\b(live|karaoke|remix|instrumental|cover|tribute|acoustic|akustik|sped up|slowed|made famous|in the style of)\b/;

/** Bester Treffer oder null. Lieber keiner als ein falscher Song. */
export function bestMatch({ title, artist }, tracks) {
  const want = core(title), who = plain(artist);
  const first = plain(String(artist).split(/,|&|\s(?:feat|ft)\.?\s|\s(?:und|and|x|vs\.?)\s/i)[0]);
  let best = null, top = 0;
  for (const t of tracks) {
    if (!t?.id || t.is_playable === false) continue;
    const names = (t.artists ?? []).map((a) => plain(a.name));
    if (!names.some((n) => n && (n === first || who.includes(n) || n.includes(first)))) continue;
    const got = core(t.name);
    let score = got === want ? 10 : got && (got.startsWith(want) || want.startsWith(got)) ? 6 : 0;
    if (!score) continue;
    if (names[0] === first || names[0] === who) score += 2;
    if (OTHER.test(plain(t.name)) && !OTHER.test(plain(title))) score -= 5;
    if (score > top) { top = score; best = t; }
  }
  return best;
}
