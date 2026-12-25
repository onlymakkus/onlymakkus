/* Startmenü und Game Over im Obsidian-Glass-Stil, für alle Spiele mit Highscore-Liste.
 * Braucht leaderboard-widget.js (Daten) und steht in der Seite direkt danach:
 *
 *   <script src="leaderboard-widget.js"></script>
 *   <script src="om-overlay.js"></script>
 *
 *   const ui = OMOverlay.create({ game: 'flappy' });
 *   ui.show({ mode: 'start', title, subtitle, record, actions: [{ label: 'Spielen', primary: true, onClick }] });
 *   ui.show({ mode: 'over', title: 'Game Over', score, best, isRecord, save: { check }, actions });
 *   ui.hide();
 *
 * Optionen für create():
 *   game      id aus OMLeaderboard.games
 *   root      Weg zur Hauptseite, z. B. '../' aus einem Unterordner
 *   accent    Farbe des großen Knopfs
 *   mount     eigenes Elternelement statt eines Vollbild-Schleiers
 *   id        id der Karte
 *   onDismiss Klick neben die Karte
 *
 * Felder für show():
 *   mode      'start' | 'over' | 'pause'
 *   title, subtitle
 *   record    eigener Rekord (Badge im Startmenü)
 *   score, best, isRecord     die beiden Kästen im Game Over
 *   line      Satz unter „Game Over“; Platz 1 hat Vorrang, ohne Angabe kommt das nächste Ziel aus der Liste
 *   fallback  Satz, wenn es weder Platz 1 noch ein Ziel zu melden gibt
 *   medal     [Name, Farbe]
 *   save      { check: () => Fehlertext | '' }  Formular zum Eintragen, null = nicht eintragbar
 *   note      kurzer Hinweis
 *   extra     Elemente über den Knöpfen, after: Elemente unter Knöpfen und Liste
 *   actions   [{ label, primary, onClick, disabled, hidden }]
 *   hub       „Zurück zum Gaming-Hub“ (Standard: ja)
 *   list      Top 5 (Standard: ja)
 */
(() => {
'use strict';

const NUMBER = new Intl.NumberFormat('de-DE');
const fmt = (n) => NUMBER.format(Math.round(n));
const MEDALS = ['Gold', 'Silber', 'Bronze'];

const CSS = `
.om-veil{position:fixed;z-index:40;inset:0;display:grid;place-items:center;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:rgba(4,6,11,.56);animation:om-fade .3s}
.om-veil>.om-card{justify-self:center}
.om-veil[hidden],.om-card[hidden],.om-card [hidden]{display:none!important}
.om-card{box-sizing:border-box;margin:0}
:where(.om-card) *,:where(.om-card) *::before,:where(.om-card) *::after{box-sizing:border-box;margin:0;padding:0}
.om-card{--om-accent:#ffdf9e;--om-ink:#eef1f9;--om-muted:#a4adc1;--om-pad:22px;--om-display:'Big Shoulders Display','Arial Narrow',sans-serif;--om-mono:'IBM Plex Mono',ui-monospace,monospace;width:min(420px,100%);max-height:100%;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin;display:flex;flex-direction:column;gap:13px;padding:var(--om-pad);border-radius:22px;outline:none;color:var(--om-ink);font:400 14px/1.45 'Work Sans',system-ui,sans-serif;text-align:left;background:linear-gradient(160deg,rgba(176,196,255,.12),rgba(176,196,255,0) 40%),rgba(10,12,21,.9);border:1px solid rgba(196,212,255,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 24px 70px rgba(0,0,0,.55);-webkit-backdrop-filter:blur(18px) saturate(1.3);backdrop-filter:blur(18px) saturate(1.3);animation:om-lift .5s cubic-bezier(.23,1,.32,1)}
.om-card>*,.om-main>*,.om-side>*{flex:none}
.om-main,.om-side{display:contents}
.om-head{order:1;text-align:center}
.om-title{font:800 clamp(2.5rem,11vw,3.4rem)/.92 var(--om-display);text-transform:uppercase;letter-spacing:.01em;text-wrap:balance;background:linear-gradient(180deg,#fff 30%,color-mix(in srgb,var(--om-accent) 70%,#fff));-webkit-background-clip:text;background-clip:text;color:transparent}
.om-card .om-sub{margin-top:5px;color:var(--om-muted);text-wrap:balance}
.om-over .om-sub{color:var(--om-ink);font-weight:600;font-size:15px}
.om-sub:empty{display:none}
.om-card .om-medal{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:3px 11px 3px 5px;border-radius:999px;border:1px solid color-mix(in srgb,var(--m) 55%,transparent);background:color-mix(in srgb,var(--m) 14%,transparent);font-size:12px;font-weight:600}
.om-medal i{width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 34% 28%,#fff,var(--m) 55%);box-shadow:0 0 10px var(--m)}
.om-record{order:2;display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.om-chip{display:inline-flex;align-items:baseline;gap:7px;padding:5px 12px;border-radius:999px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);color:var(--om-muted);font-size:12px;white-space:nowrap}
.om-chip b{color:var(--om-ink);font:600 14px var(--om-mono);font-variant-numeric:tabular-nums}
.om-chip.om-gold{border-color:rgba(245,185,66,.45);background:rgba(245,185,66,.1)}
.om-chip.om-gold b{color:#f5b942}
.om-boxes{order:2;display:grid;grid-template-columns:1fr 1fr;gap:10px}
.om-box{display:flex;flex-direction:column;align-items:center;gap:2px;padding:11px 8px 12px;border-radius:14px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);min-width:0}
.om-box dt{font:500 10px var(--om-mono);letter-spacing:.14em;text-transform:uppercase;color:var(--om-muted)}
.om-box dd{font:800 clamp(1.9rem,9vw,2.6rem)/1 var(--om-display);font-variant-numeric:tabular-nums;max-width:100%;overflow-wrap:anywhere}
.om-new .om-box:first-child{border-color:rgba(245,185,66,.5);background:rgba(245,185,66,.09)}
.om-new .om-box:first-child dd{color:#f5b942}
.om-status{order:3;display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.om-status:empty{display:none}
.om-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;font:600 12px var(--om-mono);color:#6ee7b7;background:rgba(16,185,129,.13);border:1px solid rgba(52,211,153,.35);animation:om-pop .35s cubic-bezier(.23,1,.32,1)}
.om-pill.om-amber{color:#fcd34d;background:rgba(245,158,11,.14);border-color:rgba(245,185,66,.4)}
.om-form{order:4;display:flex;flex-wrap:wrap;gap:8px}
.om-form input{flex:1 1 130px;min-width:0;min-height:46px;padding:0 14px;border-radius:12px;border:1px solid rgba(196,212,255,.16);background:rgba(0,0,0,.32);color:var(--om-ink);font:500 16px 'Work Sans',system-ui,sans-serif;user-select:text;-webkit-user-select:text}
.om-form input:focus-visible{outline:2px solid var(--om-accent);outline-offset:1px}
.om-form input::placeholder{color:#7f8aa0}
.om-form .om-btn{flex:1 0 auto}
.om-form input:not([hidden])+.om-trap+.om-btn{flex-grow:0}
.om-form .om-trap{position:absolute;left:-9999px;width:1px;height:1px;min-height:0;opacity:0}
.om-msg{order:4;text-align:center;font-size:13px;color:var(--om-muted)}
.om-msg:empty{display:none}
.om-extra{order:5;display:flex;flex-direction:column;gap:10px}
.om-extra:empty,.om-after:empty{display:none}
.om-actions{order:7;display:flex;flex-direction:column;gap:8px}
.om-over .om-actions,.om-pause .om-actions{order:6}
.om-start .om-actions{position:sticky;bottom:calc(var(--om-pad) * -1);z-index:1;margin:-6px 0;padding:6px 0;background:linear-gradient(rgba(10,12,21,0),rgba(10,12,21,.96) 6px)}
.om-btn{display:grid;place-items:center;min-height:46px;padding:0 18px;border-radius:12px;border:1px solid rgba(196,212,255,.16);background:rgba(190,210,255,.08);color:var(--om-ink);font:600 15px 'Work Sans',system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer;transition:background .18s,filter .18s,transform .18s}
.om-btn:hover{background:rgba(190,210,255,.16)}
.om-btn:active{transform:scale(.975)}
.om-btn:disabled{opacity:.55;cursor:default;transform:none}
.om-btn:focus-visible,.om-card a:focus-visible{outline:2px solid var(--om-accent);outline-offset:2px}
.om-btn.om-primary{min-height:52px;border-color:transparent;background:var(--om-accent);color:#0a0f1c;font-size:17px;font-weight:700;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 8px 24px -8px var(--om-accent)}
.om-btn.om-primary:hover{filter:brightness(1.1)}
.om-board{order:6;display:flex;flex-direction:column;gap:6px}
.om-over .om-board,.om-pause .om-board{order:7}
.om-board-head{display:flex;justify-content:space-between;gap:10px;padding:0 2px;font:500 10px var(--om-mono);letter-spacing:.14em;text-transform:uppercase;color:var(--om-muted)}
.om-list{list-style:none;display:flex;flex-direction:column;gap:5px}
.om-row{display:grid;grid-template-columns:24px minmax(0,1fr) auto;align-items:center;gap:10px;min-height:38px;padding:6px 12px 6px 8px;border-radius:11px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);font-variant-numeric:tabular-nums}
.om-rank{display:grid;place-items:center;width:24px;height:24px;border-radius:8px;font:600 12px var(--om-mono);color:#c9ced9;background:rgba(226,232,240,.08)}
.om-row:nth-child(-n+3) .om-rank{color:#10131c;background:linear-gradient(150deg,color-mix(in srgb,var(--m) 65%,#fff),var(--m) 55%,color-mix(in srgb,var(--m) 75%,#000))}
.om-row:nth-child(1){--m:#f5b942;border-color:rgba(245,185,66,.45);background:linear-gradient(90deg,rgba(245,185,66,.14),rgba(255,255,255,.035) 60%);box-shadow:0 0 18px -8px rgba(245,185,66,.8)}
.om-row:nth-child(2){--m:#cbd5e1}
.om-row:nth-child(3){--m:#d98254}
.om-who{display:flex;align-items:center;gap:7px;min-width:0}
.om-who span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.om-tag{flex:none;padding:3px 5px;border-radius:5px;font:600 9px/1 var(--om-mono);letter-spacing:.08em;background:rgba(255,255,255,.12);color:var(--om-ink)}
.om-score{font:600 14px var(--om-mono)}
.om-row.om-mine{border-color:color-mix(in srgb,var(--om-accent) 60%,transparent)}
.om-row.om-now{border-color:var(--om-accent);box-shadow:0 0 18px -6px var(--om-accent)}
.om-now .om-tag{background:var(--om-accent);color:#0a0f1c}
.om-empty{padding:12px;border-radius:11px;text-align:center;color:var(--om-muted);border:1px dashed rgba(255,255,255,.1)}
.om-after{order:8;display:flex;flex-direction:column;gap:12px}
.om-legal{order:9;display:flex;justify-content:center;gap:10px;padding-top:11px;border-top:1px solid rgba(255,255,255,.07);font-size:12px}
.om-legal a{display:inline-block;padding:13px 6px;margin:-7px 0;color:var(--om-muted);text-underline-offset:3px}
.om-legal a:hover{color:var(--om-ink)}
@keyframes om-fade{from{opacity:0}}
@keyframes om-lift{from{transform:translateY(20px)}}
@keyframes om-pop{from{transform:scale(.6);opacity:0}}
@media (max-height:760px){
.om-card{--om-pad:16px;gap:10px}
.om-title{font-size:2.4rem}
.om-row{min-height:32px;padding-top:3px;padding-bottom:3px}
.om-rank{width:22px;height:22px}
.om-list{gap:4px}
.om-btn{min-height:44px}
.om-btn.om-primary{min-height:46px}
.om-box{padding:7px 8px 8px}
}
@media (max-height:520px) and (min-width:640px){
.om-card{width:min(760px,100%);flex-direction:row;align-items:flex-start;gap:18px}
.om-main,.om-side{display:flex;flex-direction:column;gap:10px;flex:1 1 0;min-width:0}
}
@media (prefers-reduced-motion:reduce){.om-veil,.om-card,.om-card *{animation:none!important;transition:none!important}}
`;

function style() {
  if (document.getElementById('om-overlay-css')) return;
  const node = document.createElement('style');
  node.id = 'om-overlay-css';
  node.textContent = CSS;
  // Hinter die Stile der Seite, damit allgemeine Regeln dort die Karte nicht verbiegen
  document.head.append(node);
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const store = (key) => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };

/** Das nächste Ziel auf dem Treppchen, falls das Spiel keinen eigenen Satz mitbringt. */
function nextGoal(score, rows) {
  // Von Platz 3 nach oben: der erste Eintrag, den man noch nicht überholt hat
  for (let i = Math.min(rows.length, 3) - 1; i >= 0; i--) {
    if (rows[i].score < score) continue;
    if (i < 2 && rows.length < 3) break;
    const gap = rows[i].score - score + 1; // Gleichstand reicht nicht
    return `Noch ${fmt(gap)} ${gap === 1 ? 'Punkt' : 'Punkte'} bis ${MEDALS[i]}`;
  }
  return 'Platz auf dem Treppchen ist drin!';
}

function create({ game, root = '', accent, mount, id, onDismiss } = {}) {
  style();
  const board = () => window.OMLeaderboard;
  const info = board()?.games.find((g) => g.id === game) ?? { id: game, label: '', nameKey: `om_${game}_name` };

  const card = el('section', 'om-card');
  card.tabIndex = -1;
  card.setAttribute('role', 'dialog');
  if (id) card.id = id;
  if (accent) card.style.setProperty('--om-accent', accent);

  const main = el('div', 'om-main'), side = el('div', 'om-side');
  const head = el('header', 'om-head'), title = el('h2', 'om-title'), sub = el('p', 'om-sub'), medal = el('span', 'om-medal');
  head.append(title, sub, medal);
  title.id = `om-title-${id || game}`;
  card.setAttribute('aria-labelledby', title.id);
  sub.setAttribute('role', 'status');

  const chips = el('div', 'om-record');
  const boxes = el('dl', 'om-boxes');
  const [scoreValue, bestValue] = ['Punkte', 'Rekord'].map((label) => {
    const box = el('div', 'om-box'), value = el('dd');
    box.append(el('dt', '', label), value);
    boxes.append(box);
    return value;
  });
  const status = el('div', 'om-status');
  status.setAttribute('role', 'status');

  const form = el('form', 'om-form'), input = el('input'), trap = el('input', 'om-trap'), send = el('button', 'om-btn');
  Object.assign(input, { name: 'name', maxLength: 20, placeholder: 'Dein Name', autocomplete: 'nickname', spellcheck: false, enterKeyHint: 'done' });
  input.setAttribute('aria-label', 'Name für die Bestenliste');
  input.setAttribute('autocorrect', 'off');
  Object.assign(trap, { name: 'website', tabIndex: -1, autocomplete: 'off' });
  trap.setAttribute('aria-hidden', 'true');
  send.type = 'submit';
  form.append(input, trap, send);
  const msg = el('p', 'om-msg');
  msg.setAttribute('role', 'status');

  const extra = el('div', 'om-extra'), actions = el('div', 'om-actions'), after = el('div', 'om-after');
  const list = el('section', 'om-board'), listHead = el('div', 'om-board-head'), listBody = el('div');
  const listNote = el('span', '', info.label);
  listHead.append(el('span', '', 'Top 5'), listNote);
  list.append(listHead, listBody);
  list.setAttribute('aria-label', `Bestenliste ${info.label}`);

  const hub = el('a', 'om-btn', 'Zurück zum Gaming-Hub');
  hub.href = `${root}gaming.html`;
  hub.addEventListener('click', (e) => {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    location.replace(hub.href);
  });
  const legal = el('nav', 'om-legal');
  const links = [['impressum.html', 'Impressum'], ['datenschutz.html', 'Datenschutz']].map(([href, label]) => {
    const a = el('a', '', label);
    a.href = root + href;
    return a;
  });
  legal.append(links[0], el('span', '', '·'), links[1]);

  main.append(head, chips, boxes, status, form, msg, extra, actions);
  side.append(list, after, legal);
  card.append(main, side);

  let veil = null;
  if (mount) mount.append(card);
  else {
    veil = el('div', 'om-veil');
    veil.hidden = true;
    veil.append(card);
    veil.addEventListener('click', (e) => { if (e.target === veil) onDismiss?.(); });
    document.body.append(veil);
  }
  const shell = veil ?? card;

  let view = {}, turn = 0, rows = null, saved = false;

  const pill = (text, amber) => status.append(el('span', `om-pill${amber ? ' om-amber' : ''}`, text));
  const chip = (label, value, gold) => {
    const node = el('span', `om-chip${gold ? ' om-gold' : ''}`);
    node.append(label, el('b', '', fmt(value)));
    return node;
  };

  /** Der Satz unter „Game Over“ */
  function headline() {
    if (view.mode !== 'over') return;
    const { score, save, line = '', fallback = '' } = view;
    const ranked = save && rows && !rows.offline && score > 0;
    if (!ranked) { sub.textContent = line || fallback; return; }
    const top = rows[0];
    if (!top || score > top.score || (saved && top.me && top.score === score)) {
      sub.textContent = saved ? '🎉 Neuer Platz 1!' : '🎉 Das reicht für Platz 1!';
      return;
    }
    const own = saved ? rows.findIndex((r) => r.me && r.score === score) : -1;
    sub.textContent = own >= 0 && own < 3 ? `🎉 Platz ${own + 1}!` : line || nextGoal(score, rows);
  }

  function chipsNow() {
    chips.replaceChildren();
    if (view.mode !== 'start') return;
    if (view.record > 0) chips.append(chip('Dein Rekord', view.record));
    else chips.append(el('span', 'om-chip', 'Noch kein eigener Rekord'));
    if (rows?.[0]) chips.append(chip('Platz 1', rows[0].score, true));
  }

  function drawList() {
    if (!rows.length) return listBody.replaceChildren(el('p', 'om-empty', 'Noch kein Eintrag. Hol dir Platz 1!'));
    const ol = el('ol', 'om-list');
    let marked = false;
    rows.forEach((r, i) => {
      const now = saved && !marked && r.me && r.score === view.score;
      marked ||= now;
      const li = el('li', `om-row${r.me ? ' om-mine' : ''}${now ? ' om-now' : ''}`), who = el('span', 'om-who');
      who.append(el('span', '', r.name));
      if (now || r.me) who.append(el('b', 'om-tag', now ? 'NEU' : 'DU'));
      li.append(el('span', 'om-rank', String(i + 1)), who, el('span', 'om-score', fmt(r.score)));
      ol.append(li);
    });
    listBody.replaceChildren(ol);
  }

  async function refresh() {
    if (view.list === false) return;
    const mine = turn;
    let fresh;
    try { fresh = await board().top(game, { limit: 5 }); } catch {
      if (mine === turn && !rows) listBody.replaceChildren(el('p', 'om-empty', 'Die Bestenliste ist gerade nicht erreichbar.'));
      return;
    }
    if (mine !== turn) return;
    rows = fresh;
    listNote.textContent = rows.offline ? `${info.label} · offline` : info.label;
    drawList();
    chipsNow();
    headline();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mine = turn, { score, save } = view, profile = board()?.profile(), name = input.value.trim();
    if (!save) return;
    if (trap.value) { form.hidden = true; return pill('✓ Eingetragen'); } // nur Bots füllen dieses Feld
    if (!profile && !name) { input.focus(); msg.textContent = 'Trag erst einen Namen ein.'; return; }
    const refused = !board() || save.check?.();
    if (refused) { msg.textContent = typeof refused === 'string' ? refused : 'Die Bestenliste ist gerade nicht erreichbar.'; return; }
    send.disabled = true;
    msg.textContent = '';
    try {
      const { rank, newPersonalBest, offline } = await board().submitScore(game, name, score);
      if (mine !== turn) return;
      saved = !offline;
      form.hidden = true;
      if (offline) {
        pill('✓ Gespeichert', true);
        msg.textContent = 'Offline gespeichert. Wird später übertragen.';
      } else {
        pill(rank ? `✓ Eingetragen · Platz ${rank}` : '✓ Eingetragen');
        if (newPersonalBest && !view.isRecord) pill('★ Neuer Rekord', true);
      }
      await refresh();
      save.done?.();
    } catch {
      if (mine !== turn) return;
      msg.textContent = 'Das hat nicht geklappt. Versuch es gleich noch mal.';
      send.disabled = false;
    }
  });

  function show(next) {
    const same = !shell.hidden && view.mode === next.mode && view.score === next.score && next.mode === 'over';
    view = next;
    const over = view.mode === 'over';
    card.classList.toggle('om-start', view.mode === 'start');
    card.classList.toggle('om-over', over);
    card.classList.toggle('om-pause', view.mode === 'pause');
    card.classList.toggle('om-new', over && !!view.isRecord);
    title.textContent = view.title ?? '';
    sub.textContent = (over ? view.line || view.fallback : view.subtitle) ?? '';
    medal.hidden = !view.medal;
    if (view.medal) {
      medal.style.setProperty('--m', view.medal[1]);
      medal.replaceChildren(el('i'), view.medal[0]);
    }
    boxes.hidden = !over;
    if (over) {
      scoreValue.textContent = fmt(view.score);
      bestValue.textContent = fmt(Math.max(view.best || 0, view.score));
    }
    extra.replaceChildren(...(view.extra ?? []).filter(Boolean));
    after.replaceChildren(...(view.after ?? []).filter(Boolean));
    actions.replaceChildren(...(view.actions ?? []).filter((a) => !a.hidden).map((a) => {
      const button = el('button', `om-btn${a.primary ? ' om-primary' : ''}`, a.label);
      button.type = 'button';
      button.disabled = !!a.disabled;
      if (a.primary) button.dataset.first = '';
      button.addEventListener('click', a.onClick);
      return button;
    }));
    if (view.hub !== false) actions.append(hub);

    // Neues Zeichnen derselben Runde (z. B. im Duell) lässt Formular und Status stehen.
    if (!same) {
      turn++;
      saved = false;
      rows = null;
      status.replaceChildren();
      msg.textContent = view.note ?? '';
      if (over && view.isRecord) pill('★ Neuer Rekord', true);
      form.hidden = !over || !view.save || !(view.score > 0);
      if (!form.hidden) {
        const profile = board()?.profile();
        input.hidden = !!profile;
        input.value = store(info.nameKey);
        trap.value = '';
        send.textContent = profile ? `Als ${profile.name} eintragen` : 'Eintragen';
        send.disabled = false;
      }
    }
    list.hidden = view.list === false;
    if (!rows) listBody.replaceChildren(el('p', 'om-empty', 'Lädt …'));
    chipsNow();
    headline();
    const opening = shell.hidden;
    shell.hidden = false;
    if (!same) {
      card.scrollTop = 0;
      refresh();
    }
    // Fokus auf die Karte, nicht auf einen Knopf: Eine noch gedrückte Taste soll nichts wegklicken.
    if (opening && view.focus !== false) card.focus({ preventScroll: true });
  }

  return {
    show,
    hide() { shell.hidden = true; },
    refresh,
    card,
    get open() { return !shell.hidden; },
  };
}

window.OMOverlay = { create };
})();
