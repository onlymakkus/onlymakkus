/* Mini-Bestenliste für die Gaming Area. Braucht nichts außer dieser Datei:
 *
 *   <script src="leaderboard-widget.js"></script>
 *
 *   OMLeaderboard.getBest(gameId)                       → Platz 1 als {name, score, me} oder null
 *   OMLeaderboard.renderMini(selector, gameId, options) → Top-5-Karte
 *   OMLeaderboard.submitScore(gameId, name, score)      → {newPersonalBest, top3, rank, offline}
 *   OMLeaderboard.badge(selector, gameId)               → Ziel-Badge mit update(score) und refresh()
 *
 * gameId: tetris, blockblast, snake, flappy, cadet, getaway. Die Liste unten gilt auch für
 * bestenliste.html, damit Hub und Spiele immer dasselbe zeigen.
 */
(() => {
'use strict';

// Eine gemeinsame Tabelle, das Spiel steckt als Präfix im Namen, Snake steht ohne Präfix.
// since: Neustart der Liste. max: höchstes Ergebnis, das das Spiel einträgt.
const GAMES = [
  { id: 'tetris', label: 'Tetris', prefix: 'TT:', since: '2026-12-23T08:20:58Z', order: 'score.desc,id.asc', nameKey: 'tt_name', href: 'tetris-duell/' },
  { id: 'blockblast', label: 'Block Blast', prefix: 'BB:', since: '2026-12-23T08:58:54Z', order: 'score.desc', max: 100000, nameKey: 'bb_name', href: 'blockblast.html' },
  { id: 'snake', label: 'Snake', prefix: '', order: 'score.desc', max: 500, nameKey: 'sn_name', href: 'snake.html' },
  { id: 'flappy', label: 'Flappy Makkus', prefix: 'FB:', since: '2026-12-23T09:26:02Z', order: 'score.desc', max: 2000, nameKey: 'fb_name', href: 'flappy.html' },
  { id: 'cadet', label: 'Obsidian Cadet', prefix: 'PB:', order: 'score.desc,id.asc', nameKey: 'om_cadet_name', href: 'obsidian-cadet/' },
  { id: 'getaway', label: 'Obsidian Getaway', prefix: 'GA:', order: 'score.desc,id.asc', max: 10000000, nameKey: 'om_getaway_name', href: 'obsidian-getaway/' },
];

const NUMBER = new Intl.NumberFormat('de-DE');
const fmt = (n) => NUMBER.format(n);
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* privater Modus */ } };

function gameOf(id) {
  const game = GAMES.find((g) => g.id === id);
  if (!game) throw new Error(`OMLeaderboard: unbekanntes Spiel „${id}“`);
  return game;
}

/** Angemeldetes Profil der Seite oder null */
function profile() {
  try {
    const s = JSON.parse(read('om_profile_session') || 'null');
    return s?.id ? { id: s.id, name: s.displayName || s.name } : null;
  } catch { return null; }
}

/** Beginn des Zeitraums in Ortszeit: 'today' seit 0 Uhr, 'week' seit Montag. */
function periodStart(period) {
  if (period !== 'today' && period !== 'week') return null;
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  if (period === 'week') day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
}

// ═════════ Speicher ═════════
// Nur dieser Block spricht mit der Datenbank.

// Adresse des Cloudflare-Workers, z. B. 'https://om-scores.<dein-name>.workers.dev'
// (Anleitung in cloudflare/README.md). Leer = alles läuft weiter über Supabase.
const WORKER_URL = 'https://om-scores.onlymakkus.workers.dev';

async function http(url, options = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 10000);
  options.signal?.addEventListener('abort', () => stop.abort());
  try {
    const r = await fetch(url, { ...options, signal: stop.signal });
    if (!r.ok) throw Object.assign(new Error(`Bestenliste: HTTP ${r.status}`), { status: r.status });
    const text = await r.text();
    return { data: text ? JSON.parse(text) : null, headers: r.headers };
  } finally { clearTimeout(timer); }
}

/** Ab wann Einträge zählen: Neustart der Liste oder Beginn des Zeitraums, je nachdem was später ist. */
const startOf = (game, from) => [game.since && new Date(game.since), from].filter(Boolean).sort((a, b) => b - a)[0];

// Beide Backends liefern {name, score, profileId, createdAt}, beste zuerst.
const supabase = (() => {
  const API = 'https://bsubsesbcxdaqofmkiqg.supabase.co/rest/v1/snake_scores';
  const KEY = 'sb_publishable_fA2Dca6SVp0eB8k_WuqLrw_zplTnXBU'; // öffentlicher Schlüssel, wie auf den anderen Seiten
  const request = (query, options = {}) => http(`${API}?${query}`, {
    ...options,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...options.headers },
  });

  return {
    async list(game, { limit, from, min, player, signal }) {
      const query = new URLSearchParams();
      if (game.prefix) query.append('name', `like.${game.prefix}*`);
      else for (const g of GAMES) if (g.prefix) query.append('name', `not.like.${g.prefix}*`);
      const start = startOf(game, from);
      if (start) query.append('created_at', `gte.${start.toISOString()}`);
      if (min !== undefined) query.set('score', `gte.${min}`);
      if (player?.profileId != null) query.set('profile_id', `eq.${player.profileId}`);
      else if (player) query.append('name', `eq.${game.prefix}${player.name}`);
      query.set('select', 'name,score,profile_id,created_at');
      query.set('order', game.order);
      query.set('limit', limit);
      const { data } = await request(query, { signal });
      return data.map((r) => ({ name: String(r.name).slice(game.prefix.length), score: r.score, profileId: r.profile_id, createdAt: r.created_at }));
    },
    async insert(game, { name, score, profileId }) {
      const row = { name: game.prefix + name, score };
      if (profileId != null) row.profile_id = profileId;
      await request('', { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'return=minimal' } });
    },
    async count() {
      const { headers } = await request('select=id', { headers: { Prefer: 'count=exact', Range: '0-0' } });
      return Number(headers.get('content-range')?.split('/')[1]);
    },
  };
})();

const cloudflare = {
  async list(game, { limit, from, min, player, signal }) {
    // Nach Spieler oder Mindestpunktzahl filtert der Worker nicht, das passiert hier in den besten 100
    const filtered = player || min !== undefined;
    const query = new URLSearchParams({ game: game.id, limit: filtered ? 100 : limit });
    const start = startOf(game, from);
    if (start) query.set('since', start.toISOString());
    const { data } = await http(`${WORKER_URL}/scores?${query}`, { signal });
    const rows = data.map((r) => ({ name: r.player_name, score: r.score, profileId: r.profile_id, createdAt: r.created_at }));
    return filtered ? rows.filter((r) => matches(r, { min, player })).slice(0, limit) : rows;
  },
  async insert(game, { name, score, profileId }) {
    await http(`${WORKER_URL}/scores`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game_id: game.id, player_name: name, score, profile_id: profileId ?? null }),
    });
    // Die Gaming-Erfolge im Profil zählt Supabase selbst, dafür geht eine Kopie dorthin
    if (profileId != null) supabase.insert(game, { name, score, profileId }).catch(() => {});
  },
  async count() { return (await http(`${WORKER_URL}/scores/count`)).data.count; },
};

const remote = WORKER_URL ? cloudflare : supabase;

// ---------- Rückfall auf localStorage ----------
// om_lb_liste_<spiel>: zuletzt geladene Gesamtliste. om_lb_offen: noch nicht übertragene Ergebnisse.
const PENDING = 'om_lb_offen';
const stored = (key) => { try { const v = JSON.parse(read(key)); return Array.isArray(v) ? v : []; } catch { return []; } };
const keep = (key, value) => write(key, JSON.stringify(value));
const matches = (r, { min, player }) => (min === undefined || r.score >= min)
  && (!player || (player.profileId != null ? String(r.profileId) === String(player.profileId) : r.name === player.name));
/** Keine Verbindung oder Server kaputt. Eine Ablehnung (4xx) zählt nicht dazu. */
const unreachable = (error) => !error.status || error.status >= 500;

let flushing = false;
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    for (let entry; (entry = stored(PENDING)[0]);) {
      try { await remote.insert(gameOf(entry.game), entry); } catch (error) { if (unreachable(error)) break; }
      keep(PENDING, stored(PENDING).slice(1));
    }
  } finally { flushing = false; }
}

const backend = {
  async list(game, options) {
    const key = `om_lb_liste_${game.id}`;
    try {
      await flush();
      const rows = await remote.list(game, options);
      if (!options.from && !options.player && options.min === undefined && (options.limit >= stored(key).length || rows.length < options.limit)) keep(key, rows);
      return rows;
    } catch (error) {
      if (options.signal?.aborted) throw error;
      const start = startOf(game, options.from);
      const rows = [...stored(key), ...stored(PENDING).filter((e) => e.game === game.id)]
        .filter((r) => (!start || new Date(r.createdAt) >= start) && matches(r, options))
        .sort((a, b) => b.score - a.score)
        .slice(0, options.limit);
      if (!rows.length) throw error; // nichts gespeichert: die Seite zeigt „nicht erreichbar“
      rows.offline = true;
      return rows;
    }
  },
  /** true, wenn das Ergebnis erst einmal nur auf dem Gerät liegt. */
  async insert(game, entry) {
    try {
      await remote.insert(game, entry);
      return false;
    } catch (error) {
      if (!unreachable(error)) throw error;
      keep(PENDING, [...stored(PENDING), { game: game.id, ...entry, createdAt: new Date().toISOString() }].slice(-50));
      return true;
    }
  },
};
addEventListener('online', flush);

/** Die besten Einträge: {name, score, me}. */
async function top(gameId, { limit = 5, period = 'all', signal } = {}) {
  const game = gameOf(gameId);
  const rows = await backend.list(game, { limit, from: periodStart(period), signal });
  // Mit Profil zählt die Profil-ID, sonst der auf diesem Gerät zuletzt benutzte Name
  const session = profile(), guest = read(game.nameKey);
  const result = rows.map(({ name, score, profileId }) => ({
    name, score,
    me: profileId == null ? !!guest && name === guest : !!session && String(profileId) === String(session.id),
  }));
  result.offline = !!rows.offline;
  return result;
}

const getBest = async (gameId) => (await top(gameId, { limit: 1 }))[0] || null;

/**
 * Trägt ein Ergebnis ein. Mit Profil zählt dessen Name, `name` darf dann leer sein.
 * rank ist 1 bis 3 oder null, wenn es nicht aufs Treppchen reicht.
 */
async function submitScore(gameId, name, score) {
  const game = gameOf(gameId), session = profile();
  const player = String(session?.name || name || '').trim();
  if (!player) throw new Error('OMLeaderboard: Name fehlt');
  if (!Number.isInteger(score) || score <= 0 || score > (game.max ?? Number.MAX_SAFE_INTEGER)) throw new Error('OMLeaderboard: ungültiges Ergebnis');

  // Vor dem Eintragen fragen: eigener bisheriger Rekord und wer mindestens gleich gut war
  // (bei Gleichstand bleibt der ältere Eintrag vorn)
  const [before, better] = await Promise.all([
    remote.list(game, { limit: 1, player: session ? { profileId: session.id } : { name: player } }),
    remote.list(game, { limit: 3, min: score }),
  ]).catch(() => [null, null]);

  const offline = await backend.insert(game, { name: player, score, profileId: session?.id });
  if (!session) write(game.nameKey, player);

  const rank = !offline && better && better.length < 3 ? better.length + 1 : null;
  return { newPersonalBest: !offline && !!before && (!before.length || score > before[0].score), top3: rank !== null, rank, offline };
}

/** Der Satz unter dem eigenen Ergebnis. rows: aktuelle Liste, saved: steht es schon drin? */
function motivation(score, rows, saved = false) {
  const best = rows[0];
  if (!best || score > best.score || (saved && best.me && best.score === score)) {
    return saved ? '🎉 Neuer Platz 1!' : '🎉 Das reicht für Platz 1!';
  }
  const gap = best.score - score + 1; // Gleichstand reicht nicht
  const place = rows.filter((r) => r.score >= score).length + (saved ? 0 : 1);
  const medal = place <= 3 && place <= rows.length + 1 ? `Platz ${place} ist drin! ` : '';
  return `${saved ? '' : medal}Nur noch ${fmt(gap)} ${gap === 1 ? 'Punkt' : 'Punkte'} bis Platz 1!`;
}

// ---------- Darstellung ----------
const CSS = `
.omlb{--omlb-du:#56d8ff;border-radius:16px;padding:12px;background:linear-gradient(160deg,rgba(200,212,255,.1),rgba(200,212,255,.02) 46%),rgba(16,18,27,.66);border:1px solid rgba(200,212,245,.15);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 14px 36px rgba(0,0,0,.34);-webkit-backdrop-filter:blur(16px) saturate(1.3);backdrop-filter:blur(16px) saturate(1.3);color:#f2f0ec;font:400 14px/1.4 'Work Sans',system-ui,sans-serif;text-align:left}
.omlb-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:0 2px 9px;font:500 11px/1.3 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#969aa6}
.omlb-msg{margin:0 0 9px;text-align:center;font-weight:600;color:#ffd58a}
.omlb-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}
.omlb-row{--c:rgba(200,212,245,.1);display:grid;grid-template-columns:2ch minmax(0,1fr) auto;align-items:center;gap:10px;padding:7px 12px;border-radius:10px;background:rgba(8,10,18,.55);border:1px solid var(--c);font-variant-numeric:tabular-nums}
.omlb-row:nth-child(-n+3){background:linear-gradient(90deg,color-mix(in srgb,var(--c) 34%,transparent),rgba(8,10,18,.55) 55%)}
.omlb-row:nth-child(1){--c:#ffc85c}.omlb-row:nth-child(2){--c:#cfe0f5}.omlb-row:nth-child(3){--c:#e59a6a}
.omlb-row:nth-child(-n+3) .omlb-rank{color:var(--c);font-weight:700}
.omlb-rank{color:#969aa6;text-align:right}
.omlb-name{display:flex;align-items:center;gap:7px;min-width:0}
.omlb-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.omlb-score{font:600 14px 'IBM Plex Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums}
.omlb-row.omlb-me{border-color:var(--omlb-du);box-shadow:0 0 16px -6px var(--omlb-du)}
.omlb-row.omlb-now{background-color:rgba(86,216,255,.16)}
.omlb-du{flex:none;font:600 9px/1 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.08em;padding:3px 5px;border-radius:5px;background:var(--omlb-du);color:#04202a}
.omlb-note{margin:0;padding:10px 4px;text-align:center;color:#bfc1c9}
.omlb-badge{display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:4px 11px;border-radius:999px;background:rgba(16,18,27,.55);border:1px solid rgba(200,212,245,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.08);color:#d8dae2;font:600 13px/1.2 'IBM Plex Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;letter-spacing:0;white-space:nowrap;transition:background .5s,border-color .5s,box-shadow .5s,color .5s}
.omlb-badge[hidden]{display:none}
.omlb-badge.omlb-record{color:#2a1a00;background:linear-gradient(120deg,#ffe2a0,#ffb454);border-color:#ffe2a0;box-shadow:0 0 22px -2px rgba(255,180,84,.75)}
`;
function style() {
  if (document.getElementById('omlb-css')) return;
  const node = document.createElement('style');
  node.id = 'omlb-css';
  node.textContent = CSS;
  // Ganz oben einfügen, damit die Seite einzelne Regeln leicht überschreiben kann
  document.head.prepend(node);
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const find = (target) => (typeof target === 'string' ? document.querySelector(target) : target);
const calls = new WeakMap(); // nur der neueste Aufruf je Container zeichnet

/**
 * Zeichnet die Top-5-Karte in den Container. Optionen:
 * limit (5), highlightScore (eigenes Ergebnis: Satz und Markierung),
 * saved (es steht schon in der Liste), message (Selektor, falls der Satz woanders stehen soll).
 */
async function renderMini(containerSelector, gameId, { limit = 5, highlightScore, saved = false, message } = {}) {
  const box = find(containerSelector), game = gameOf(gameId);
  if (!box) return [];
  style();
  const call = {};
  calls.set(box, call);
  const elsewhere = message ? find(message) : null;
  if (elsewhere) elsewhere.textContent = '';
  const card = el('section', 'omlb');
  card.setAttribute('aria-label', `Bestenliste ${game.label}`);
  const head = el('div', 'omlb-head');
  head.append(el('span', '', `Top ${limit}`), el('span', '', game.label));
  const body = el('p', 'omlb-note', 'Lädt …');
  card.append(head, body);
  if (!box.firstChild) box.append(card); // beim Neuzeichnen bleibt die alte Karte stehen, bis die neue da ist

  let rows;
  try { rows = await top(gameId, { limit }); } catch {
    if (calls.get(box) === call) {
      body.textContent = 'Die Bestenliste ist gerade nicht erreichbar.';
      box.replaceChildren(card);
    }
    return null;
  }
  if (calls.get(box) !== call) return rows;

  if (rows.length) {
    const list = el('ol', 'omlb-list');
    let marked = false;
    rows.forEach((r, i) => {
      const now = saved && !marked && r.me && r.score === highlightScore;
      marked ||= now;
      const li = el('li', `omlb-row${r.me ? ' omlb-me' : ''}${now ? ' omlb-now' : ''}`);
      const name = el('span', 'omlb-name');
      name.append(el('span', '', r.name));
      if (r.me) name.append(el('b', 'omlb-du', 'DU'));
      li.append(el('span', 'omlb-rank', String(i + 1)), name, el('span', 'omlb-score', fmt(r.score)));
      list.append(li);
    });
    body.replaceWith(list);
  } else body.textContent = 'Noch kein Eintrag – spiel die erste Runde!';

  if (highlightScore > 0) {
    const text = motivation(highlightScore, rows, saved);
    if (elsewhere) elsewhere.textContent = text;
    else head.after(el('p', 'omlb-msg', text));
  }
  if (rows.offline) head.firstChild.textContent = `Top ${limit} · offline`;
  box.replaceChildren(card);
  return rows;
}

/**
 * Ziel-Badge für das HUD. update(score) nach jedem Punkt, refresh() zu jeder neuen Runde.
 * Die Bestmarke bleibt während der Runde stehen.
 */
function badge(containerSelector, gameId) {
  style();
  const node = el('span', 'omlb-badge');
  node.hidden = true;
  find(containerSelector)?.append(node);
  let best = null, score = 0, round = 0;
  const draw = () => {
    node.hidden = best === null;
    if (best === null) return;
    const beaten = score > best;
    const text = beaten ? '👑 NEUER REKORD!' : best ? `👑 ${fmt(best)}` : '👑 Platz 1 frei';
    node.classList.toggle('omlb-record', beaten);
    if (node.textContent !== text) node.textContent = text;
    node.title = beaten ? '' : 'Rekord, den es zu schlagen gilt';
  };
  const api = {
    element: node,
    update(value) { score = value; draw(); },
    async refresh() {
      const mine = ++round;
      score = 0;
      draw();
      try {
        const first = await getBest(gameId);
        if (mine === round) { best = first ? first.score : 0; draw(); }
      } catch { /* ohne Netz kein neues Ziel, das Spiel läuft weiter */ }
    },
  };
  api.refresh();
  return api;
}

const count = () => remote.count();

window.OMLeaderboard = { cloud: !!WORKER_URL, count, games: GAMES, profile, top, getBest, submitScore, renderMini, badge, motivation };
})();
