// Tastatur, Maus und Touch. `axis()` liefert die Laufrichtung, alles andere kommt als Aktion.
const MOVE = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const KEYS = { KeyJ: 'slash', KeyK: 'lance', Space: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'parry', KeyQ: 'parry', Tab: 'lock', KeyF: 'lock' };
const MENU = { KeyR: 'restart', KeyM: 'mute', Escape: 'pause', KeyP: 'pause' };

export class Input {
  /** onAction(name) im Kampf und Menü, fighting() sagt, ob gerade gekämpft wird, onLook(dx, dy) bewegt die Kamera */
  constructor({ view, stick, buttons, onAction, fighting, onLook }) {
    this.held = new Set(); this.pad = { x: 0, y: 0 }; this.slashing = false;
    this.view = view; this.buttons = buttons;
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const on = fighting();
      if (on && (MOVE[e.code] || KEYS[e.code])) {
        e.preventDefault(); // Tab, Leertaste und Pfeile gehören im Kampf dem Spiel
        if (MOVE[e.code]) this.held.add(e.code);
        else if (!e.repeat) { if (e.code === 'KeyJ') this.slashing = true; onAction(KEYS[e.code]); }
      } else if (MENU[e.code] && !e.repeat) onAction(MENU[e.code]);
    });
    addEventListener('keyup', (e) => { this.held.delete(e.code); if (e.code === 'KeyJ') this.slashing = false; });
    addEventListener('blur', () => this.release());

    view.addEventListener('pointerdown', (e) => {
      if (!fighting()) return;
      if (e.pointerType === 'mouse') {
        e.preventDefault();
        if (e.button === 0) { this.slashing = true; onAction('slash'); }
        if (e.button === 2) onAction('lance');
      } else { this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; }
    });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && e.button === 0) this.slashing = false; if (this.drag?.id === e.pointerId) this.drag = null; });
    addEventListener('pointercancel', (e) => { if (this.drag?.id === e.pointerId) this.drag = null; });
    addEventListener('pointermove', (e) => {
      if (!fighting()) return;
      if (e.pointerType === 'mouse') onLook(e.movementX, e.movementY);
      else if (this.drag?.id === e.pointerId) { onLook((e.clientX - this.drag.x) * 1.8, (e.clientY - this.drag.y) * 1.8); this.drag.x = e.clientX; this.drag.y = e.clientY; }
    });
    addEventListener('contextmenu', (e) => { if (e.target === view || e.target.closest?.('.touchpad')) e.preventDefault(); });

    // Stick: die Mitte liegt dort, wo der Finger aufsetzt
    const knob = stick.querySelector('i'), base = stick.querySelector('b');
    let finger = null, cx = 0, cy = 0;
    const R = 46, place = (x, y) => { knob.style.transform = `translate(${x}px, ${y}px)`; };
    const drop = () => { finger = null; this.pad.x = this.pad.y = 0; place(0, 0); base.style.translate = ''; stick.classList.remove('on'); };
    stick.addEventListener('pointerdown', (e) => {
      if (finger !== null) return;
      e.preventDefault(); stick.setPointerCapture(e.pointerId); finger = e.pointerId; cx = e.clientX; cy = e.clientY;
      const r = base.getBoundingClientRect(); base.style.translate = `${cx - r.left - r.width / 2}px ${cy - r.top - r.height / 2}px`; stick.classList.add('on');
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== finger) return;
      let x = e.clientX - cx, y = e.clientY - cy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; }
      place(x, y); const k = l < 7 ? 0 : 1 / R; this.pad.x = x * k; this.pad.y = -y * k;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(t, (e) => { if (e.pointerId === finger) drop(); });
    this.dropStick = drop;

    for (const [name, el] of Object.entries(buttons)) {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); if (name === 'slash') this.slashing = true; onAction(name); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, () => { el.classList.remove('on'); if (name === 'slash') this.slashing = false; });
    }
  }
  release() { this.held.clear(); this.slashing = false; this.drag = null; this.dropStick(); for (const el of Object.values(this.buttons)) el.classList.remove('on'); }
  /** [rechts, vorn], höchstens Länge 1 */
  axis() {
    let x = this.pad.x, y = this.pad.y;
    for (const code of this.held) { x += MOVE[code][0]; y += MOVE[code][1]; }
    const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y];
  }
}
