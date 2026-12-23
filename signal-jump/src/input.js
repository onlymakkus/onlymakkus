// Tastatur, Maus und Touch. read() liefert die Laufrichtung relativ zur Kamera, Sprung und Dash werden gemerkt,
// bis die Physik sie abholt. So geht auch bei niedriger Bildrate kein Tastendruck verloren.
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyQ: 'turnL', KeyE: 'turnR',
};
const ACTIONS = { KeyR: 'restart', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyN: 'next' };

export class Input {
  /** running() sagt, ob gerade gelaufen wird. onAction bekommt restart, pause, mute, next. */
  constructor({ canvas, stick, jump, dash, running, onAction, onLock }) {
    this.held = new Set(); this.hop = this.burst = false;
    this.mouse = 1; this.look = { x: 0, y: 0 }; this.stick = { x: 0, y: 0 }; this.finger = false;
    this.canvas = canvas; this.locked = false;

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const name = KEYS[e.code];
      if (name) {
        if (!running()) return; // in Menüs bedienen Leertaste und Pfeile die Knöpfe
        e.preventDefault();
        if (e.repeat) return;
        this.held.add(e.code);
        if (name === 'jump') this.hop = true;
        if (name === 'dash') this.burst = true;
      } else if (!e.repeat && ACTIONS[e.code]) onAction(ACTIONS[e.code]);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.release());

    // Maus: beim Laufen gefangen. Klappt das nicht, dreht Ziehen die Kamera.
    let drag = false;
    canvas.addEventListener('mousedown', (e) => {
      if (!running() || e.button !== 0) return;
      if (this.locked) this.burst = true; else { drag = true; this.lock(); }
    });
    addEventListener('mouseup', () => { drag = false; });
    addEventListener('mousemove', (e) => { if (this.locked || drag) { this.look.x += e.movementX * 0.0024 * this.mouse; this.look.y += e.movementY * 0.0019 * this.mouse; } });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; onLock(this.locked); });
    document.addEventListener('pointerlockerror', () => { this.locked = false; });

    // Touch: links Steuerknüppel, rechts wischen dreht die Kamera
    const knob = stick.firstElementChild, swipes = new Map();
    let thumb = null;
    const aim = (e) => {
      const r = stick.getBoundingClientRect(), k = r.width / 2;
      let x = (e.clientX - r.left - k) / (k * 0.72), y = (e.clientY - r.top - k) / (k * 0.72);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.stick = l < 0.18 ? { x: 0, y: 0 } : { x, y };
      knob.style.transform = `translate(${x * k * 0.55}px, ${y * k * 0.55}px)`;
    };
    this.center = () => { thumb = null; this.stick = { x: 0, y: 0 }; knob.style.transform = ''; };
    stick.addEventListener('pointerdown', (e) => { e.preventDefault(); stick.setPointerCapture(e.pointerId); thumb = e.pointerId; aim(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === thumb) aim(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(t, (e) => { if (e.pointerId === thumb) this.center(); });
    this.buttons = [jump, dash];
    const press = (el, down, up) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); down(); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, () => { el.classList.remove('on'); up?.(); });
    };
    press(jump, () => { this.hop = this.finger = true; }, () => { this.finger = false; });
    press(dash, () => { this.burst = true; });
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') swipes.set(e.pointerId, [e.clientX, e.clientY]); });
    canvas.addEventListener('pointermove', (e) => {
      const p = swipes.get(e.pointerId); if (!p) return;
      this.look.x += (e.clientX - p[0]) * 0.006; this.look.y += (e.clientY - p[1]) * 0.004; p[0] = e.clientX; p[1] = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => swipes.delete(e.pointerId));
    addEventListener('contextmenu', (e) => { if (running()) e.preventDefault(); });
  }

  lock() { if (matchMedia('(pointer: fine)').matches) try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* dann eben mit Ziehen */ } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  release() { this.held.clear(); this.hop = this.burst = this.finger = false; this.look.x = this.look.y = 0; this.center(); for (const b of this.buttons) b.classList.remove('on'); }

  on(name) { for (const code of this.held) if (KEYS[code] === name) return true; return false; }
  get turning() { return (this.on('turnL') ? 1 : 0) - (this.on('turnR') ? 1 : 0); }
  get jumping() { return this.finger || this.on('jump'); }
  /** x nach rechts, y nach vorn */
  get move() {
    let x = (this.on('right') ? 1 : 0) - (this.on('left') ? 1 : 0) + this.stick.x, y = (this.on('up') ? 1 : 0) - (this.on('down') ? 1 : 0) - this.stick.y;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  takeLook() { const { x, y } = this.look; this.look.x = this.look.y = 0; return { x, y }; }
}
