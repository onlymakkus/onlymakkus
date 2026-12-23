// Tastatur, Maus und Touch. state enthält immer die aktuelle Richtung (-1..1).
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const RADIUS = 52;

export function createInput({ surface, sticks, active, onKey }) {
  const state = { x: 0, y: 0, aimX: 0, aimY: 0, emp: false, manual: false };
  const down = new Set(), touches = new Map();

  const steer = () => {
    if ([...touches.values()].some((t) => t.kind === 'move')) return;
    let x = 0, y = 0;
    for (const k of down) { x += MOVE[k][0]; y += MOVE[k][1]; }
    state.x = Math.sign(x); state.y = Math.sign(y);
  };
  const release = () => {
    down.clear();
    for (const t of touches.values()) t.el.classList.remove('on');
    touches.clear();
    state.x = state.y = 0;
  };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (active() && MOVE[e.code]) { down.add(e.code); steer(); e.preventDefault(); return; }
    if (!e.repeat) onKey(e);
  });
  addEventListener('keyup', (e) => { if (down.delete(e.code)) steer(); });
  addEventListener('blur', release);

  addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId);
    if (t) {
      let dx = e.clientX - t.x, dy = e.clientY - t.y;
      const d = Math.hypot(dx, dy), k = d > RADIUS ? RADIUS / d : 1;
      dx *= k; dy *= k;
      t.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      if (t.kind === 'move') { state.x = d > 7 ? dx / RADIUS : 0; state.y = d > 7 ? dy / RADIUS : 0; }
      else if (d > 7) { state.aimX = dx / (d * k); state.aimY = dy / (d * k); }
    } else if (e.pointerType === 'mouse' && state.manual) {
      const dx = e.clientX - innerWidth / 2, dy = e.clientY - innerHeight / 2, d = Math.hypot(dx, dy);
      if (d > 6) { state.aimX = dx / d; state.aimY = dy / d; }
    }
  });
  surface.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !active()) return;
    e.preventDefault();
    const taken = [...touches.values()].map((t) => t.kind);
    // Mit Auto-Ziel steuert jeder Finger an jeder Stelle, sonst zielt die rechte Hälfte.
    const kind = state.manual && e.clientX > innerWidth / 2 ? 'aim' : 'move';
    if (taken.includes(kind)) return;
    const el = sticks[kind];
    el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px`;
    el.firstElementChild.style.transform = '';
    el.classList.add('on');
    touches.set(e.pointerId, { kind, el, knob: el.firstElementChild, x: e.clientX, y: e.clientY });
  });
  const up = (e) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    t.el.classList.remove('on');
    touches.delete(e.pointerId);
    if (t.kind === 'move') { state.x = state.y = 0; steer(); }
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  return { state, release };
}
