// Kamera-Scanner auf Basis von html5-qrcode. Die Bibliothek wird erst beim ersten
// Scannen geladen, Mitspieler brauchen sie nie.
let lib = null;
const load = () => (lib ??= import('html5-qrcode').catch((e) => { lib = null; throw e; }));

/**
 * onCode(text) → true, wenn der Code passt. Dann stoppt die Kamera.
 * Fehler: 'denied' | 'none' | 'insecure' | 'failed'
 */
export class Scanner {
  constructor(elementId) {
    this.elementId = elementId;
    this.job = 0;
    this.queue = Promise.resolve();
  }

  open(onCode) {
    const job = ++this.job;
    // Start und Stopp nacheinander, sonst bleibt bei schnellem Tippen die Kamera an.
    return (this.queue = this.queue.catch(() => {}).then(() => this.#start(job, onCode)));
  }

  async #start(job, onCode) {
    if (job !== this.job) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('insecure');
    const { Html5Qrcode, Html5QrcodeSupportedFormats } = await load().catch(() => { throw new Error('failed'); });
    if (job !== this.job) return;
    const cam = new Html5Qrcode(this.elementId, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false, useBarCodeDetectorIfSupported: true });
    this.cam = cam;
    // Die Bibliothek legt ihre Zeichenfläche erst an, wenn das Bild da ist.
    const { setupUi } = cam;
    cam.setupUi = function (...a) { setupUi.apply(this, a); ownCrop(this.context); };
    let done = false;
    try {
      await cam.start({ facingMode: 'environment' }, {
        fps: 12, disableFlip: true,
        qrbox: (w, h) => { const s = Math.max(50, Math.floor(Math.min(w, h) * 0.86)); return { width: s, height: s }; },
        videoConstraints: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
      }, (text) => {
        if (done || job !== this.job) return;
        if (onCode(text)) { done = true; this.close(); }
      }, () => {});
    } catch (e) {
      this.cam = null;
      const s = String(e?.name || e);
      throw new Error(/NotAllowed|Permission/i.test(s) ? 'denied' : /NotFound|Overconstrained|Requested device/i.test(s) ? 'none' : 'failed');
    }
  }

  close() {
    this.job++;
    return (this.queue = this.queue.catch(() => {}).then(async () => {
      const { cam } = this;
      this.cam = null;
      if (!cam) return;
      try { await cam.stop(); cam.clear(); } catch { /* war schon aus */ }
    }));
  }
}

/**
 * Zwei Anpassungen an dem Bild, das html5-qrcode auswertet:
 * - Das Video füllt hier den ganzen Bildschirm (object-fit: cover). Die Bibliothek rechnet
 *   mit einem gestreckten Video und schnitte verzerrt aus, darum hier ein eigener,
 *   quadratischer Ausschnitt über die volle sichtbare Breite.
 * - Heller Code auf dunkler Karte: Gelesen wird nur dunkel auf hell, darum jedes zweite Bild umkehren.
 */
const SIDE = 640;
function ownCrop(ctx) {
  if (!ctx) return;
  const draw = ctx.drawImage;
  let flip = false;
  ctx.canvas.width = ctx.canvas.height = SIDE;
  ctx.drawImage = function (video) {
    const { videoWidth: vw, videoHeight: vh, clientWidth: cw, clientHeight: ch } = video;
    const s = Math.min(cw, ch) / Math.max(cw / vw, ch / vh);
    if (!s) return;
    draw.call(this, video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, SIDE, SIDE);
    if ((flip = !flip)) return;
    this.save();
    this.globalCompositeOperation = 'difference';
    this.fillStyle = '#fff';
    this.fillRect(0, 0, SIDE, SIDE);
    this.restore();
  };
}
