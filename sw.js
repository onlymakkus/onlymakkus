// Service Worker der Arcade: macht Hub und Solo-Spiele offline spielbar.
//
// Zuständig ist er nur für die Dateien in DATEIEN. Alle anderen Seiten (Fitness, Profil,
// Admin …) und Supabase gehen unverändert ans Netz. scripts/pwa-einbauen.mjs füllt die
// Listen beim Veröffentlichen. Im Repo sind sie leer, dann tut diese Datei nichts.
const DATEIEN = []; // [Pfad, Prüfsumme, Spiel]
const SCHRIFTEN = []; // Stylesheets von Google Fonts

const CACHE = 'om-arcade-v1';
const FONTS = 'om-arcade-schriften-v1';
const STAND = './__stand'; // welche Prüfsummen im Cache liegen, und ob alles geladen werden soll
const GEDULD = 4000; // so lange darf das Netz brauchen, bevor die gespeicherte Fassung kommt
const TREFFER = { ignoreVary: true };

const adresse = (pfad) => new URL(pfad, self.registration.scope).href;
const spielZu = new Map(DATEIEN.map(([pfad, , spiel]) => [adresse(pfad), spiel]));

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(laden(false));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([aufraeumen(), self.clients.claim()]));
});

// pwa.js bittet darum, sobald die Seite als App läuft oder installiert wird.
self.addEventListener('message', (event) => {
  if (event.data === 'alles-laden') event.waitUntil(laden(true).catch(() => {}));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);

  if (url.hostname === 'fonts.gstatic.com') return event.respondWith(zuerstCache(event, FONTS, url.href, true));
  if (url.hostname === 'fonts.googleapis.com' && url.pathname.startsWith('/css')) {
    return event.respondWith(cacheUndErneuern(event, FONTS, url.href, true));
  }

  // Einladungslinks (?join=…) sind dieselbe Seite und werden ohne den Code gespeichert.
  const key = url.origin + url.pathname;
  if (!spielZu.has(key)) return;
  if (/\/assets\/[^/]+-[\w-]{8}\.\w+$/.test(url.pathname)) event.respondWith(zuerstCache(event, CACHE, key));
  else if (/\.(png|jpe?g|webp|svg|woff2|json)$/.test(url.pathname)) event.respondWith(cacheUndErneuern(event, CACHE, key));
  // HTML und JS/CSS ohne Prüfsumme im Namen: immer die neueste Fassung, sonst sähe niemand Updates.
  else event.respondWith(zuerstNetz(event, key));
});

/** Aus dem Netz holen und nebenbei speichern. fremd: Google liefert nur mit CORS lesbare Antworten. */
async function ausDemNetz(event, cacheName, key, fremd) {
  const res = fremd
    ? await fetch(key, { mode: 'cors', credentials: 'omit' })
    : await fetch(event.request, { cache: 'no-cache' });
  if (res.status === 200) {
    const kopie = res.clone();
    event.waitUntil(caches.open(cacheName).then((c) => c.put(key, kopie)).catch(() => {}));
  }
  return res;
}

const gespeichert = async (cacheName, key) => (await caches.open(cacheName)).match(key, TREFFER);

async function zuerstCache(event, cacheName, key, fremd) {
  return (await gespeichert(cacheName, key)) ?? ausDemNetz(event, cacheName, key, fremd);
}

async function cacheUndErneuern(event, cacheName, key, fremd) {
  const netz = ausDemNetz(event, cacheName, key, fremd);
  event.waitUntil(netz.catch(() => {}));
  return (await gespeichert(cacheName, key)) ?? netz;
}

async function zuerstNetz(event, key) {
  const netz = ausDemNetz(event, CACHE, key);
  event.waitUntil(netz.catch(() => {}));
  const alt = await gespeichert(CACHE, key);
  if (!alt) {
    return netz.catch((fehler) => {
      if (event.request.mode === 'navigate') return nichtGespeichert();
      throw fehler;
    });
  }
  const warten = new Promise((fertig) => setTimeout(fertig, GEDULD, alt));
  // Auch ein Serverfehler ist kein Grund, ein gespeichertes Spiel nicht zu zeigen.
  return Promise.race([netz.then((res) => (res.status >= 500 ? alt : res), () => alt), warten]);
}

function nichtGespeichert() {
  return new Response(`<!DOCTYPE html><html lang="de"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Offline — onlymakkus</title><style>body{margin:0;min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:20px;padding:24px;box-sizing:border-box;text-align:center;background:#0a0c10;color:#f2f0ec;font:400 17px/1.6 'Work Sans',system-ui,sans-serif}p{margin:0;max-width:32ch}a{padding:12px 20px;border-radius:11px;background:#ff453a;color:#1d0306;font-weight:600;text-decoration:none}</style>
<p>Du bist offline und dieses Spiel ist noch nicht auf dem Gerät. Öffne es einmal mit Internet, danach geht es auch ohne.</p>
<a href="${adresse('./gaming.html')}">Zum Gaming-Hub</a></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/**
 * Holt alles, was fehlt oder sich geändert hat: immer den Hub und die Spiele, die schon
 * einmal geöffnet wurden, mit alles = true sämtliche Spiele.
 */
async function laden(alles) {
  const cache = await caches.open(CACHE);
  const stand = (await (await cache.match(STAND, TREFFER))?.json()) ?? { alles: false, summen: {} };
  alles ||= stand.alles;
  const bekannt = new Set(['hub', ...(await cache.keys()).map((r) => spielZu.get(r.url))]);
  const offen = DATEIEN.filter(([pfad, summe, spiel]) => (alles || bekannt.has(spiel)) && stand.summen[pfad] !== summe);

  const arbeiter = async () => {
    for (let datei; (datei = offen.shift());) {
      const [pfad, summe] = datei;
      const res = await fetch(adresse(pfad), { cache: 'no-cache' });
      if (!res.ok) throw new Error(`${pfad}: ${res.status}`);
      await cache.put(adresse(pfad), res);
      stand.summen[pfad] = summe;
    }
  };
  try {
    await Promise.all(Array.from({ length: 6 }, arbeiter));
    stand.alles = alles;
  } finally {
    await cache.put(STAND, new Response(JSON.stringify(stand)));
  }
  if (alles) await schriftenLaden().catch(() => {}); // ohne sie bleibt die Systemschrift
}

/** Von jeder Schrift nur den lateinischen Teil, mehr braucht die Seite nicht. */
async function schriftenLaden() {
  const cache = await caches.open(FONTS);
  for (const css of SCHRIFTEN) {
    if (await cache.match(css, TREFFER)) continue;
    const res = await fetch(css, { credentials: 'omit' });
    if (!res.ok) continue;
    const text = await res.clone().text();
    const dateien = text.split('/* ').filter((t) => t.startsWith('latin */')).flatMap((t) => t.match(/https:[^)"']+/g) ?? []);
    for (const url of new Set(dateien)) if (!(await cache.match(url, TREFFER))) await cache.add(new Request(url, { credentials: 'omit' }));
    await cache.put(css, res);
  }
}

/** Nur eigene Caches anfassen: Der Trainings-Timer hat seinen eigenen. */
async function aufraeumen() {
  for (const name of await caches.keys()) {
    if (name.startsWith('om-arcade-') && name !== CACHE && name !== FONTS) await caches.delete(name);
  }
  const cache = await caches.open(CACHE);
  for (const request of await cache.keys()) {
    if (!spielZu.has(request.url) && request.url !== adresse(STAND)) await cache.delete(request);
  }
}
