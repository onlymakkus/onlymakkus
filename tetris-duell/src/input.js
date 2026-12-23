// Tastatur und Touch werden zu Aktionen. Wiederholung beim Halten (DAS/ARR)
// macht das Spiel selbst, die Tastenwiederholung des Systems wird ignoriert.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'soft', KeyS: 'soft',
  ArrowUp: 'cw', KeyW: 'cw', KeyX: 'cw',
  KeyZ: 'ccw', KeyY: 'ccw',
  Space: 'hard',
  KeyC: 'hold', ShiftLeft: 'hold', ShiftRight: 'hold',
  Escape: 'pause', KeyP: 'pause',
  KeyM: 'mute',
};

export function bindInput({ active, press, release, clear, menu }) {
  const down = new Map(); // Quelle (Taste/Finger) → Aktion

  const start = (id, action) => {
    if (down.has(id)) return;
    // Zwei Tasten für dieselbe Aktion: erst neu auslösen, wenn beide frei waren
    const held = [...down.values()].includes(action);
    down.set(id, action);
    if (!held || action === 'cw' || action === 'ccw') press(action);
  };
  const stop = (id) => {
    const action = down.get(id);
    if (!action) return;
    down.delete(id);
    if (![...down.values()].includes(action)) release(action);
  };
  const reset = () => { down.clear(); clear(); document.querySelectorAll('.pad .on').forEach((b) => b.classList.remove('on')); };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    const action = KEYS[e.code];
    if (!action) return;
    if (action === 'pause' || action === 'mute') {
      if (!e.repeat) menu(action);
      return;
    }
    if (!active()) return;
    e.preventDefault();
    if (!e.repeat) start(e.code, action);
  });
  addEventListener('keyup', (e) => stop(e.code));
  addEventListener('blur', reset);

  const pad = document.querySelector('.pad');
  const over = (e) => pad.contains(document.elementFromPoint(e.clientX, e.clientY)) && document.elementFromPoint(e.clientX, e.clientY).closest('[data-act]');
  const off = (id) => {
    document.querySelector(`.pad [data-finger="${id}"]`)?.classList.remove('on');
    document.querySelector(`.pad [data-finger="${id}"]`)?.removeAttribute('data-finger');
    stop(id);
  };
  const on = (e, b) => {
    off(e.pointerId);
    if (!b || !active()) return;
    b.classList.add('on');
    b.dataset.finger = e.pointerId;
    start(e.pointerId, b.dataset.act);
  };
  pad.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.preventDefault();
    b.releasePointerCapture?.(e.pointerId);
    on(e, b);
  });
  // Der Daumen darf von „links“ nach „rechts“ rutschen, ohne abzusetzen.
  addEventListener('pointermove', (e) => {
    const now = down.get(e.pointerId);
    if (now !== 'left' && now !== 'right' && now !== 'soft') return;
    const b = over(e);
    if (b && b.dataset.act !== now && ['left', 'right', 'soft'].includes(b.dataset.act)) on(e, b);
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => off(e.pointerId));
  pad.addEventListener('contextmenu', (e) => e.preventDefault());

  return { reset };
}
