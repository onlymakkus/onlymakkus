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

/** Dauer der Trickfilme in Sekunden */
const INTRO = { burst: 0.45, warp: 0.6, rise: 0.75, balls: 0.95, lost: 1 };
const FPS = 24;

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
    this.off = Object.assign(document.createElement('canvas'), { width: this.canvas.width, height: this.canvas.height });
    const g = this.off.getContext('2d'), d = this.dot, r = Math.max(1, Math.round(d * 0.82));
    g.fillStyle = '#080503'; g.fillRect(0, 0, d * COLS, d * ROWS);
    g.fillStyle = '#1f1409';
    for (let i = 0; i < COLS * ROWS; i++) g.fillRect((i % COLS) * d, Math.floor(i / COLS) * d, r, r);
    this.key = '';
    this.draw();
  }

  /**
   * `strong` verdrängt, was gerade läuft. Ohne `strong` stellt sich die Nachricht hinten an.
   * Mit `scene` läuft erst ein kleiner Trickfilm über die ganze Anzeige, dann steht der Text groß da.
   */
  say(text, { strong = false, time = 1.7, blink = false, scene = null, head = '' } = {}) {
    const m = { text: text.toUpperCase(), head: head.toUpperCase(), time: time + (scene ? INTRO[scene] : 0), blink, scene, t: 0 };
    if (strong) { this.queue.length = 0; this.message = m; } else if (!this.message) this.message = m; else if (this.queue.length < 3) this.queue.push(m);
  }
  clear() { this.message = null; this.queue.length = 0; }

  update(dt) {
    this.time += dt;
    const m = this.message;
    if (m) {
      m.t += dt;
      const extra = m.scene ? 0 : Math.max(0, width(m.text) - COLS) / 45;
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
  dotAt(x, y) { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < COLS && y >= 0 && y < ROWS) this.bits[y * COLS + x] = 1; }
  disc(x, y, r) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1) this.dotAt(x + i, y + j); }
  stroke(x0, y0, x1, y1) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)); for (let i = 0; i <= n; i++) this.dotAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); }

  /** Ein Bild des Trickfilms, k läuft von 0 bis 1 */
  film(name, k) {
    if (name === 'burst') for (let i = 0; i < 22; i++) { const a = i * 0.2856 + 0.1, from = k * 60, to = from + 6 + 12 * k; this.stroke(64 + Math.cos(a) * from, 16 + Math.sin(a) * from * 0.6, 64 + Math.cos(a) * to, 16 + Math.sin(a) * to * 0.6); }
    if (name === 'warp') for (let i = 0; i < 16; i++) { const y = (i * 13) % 32, v = 90 + (i * 37) % 110, x = (i * 53) % 128 - 40 + k * v * 1.6, l = 4 + k * 26; this.stroke(x - l, y, x, y); }
    if (name === 'rise') for (let i = 0; i < 4; i++) for (let w = 0; w < 3; w++) { const y = 46 - k * 70 + i * 11 + w; this.stroke(64, y - 8, 40, y + 4); this.stroke(64, y - 8, 88, y + 4); }
    if (name === 'balls') for (let i = 0; i < 3; i++) { const x = k * 190 - 12 - i * 24, y = 26 - Math.abs(Math.sin(k * 9 + i * 0.9)) * 20; this.disc(x, y, 4); for (let q = 1; q < 5; q++) this.dotAt(x - 5 - q * 2, y); }
    if (name === 'lost') {
      const up = k > 0.35 && k < 0.6 ? -5 : 4;
      for (let w = 0; w < 2; w++) { this.stroke(36, 19 + w, 55, 19 + up + w); this.stroke(92, 19 + w, 73, 19 + up + w); }
      this.disc(64 + Math.sin(k * 5) * 2, -5 + k * k * 46, 3);
    }
  }
  /** Großer Text mit Rahmen, der kurz nach dem Film umgekehrt aufblitzt */
  title(m, t) {
    const k = width(m.text, 2) <= COLS - 6 ? 2 : 1, x = Math.floor((COLS - width(m.text, k)) / 2);
    if (m.head) { this.put(m.head, Math.floor((COLS - width(m.head)) / 2), 3); this.put(m.text, x, k === 2 ? 14 : 18, k); } else this.put(m.text, x, k === 2 ? 9 : 13, k);
    // Lichterkette am Rand
    const step = Math.floor(t * 12);
    for (let i = 0; i < COLS; i++) { if ((i + step) % 4 < 2) this.dotAt(i, 0); if ((i - step + 400) % 4 < 2) this.dotAt(i, ROWS - 1); }
    if (t < 0.24 && Math.floor(t * 12) % 2 === 0) for (let i = 0; i < this.bits.length; i++) this.bits[i] ^= 1;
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
    if (!this.dot) return;
    if (m?.scene) {
      const key = `${m.scene}${m.text}${Math.floor(m.t * FPS)}`, intro = INTRO[m.scene];
      if (key === this.key) return;
      this.key = key;
      this.bits.fill(0);
      if (m.t < intro) this.film(m.scene, m.t / intro); else this.title(m, m.t - intro);
      this.paint();
      return;
    }
    const span = Math.max(0, width(idle) - COLS) / 45 + 2.4;
    const t = m ? m.t : this.time % span, text = m ? m.text : idle, dark = m?.blink && Math.floor(m.t * 5) % 2 === 1;
    const step = width(text) > COLS ? Math.floor(t * 45) : 0;
    const key = `${score}|${text}|${dark}|${step}|${foot.join('|')}`;
    if (key === this.key) return;
    this.key = key;
    this.bits.fill(0);
    const k = width(score, 2) <= COLS ? 2 : 1;
    this.put(score, Math.floor((COLS - width(score, k)) / 2), k === 2 ? 0 : 4, k);
    if (!dark) this.line(text, 16, t);
    this.put(foot[0], 0, 25);
    this.put(foot[1], Math.floor((COLS - width(foot[1])) / 2), 25);
    this.put(foot[2], COLS - width(foot[2]), 25);
    this.paint();
  }

  /** Dunkle Punkte liegen als fertiges Bild bereit, gemalt werden nur die leuchtenden. */
  paint() {
    const { ctx, dot: d, bits } = this, r = Math.max(1, Math.round(d * 0.82));
    ctx.drawImage(this.off, 0, 0);
    ctx.fillStyle = '#ffb43c';
    ctx.beginPath();
    for (let i = 0; i < bits.length; i++) if (bits[i]) ctx.rect((i % COLS) * d, Math.floor(i / COLS) * d, r, r);
    ctx.fill();
  }
}
