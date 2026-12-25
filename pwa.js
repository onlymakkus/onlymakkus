// App-Funktionen für den Gaming-Hub und alle Spiele: Offline-Speicher, Bildschirm wach
// halten, Ton entsperren und der Installationshinweis im Hub.
//
// scripts/pwa-einbauen.mjs trägt diese Datei beim Veröffentlichen in jedes Spiel ein, das
// im Hub verlinkt ist. In den Spielen selbst ist dafür nichts zu tun.
const alsApp = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
const hinweis = document.getElementById('appHinweis'); // gibt es nur im Hub

// ---------- Touch ----------
// Kein Doppeltipp-Zoom, keine Textmarkierung und kein Lupen-Menü auf Knöpfen und Spielflächen.
// :where() hat kein Gewicht, ein Spiel kann jede Regel mit eigenem CSS überschreiben.
const touch = document.createElement('style');
touch.textContent = ':where(button,a,summary,label,input,select,[role=button]){touch-action:manipulation;-webkit-tap-highlight-color:transparent}'
  + ':where(button,summary,[role=button],canvas){-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}';
document.head.prepend(touch);

// ---------- Zurück zum Hub ----------
// Ersetzt das Spiel im Verlauf, statt den Hub dahinter zu hängen. Die Zurück-Geste führt vom
// Hub also nicht wieder ins beendete Spiel. In den Spielen reicht ein normaler Link.
const HUB = new URL('./gaming.html', import.meta.url).href;
addEventListener('click', (e) => {
  const link = e.target.closest?.('a[href]');
  if (hinweis || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || link?.href !== HUB || link.target) return;
  e.preventDefault();
  location.replace(HUB);
});

// ---------- Offline ----------
export async function allesOfflineLaden() {
  if (!('serviceWorker' in navigator)) return;
  (await navigator.serviceWorker.ready).active.postMessage('alles-laden');
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('./sw.js', import.meta.url)).then(() => alsApp && allesOfflineLaden()).catch(() => {});
}

// ---------- Bildschirm wach halten ----------
// Eine Runde läuft, solange jemand spielt. Zehn Minuten ohne Eingabe reichen auch, um im
// Mehrspieler auf langsame Mitspieler zu warten. Danach darf das Handy wieder schlafen.
const RUHE = 10 * 60 * 1000;
let sperre = null, holt = false, wachBis = 0, timer = 0;

export async function wachHalten() {
  wachBis = Date.now() + RUHE;
  if (!timer) timer = setTimeout(pruefen, RUHE);
  if (holt || document.hidden || !navigator.wakeLock || (sperre && !sperre.released)) return;
  holt = true;
  try { sperre = await navigator.wakeLock.request('screen'); } catch { /* z. B. Stromsparmodus */ }
  holt = false;
}
export function schlafenLassen() {
  clearTimeout(timer);
  timer = wachBis = 0;
  sperre?.release().catch(() => {});
  sperre = null;
}
function pruefen() {
  const rest = wachBis - Date.now();
  if (rest > 0) timer = setTimeout(pruefen, rest);
  else schlafenLassen();
}
if (!hinweis) {
  for (const art of ['pointerdown', 'pointermove', 'keydown']) addEventListener(art, wachHalten, { capture: true, passive: true });
  // Beim App-Wechsel nimmt das System die Sperre weg, danach neu holen.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && wachBis) wachHalten(); });
}

// ---------- Ton ----------
// iOS startet Ton nur nach einer Berührung und hält ihn nach Anruf oder App-Wechsel an.
// Darum merken wir uns jeden AudioContext und wecken ihn bei der nächsten Eingabe.
const klang = new Set();
for (const name of ['AudioContext', 'webkitAudioContext']) {
  const Original = window[name];
  if (Original) window[name] = class extends Original { constructor(...a) { super(...a); klang.add(this); } };
}
function tonWecken() {
  if (document.hidden) return;
  for (const ctx of klang) {
    if (ctx.state === 'closed') klang.delete(ctx);
    else if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
}
for (const art of ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'keydown']) addEventListener(art, tonWecken, { capture: true, passive: true });

// ---------- Installationshinweis ----------
const GESCHLOSSEN = 'om_app_hinweis_zu';
let zu = false;
try { zu = localStorage.getItem(GESCHLOSSEN) === '1'; } catch { /* privater Modus */ }

if (hinweis && !alsApp && !zu) {
  const knopf = hinweis.querySelector('[data-installieren]');
  const text = hinweis.querySelector('p');
  let frage = null;
  const zeigen = (an) => {
    hinweis.hidden = !an;
    document.body.classList.toggle('mit-hinweis', an);
  };

  // iPads geben sich als Mac aus, haben aber einen Touchscreen.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) {
    text.textContent = 'Tippe auf Teilen → Zum Home-Bildschirm';
    knopf.hidden = true;
    zeigen(true);
  }
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    frage = e;
    zeigen(true);
  });
  addEventListener('appinstalled', () => { zeigen(false); allesOfflineLaden(); });
  knopf.addEventListener('click', async () => {
    zeigen(false); // die Frage lässt sich nur einmal stellen
    await frage?.prompt();
    frage = null;
  });
  hinweis.querySelector('[data-schliessen]').addEventListener('click', () => {
    zeigen(false);
    try { localStorage.setItem(GESCHLOSSEN, '1'); } catch { /* kommt dann beim nächsten Besuch wieder */ }
  });
}
