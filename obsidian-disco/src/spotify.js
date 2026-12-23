// Spotify nur im Browser: Login per PKCE (ohne Client Secret), Geräte, Abspielen.
// Titel und Interpret aus den Antworten reicht dieses Modul nur an die Spiellogik weiter.
import { bestMatch } from './cards.js';

const env = import.meta.env ?? {};
const ACCOUNTS = env.VITE_SPOTIFY_ACCOUNTS || 'https://accounts.spotify.com';
const API = env.VITE_SPOTIFY_API || 'https://api.spotify.com/v1';
const SCOPE = 'user-read-playback-state user-modify-playback-state';
const KEYS = { id: 'om_disco_client_id', token: 'om_disco_token', login: 'om_disco_login', device: 'om_disco_box' };

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* privater Modus */ } };
const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomText = (n) => base64url(crypto.getRandomValues(new Uint8Array(n)));

/** kind: auth | premium | forbidden | device | choose | rate | network | notfound | server */
export class SpotifyError extends Error {
  constructor(kind) { super(kind); this.kind = kind; }
}

/** Genau diese Adresse muss im Spotify-Dashboard als Redirect URI stehen. */
export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

export const clientId = {
  get: () => read(KEYS.id) || env.VITE_SPOTIFY_CLIENT_ID || '',
  valid: (s) => /^[0-9a-f]{32}$/i.test(s),
  set(id) {
    if (id === clientId.get()) return;
    write(KEYS.id, id || null);
    logout(); // Der Login gilt nur für die alte Client-ID.
  },
};

let token = read(KEYS.token); // { access, refresh, until }
export const loggedIn = () => !!token?.refresh;
export function logout() {
  token = null;
  write(KEYS.token, null);
}

// ---------- Login ----------
export async function login() {
  const verifier = randomText(64), state = randomText(16);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  write(KEYS.login, { verifier, state, redirect: redirectUri() });
  location.assign(`${ACCOUNTS}/authorize?${new URLSearchParams({
    response_type: 'code', client_id: clientId.get(), scope: SCOPE, redirect_uri: redirectUri(),
    state, code_challenge_method: 'S256', code_challenge: base64url(hash),
  })}`);
}

/** Zurück von Spotify? null = nein, sonst 'ok' | 'denied' | 'failed' */
export async function finishLogin() {
  const q = new URLSearchParams(location.search);
  const code = q.get('code'), state = q.get('state');
  if (!state || !(code || q.get('error'))) return null;
  history.replaceState(null, '', location.pathname);
  const open = read(KEYS.login);
  write(KEYS.login, null);
  if (!open || open.state !== state) return 'failed';
  if (!code) return 'denied';
  try {
    await askToken({ grant_type: 'authorization_code', code, redirect_uri: open.redirect, code_verifier: open.verifier });
    return 'ok';
  } catch { return 'failed'; }
}

async function askToken(params) {
  let res;
  try {
    res = await fetch(`${ACCOUNTS}/api/token`, { method: 'POST', body: new URLSearchParams({ client_id: clientId.get(), ...params }) });
  } catch { throw new SpotifyError('network'); }
  if (!res.ok) {
    // Nur wenn Spotify den Zugang wirklich ablehnt, ist der Login weg.
    if (res.status === 400 || res.status === 401) { logout(); throw new SpotifyError('auth'); }
    throw new SpotifyError(res.status === 429 ? 'rate' : 'server');
  }
  const d = await res.json();
  token = { access: d.access_token, refresh: d.refresh_token ?? token?.refresh, until: Date.now() + (d.expires_in - 60) * 1000 };
  write(KEYS.token, token);
}

let renewing = null;
async function access(force) {
  // Ein zweiter Tab kann den Schlüssel schon erneuert haben, der alte gilt dann nicht mehr.
  const saved = read(KEYS.token);
  if (saved?.until > (token?.until ?? 0)) token = saved;
  if (!token?.refresh) throw new SpotifyError('auth');
  if (force || Date.now() > token.until) {
    renewing ??= askToken({ grant_type: 'refresh_token', refresh_token: token.refresh }).finally(() => { renewing = null; });
    await renewing;
  }
  return token.access;
}

async function api(method, path, body, again = true) {
  const bearer = await access(false);
  let res;
  try {
    res = await fetch(API + path, {
      method, headers: { Authorization: `Bearer ${bearer}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body),
    });
  } catch { throw new SpotifyError('network'); }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* manche Antworten sind leer oder kein JSON */ }
  if (res.ok) return data;
  if (res.status === 401 && again) { await access(true); return api(method, path, body, false); }
  const reason = data?.error?.reason ?? '';
  throw new SpotifyError(
    res.status === 401 ? 'auth'
      : reason === 'PREMIUM_REQUIRED' ? 'premium'
        : reason === 'NO_ACTIVE_DEVICE' || (res.status === 404 && path.startsWith('/me/player')) ? 'device'
          : res.status === 403 ? 'forbidden'
            : res.status === 404 ? 'notfound'
              : res.status === 429 ? 'rate' : 'server',
  );
}

// ---------- Songs ----------
const search = async (q) => (await api('GET', `/search?${new URLSearchParams({ q, type: 'track', limit: '10' })}`))?.tracks?.items ?? [];
const found = new Map(); // Karte → Spotify-Kennung

/** Ergänzt track (und bei Spotify-Karten Titel, Interpret, Jahr). */
export async function resolve(song) {
  if (song.track) {
    if (song.title) return song;
    const t = await api('GET', `/tracks/${song.track}`);
    const year = Number(String(t.album?.release_date ?? '').slice(0, 4));
    return { ...song, title: t.name.replace(/\s+-\s+[^-]*remaster[^-]*$/i, ''), artist: t.artists.map((a) => a.name).join(', '), year: year || undefined, source: 'spotify' };
  }
  if (!song.title) throw new SpotifyError('notfound');
  const key = `${song.artist}|${song.title}`;
  if (!found.has(key)) {
    // Der ISRC bezeichnet genau diese Aufnahme. Nicht jede ist in jedem Land zu haben.
    const exact = song.isrc ? (await search(`isrc:${song.isrc}`)).find((t) => t?.id && t.is_playable !== false) : null;
    const hit = exact
      ?? bestMatch(song, await search(`track:"${song.title.replaceAll('"', '')}" artist:"${song.artist.replaceAll('"', '')}"`))
      ?? bestMatch(song, await search(`${song.title} ${song.artist}`));
    if (!hit) throw new SpotifyError('notfound');
    found.set(key, hit.id);
  }
  return { ...song, track: found.get(key) };
}

// ---------- Geräte und Wiedergabe ----------
export const chosenDevice = () => read(KEYS.device); // { id, name }
export const chooseDevice = (d) => write(KEYS.device, d && { id: d.id, name: d.name });
/** Nur Geräte, die sich fernsteuern lassen */
export const devices = async () => ((await api('GET', '/me/player/devices'))?.devices ?? []).filter((d) => d.id && !d.is_restricted);

async function target() {
  const list = await devices(), want = chosenDevice();
  // Kennungen wechseln manchmal, der Name bleibt.
  const d = want && (list.find((x) => x.id === want.id) ?? list.find((x) => x.name === want.name));
  if (d) return d;
  const active = list.find((x) => x.is_active);
  if (active) return active;
  if (list.length === 1) return list[0];
  throw new SpotifyError(list.length ? 'choose' : 'device');
}

let playingOn = '';
/** Startet den Song, gibt den Namen des Geräts zurück */
export async function play(track) {
  const d = await target();
  await api('PUT', `/me/player/play?device_id=${encodeURIComponent(d.id)}`, { uris: [`spotify:track:${track}`], position_ms: 0 });
  playingOn = d.id;
  return d.name;
}
const on = () => (playingOn ? `?device_id=${encodeURIComponent(playingOn)}` : '');
export const pause = () => api('PUT', `/me/player/pause${on()}`);
export const resume = () => api('PUT', `/me/player/play${on()}`);
