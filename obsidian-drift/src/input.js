// Tastatur und Touch. `state` ist das, was die Physik liest.
const KEYS = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift',
};

export class Input {
  constructor({ zone, buttons, onAction }) {
    this.held = new Set();
    this.touch = { steer: 0, drift: false, gas: false };
    this.autoGas = false;
    this.state = { steer: 0, gas: false, brake: false, drift: false };

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const name = KEYS[e.code];
      if (name) {
        // In Menüs bedienen Leertaste und Pfeile die Knöpfe, erst im Rennen den Gleiter
        if (onAction('driving')) e.preventDefault();
        this.held.add(e.code);
      } else if (!e.repeat) {
        const action = { KeyR: 'restart', KeyP: 'pause', Escape: 'pause', KeyM: 'mute' }[e.code];
        if (action) onAction(action);
      }
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.release());

    // Lenkfläche: ein Finger darf zwischen links und rechts rutschen, ohne abzusetzen
    const fingers = new Map();
    const [left, right] = zone.children;
    const aim = (e) => {
      const r = zone.getBoundingClientRect();
      fingers.set(e.pointerId, e.clientX < r.left + r.width / 2 ? -1 : 1);
      apply();
    };
    const apply = () => {
      const last = [...fingers.values()].at(-1) ?? 0;
      this.touch.steer = last;
      left.classList.toggle('on', last < 0); right.classList.toggle('on', last > 0);
    };
    const drop = (e) => { fingers.delete(e.pointerId); apply(); };
    zone.addEventListener('pointerdown', (e) => { e.preventDefault(); zone.setPointerCapture(e.pointerId); aim(e); });
    zone.addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) aim(e); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(type, drop);
    this.clearZone = () => { fingers.clear(); apply(); };

    this.buttons = buttons;
    for (const [name, el] of Object.entries(buttons)) {
      const set = (on) => { this.touch[name] = on; el.classList.toggle('on', on); };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); set(true); });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, () => set(false));
    }
    addEventListener('contextmenu', (e) => { if (e.target.closest?.('.touchpad')) e.preventDefault(); });
  }

  release() {
    this.held.clear(); this.clearZone();
    for (const [name, el] of Object.entries(this.buttons)) { this.touch[name] = false; el.classList.remove('on'); }
  }

  read() {
    const on = (name) => { for (const code of this.held) if (KEYS[code] === name) return true; return false; };
    const s = this.state;
    s.steer = Math.max(-1, Math.min(1, (on('right') ? 1 : 0) - (on('left') ? 1 : 0) + this.touch.steer));
    s.brake = on('brake');
    s.gas = !s.brake && (this.autoGas || on('gas') || this.touch.gas);
    s.drift = on('drift') || this.touch.drift;
    return s;
  }
}
