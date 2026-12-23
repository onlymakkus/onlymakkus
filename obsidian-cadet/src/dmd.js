// Punktmatrix-Anzeige wie im echten Flipper: 128 × 32 Leuchtpunkte, eigene 5×7-Schrift.
// Gezeichnet wird nur, wenn sich das Bild wirklich ändert.
const COLS = 128, ROWS = 32;
const FONT = {};
// Je Zeichen fünf Spalten, Bit 0 ist die oberste Zeile
const DATA = `0 3E5149453E 1 00427F4000 2 7249494946 3 2141494D33 4 1814127F10 5 2745454539 6 3C4A494931 7 4121110907 8 3649494936 9 464949291E
A 7C1211127C B 7F49494936 C 3E41414122 D 7F4141413E E 7F49494941 F 7F09090901 G 3E41415173 H 7F0808087F I 00417F4100 J 2040413F01 K 7F08142241 L 7F40404040
M 7F021C027F N 7F0408107F O 3E4141413E P 7F09090906 Q 3E4151215E R 7F09192946 S 2649494932 T 03017F0103 U 3F4040403F V 1F2040201F W 3F4038403F X 6314081463 Y 0304780403 Z 6159494D43
Ä 7914121479 Ö 3D4242423D Ü 3D4040403D . 0000606000 , 0050300000 ! 00005F0000 - 0808080808 / 2010080402 : 0036360000 × 2214081422 + 08083E0808 ? 0201590906 ß 007E090936`;
DATA.split(/\s+/).forEach((v, i, all) => { if (i % 2 === 0) FONT[v] = all[i + 1].match(/../g).map((h) => parseInt(h, 16)); });
const cols = (c) => FONT[c] || (c === '.' ? FONT['.'] : [0, 0, 0]);
/** Punkt als Tausendertrenner braucht nur zwei Spalten. */
const glyph = (c) => (c === '.' ? [0x60, 0x60] : c === 'I' ? [0x41, 0x7f, 0x41] : cols(c));
export const width = (text, k = 1) => [...text].reduce((w, c) => w + (glyph(c).length + 1) * k, -k);

export class Dmd {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.bits = new Uint8Array(COLS * ROWS);
    this.key = '';
    this.message = null;
    this.queue = [];
    this.time = 0;
    this.state = { score: '0', idle: '', foot: ['', '', ''] };
    this.resize();
  }

  resize() {
    const box = this.canvas.parentElement, pad = parseFloat(getComputedStyle(box).paddingLeft) * 2, w = box.clientWidth - pad;
    if (!w) return;
    // Ganze Bildpunkte je Leuchtpunkt, sonst flimmert das Raster
    const ratio = devicePixelRatio || 1;
    this.dot = Math.max(1, Math.floor(w * ratio / COLS));
    this.canvas.style.width = `${this.dot * COLS / ratio}px`;
    this.canvas.width = this.dot * COLS;
    this.canvas.height = this.dot * ROWS;
    this.key = '';
    this.draw();
  }

  /** `strong` verdrängt, was gerade läuft. Ohne `strong` stellt sich die Nachricht hinten an. */
  say(text, { strong = false, time = 1.7, blink = false } = {}) {
    const m = { text: text.toUpperCase(), time, blink, t: 0 };
    if (strong) { this.queue.length = 0; this.message = m; } else if (!this.message) this.message = m; else if (this.queue.length < 3) this.queue.push(m);
  }
  clear() { this.message = null; this.queue.length = 0; }

  update(dt) {
    this.time += dt;
    const m = this.message;
    if (m) {
      m.t += dt;
      const extra = Math.max(0, width(m.text) - COLS) / 45;
      if (m.t > m.time + extra) this.message = this.queue.shift() || null;
    }
    this.draw();
  }

  put(text, x, y, k = 1) {
    for (const c of text) {
      const g = glyph(c);
      g.forEach((col, i) => {
        for (let r = 0; r < 7; r++) if (col >> r & 1) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
          const px = x + i * k + a, py = y + r * k + b;
          if (px >= 0 && px < COLS && py < ROWS) this.bits[py * COLS + px] = 1;
        }
      });
      x += (g.length + 1) * k;
    }
  }
  line(text, y, t) {
    const w = width(text);
    // Zu lange Texte laufen durch, nach kurzem Halt am Anfang
    const x = w <= COLS ? Math.floor((COLS - w) / 2) : -Math.floor(Math.max(0, Math.min(w - COLS, (t - 0.7) * 45)));
    this.put(text, x, y);
    return x;
  }

  draw() {
    const { score, idle, foot } = this.state, m = this.message;
    const span = Math.max(0, width(idle) - COLS) / 45 + 2.4;
    const t = m ? m.t : this.time % span, text = m ? m.text : idle, dark = m?.blink && Math.floor(m.t * 5) % 2 === 1;
    const step = width(text) > COLS ? Math.floor(t * 45) : 0;
    const key = `${score}|${text}|${dark}|${step}|${foot.join('|')}`;
    if (key === this.key || !this.dot) return;
    this.key = key;
    this.bits.fill(0);
    const k = width(score, 2) <= COLS ? 2 : 1;
    this.put(score, Math.floor((COLS - width(score, k)) / 2), k === 2 ? 0 : 4, k);
    if (!dark) this.line(text, 16, t);
    this.put(foot[0], 0, 25);
    this.put(foot[1], Math.floor((COLS - width(foot[1])) / 2), 25);
    this.put(foot[2], COLS - width(foot[2]), 25);
    const { ctx, dot: d, bits } = this, r = Math.max(1, Math.round(d * 0.82));
    ctx.fillStyle = '#080503';
    ctx.fillRect(0, 0, d * COLS, d * ROWS);
    for (const on of [0, 1]) {
      ctx.fillStyle = on ? '#ffb43c' : '#1f1409';
      ctx.beginPath();
      for (let i = 0; i < bits.length; i++) if (bits[i] === on) ctx.rect((i % COLS) * d, Math.floor(i / COLS) * d, r, r);
      ctx.fill();
    }
  }
}
