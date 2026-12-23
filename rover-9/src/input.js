// Tastatur, Maus und Touch werden zu einem einzigen Eingabestand.
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyE: 'act', Enter: 'act', KeyJ: 'pulse', KeyK: 'emp', KeyL: 'frost', KeyQ: 'frost', KeyI: 'hammer', KeyR: 'hammer', Space: 'dash',
};
const AIM_FOR = 2600; // so lange zählt nach einer Mausbewegung der Mauszeiger als Blickrichtung

export function createInput({ canvas, stick, buttons, active, onTouch, onMenu, onMute, onNext, onCodex, spotAt }) {
  const held = new Set(), once = new Set();
  const mouse = { x: 0, y: 0, at: -1e9 };
  const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
  const clear = () => { held.clear(); once.clear(); joy.id = null; joy.x = joy.y = 0; stick.classList.remove('on'); for (const b of buttons) b.classList.remove('on'); };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) onMenu(); e.preventDefault(); return; }
    if (e.code === 'KeyM') { if (!e.repeat) onMute(); return; }
    if (e.code === 'KeyC') { if (!e.repeat) onCodex(); return; }
    const act = KEYS[e.code];
    if (!act) return;
    const mode = active();
    if (mode === 'talk') { if (['act', 'dash', 'pulse'].includes(act)) { e.preventDefault(); if (!e.repeat) onNext(); } return; }
    if (mode !== 'play') return;
    e.preventDefault();
    if (!e.repeat) once.add(act);
    held.add(act);
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', clear);

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { if (Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) > 2) Object.assign(mouse, { x: e.clientX, y: e.clientY, at: performance.now() }); return; }
    if (e.pointerId !== joy.id) return;
    // Der Stick wandert mit, wenn der Daumen weiter rutscht.
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const l = Math.hypot(dx, dy), R = 46;
    if (l > R) { joy.ox += dx * (1 - R / l); joy.oy += dy * (1 - R / l); dx *= R / l; dy *= R / l; place(); }
    joy.x = dx / R;
    joy.y = dy / R;
    stick.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const place = () => { stick.style.left = `${joy.ox}px`; stick.style.top = `${joy.oy}px`; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') {
      onTouch(true);
      if (active() !== 'play' || joy.id !== null) return;
      if (e.clientX > innerWidth * 0.6) { if (spotAt(e.clientX, e.clientY)) once.add('act'); return; }
      Object.assign(joy, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
      stick.firstElementChild.style.transform = '';
      stick.classList.add('on');
      place();
      return;
    }
    onTouch(false);
    if (active() !== 'play') return;
    Object.assign(mouse, { x: e.clientX, y: e.clientY, at: performance.now() });
    if (e.button === 0 && spotAt(e.clientX, e.clientY)) once.add('act');
    else if (e.button === 0) { once.add('pulse'); held.add('mouse'); } else if (e.button === 2) once.add('emp');
  });
  const up = (e) => {
    if (e.pointerType === 'mouse') { held.delete('mouse'); return; }
    if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; stick.classList.remove('on'); }
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);

  for (const b of buttons) {
    const act = b.dataset.act, off = () => { held.delete(act); b.classList.remove('on'); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); onTouch(e.pointerType !== 'mouse'); b.setPointerCapture(e.pointerId); once.add(act); held.add(act); b.classList.add('on'); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  return {
    clear,
    /** Stand für dieses Bild. Kurze Tipper gehen nicht verloren. */
    read(toWorld) {
      const on = (k) => held.has(k) || once.has(k), aiming = performance.now() - mouse.at < AIM_FOR || held.has('mouse');
      const state = {
        mx: (on('right') ? 1 : 0) - (on('left') ? 1 : 0) + joy.x, my: (on('down') ? 1 : 0) - (on('up') ? 1 : 0) + joy.y,
        pulse: on('pulse') || held.has('mouse'), emp: on('emp'), frost: on('frost'), hammer: on('hammer'), dash: once.has('dash'), act: once.has('act'),
        aim: aiming ? toWorld(mouse.x, mouse.y) : null,
      };
      once.clear();
      return state;
    },
  };
}
