// Tastatur und Touch. Tasten gehen nach ihrem Platz auf der Tastatur (code), damit Y und Z
// auf deutschen wie englischen Layouts beide links liegen.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', KeyY: 'left', KeyZ: 'left',
  ArrowRight: 'right', KeyD: 'right', KeyM: 'right', Slash: 'right',
  Space: 'plunger', ArrowDown: 'plunger', ArrowUp: 'nudge', KeyW: 'nudge',
  Escape: 'pause', KeyP: 'pause',
};

export function createInput({ active, flip, pull, nudge, pause, onTouch, plunger, nudgeButton }) {
  const held = { left: new Set(), right: new Set(), plunger: new Set() };
  const set = (what, source, on) => {
    const s = held[what], before = s.size > 0;
    on ? s.add(source) : s.delete(source);
    if (before === s.size > 0) return;
    if (what === 'plunger') pull(!before); else flip(what === 'left' ? -1 : 1, !before);
  };
  const clear = () => { for (const what in held) if (held[what].size) { held[what].clear(); what === 'plunger' ? pull(false) : flip(what === 'left' ? -1 : 1, false); } };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    const what = e.key === '/' ? 'right' : KEYS[e.code];
    if (!what) return;
    if (what === 'pause') { if (!e.repeat) pause(); return; }
    if (!active()) return;
    e.preventDefault(); // Leertaste und Pfeile scrollen nicht, „/“ öffnet keine Suche
    if (e.repeat) return;
    if (what === 'nudge') nudge(); else set(what, e.code, true);
  });
  addEventListener('keyup', (e) => { for (const what in held) if (held[what].has(e.code)) set(what, e.code, false); });
  addEventListener('blur', clear);

  // Linke Bildschirmhälfte linker Finger, rechte Hälfte rechter Finger
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') onTouch();
    if (!active() || e.target.closest('button, a') || e.button > 0) return;
    e.preventDefault();
    set(e.clientX < innerWidth / 2 ? 'left' : 'right', `p${e.pointerId}`, true);
  }, { passive: false });
  const up = (e) => { for (const what in held) if (held[what].has(`p${e.pointerId}`)) set(what, `p${e.pointerId}`, false); };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);

  plunger.addEventListener('pointerdown', (e) => { if (active()) { plunger.setPointerCapture(e.pointerId); set('plunger', `p${e.pointerId}`, true); } });
  nudgeButton.addEventListener('pointerdown', () => { if (active()) nudge(); });
  addEventListener('contextmenu', (e) => { if (active()) e.preventDefault(); });
  // iOS vergrößert sonst bei schnellem Doppeltippen
  addEventListener('touchend', (e) => { if (active() && !e.target.closest('button, a') && e.cancelable) e.preventDefault(); }, { passive: false });
  return { clear };
}
