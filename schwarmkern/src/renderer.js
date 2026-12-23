// Spielschleife, Kamera und Zeichnen. Pro Bild gibt es genau eine Zeichenfläche:
// Boden, Schatten, Figuren und Effekte werden aus fertigen Bildern zusammengesetzt.
import { Particles, FLAT } from './particles.js';
import { CAGE, AI, ELITE, SKILLS } from './balance.js';
import { WINDUP } from './enemies.js';
import { specs, bladeAt, droneAt } from './weapons.js';
import { COLORS, HOT, ICE, RED, AMBER, WHITE } from './colors.js';
import { SPARK_SIZES, SPARK_STEP } from './sprites.js';
import { TILE } from './arena.js';

const TAU = Math.PI * 2;
const MAX_PIXELS = 2.3e6; // mehr Bildpunkte bringen kaum Schärfe, kosten aber viel
const QUALITY = [
  { sparks: 1, lights: true, scale: 1 },
  { sparks: 0.5, lights: true, scale: 1 },
  { sparks: 0.35, lights: false, scale: 0.75 },
];
const TOO_SLOW = [50, 38, 0]; // Bilder pro Sekunde, unter denen eine Stufe gespart wird

/** Aus fertigen Größen die nächstliegende */
function pickSize(set, px) {
  let best = set[0];
  for (const img of set) if (Math.abs(img.width - px) < Math.abs(best.width - px)) best = img;
  return best;
}

/** Ruft step(dt) auf. Nach einem Hänger geht es normal weiter, statt die Zeit aufzuholen. */
export class Loop {
  constructor(step, report) {
    this.step = step;
    this.report = report;
    this.last = 0;
    this.sum = this.frames = 0;
    this.frame = (now) => {
      requestAnimationFrame(this.frame);
      const ms = now - this.last;
      this.last = now;
      if (ms <= 0) return;
      this.watch(ms);
      this.step(ms > 120 ? 1 / 60 : Math.min(ms / 1000, 1 / 20));
    };
    this.watching = false;
    this.grace = 3000;
  }
  start() { requestAnimationFrame((t) => { this.last = t; requestAnimationFrame(this.frame); }); }
  /** Fängt neu an zu messen, etwa nach dem Laden, und lässt drei Sekunden zum Einpendeln. */
  reset() { this.sum = this.frames = 0; this.grace = 3000; }
  /** Meldet alle anderthalb Sekunden die Bildrate. */
  watch(ms) {
    if (!this.watching || ms > 250) { this.sum = this.frames = 0; return; }
    if (this.grace > 0) { this.grace -= ms; return; }
    this.sum += ms;
    this.frames++;
    if (this.sum < 1500) return;
    this.fps = (this.frames * 1000) / this.sum;
    this.sum = this.frames = 0;
    this.report(this.fps);
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.fx = new Particles();
    this.level = 0;
    this.camX = this.camY = 0;
    this.t = 0;
    this.art = this.arena = null;
    this.order = new Int32Array(1400);
    this.rows = new Int32Array(1024);
    this.rowOf = new Int32Array(1400);
    this.trail = 0;
    this.resize();
  }
  /** Senkt die Qualität, wenn der Rechner nicht mitkommt. true, wenn sich etwas geändert hat. */
  judge(fps) {
    if (fps >= TOO_SLOW[this.level]) return false;
    this.setQuality(this.level + 1);
    return true;
  }
  setQuality(level) {
    this.level = Math.min(QUALITY.length - 1, level);
    this.fx.quality = QUALITY[this.level].sparks;
    document.body.classList.toggle('lean', this.level > 0); // spart bildschirmgroße Ebenen
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    // Alle sehen ungefähr gleich viel Spielfeld, egal wie groß das Fenster ist.
    this.zoom = Math.max(0.7, Math.min(2.4, Math.sqrt((w * h) / (1240 * 720))));
    const sharp = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (w * h)));
    this.sharp = sharp;
    const px = sharp * QUALITY[this.level].scale;
    this.canvas.width = Math.round(w * px);
    this.canvas.height = Math.round(h * px);
    this.W = this.canvas.width; this.H = this.canvas.height;
    this.s = Math.round(TILE * this.zoom * px) / TILE; // Kacheln bleiben auf ganzen Pixeln
    this.viewW = this.W / this.s; this.viewH = this.H / this.s;
  }
  /** Maßstab, in dem die Figuren gemalt werden sollten */
  get bakeScale() { return Math.min(2, this.s); }

  follow(p, dt, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 7);
    this.camX += (p.x + p.vx * 0.12 - this.camX) * k;
    this.camY += (p.y + p.vy * 0.12 - this.camY) * k;
  }

  /** Bild mittig auf Weltposition, lift hebt es in Spieleinheiten an */
  put(img, x, y, w, h = w) {
    const { s } = this;
    this.g.drawImage(img, Math.round(x * s - this.ox - (w * s) / 2), Math.round(y * s - this.oy - (h * s) / 2), Math.round(w * s), Math.round(h * s));
  }
  /** Wie put(), aber in der Größe, in der das Bild vorliegt */
  stamp(img, x, y) {
    this.g.drawImage(img, Math.round(x * this.s - this.ox - img.width / 2), Math.round(y * this.s - this.oy - img.height / 2));
  }
  /** Eine Figur in ganzen Pixeln. white > 0 legt den Trefferblitz darüber. */
  figure(a, x, y, face, anim, lift = 0, white = 0, grow = 1) {
    const { g, s } = this, k = a.dirs, dir = ((Math.round((face / TAU) * k) % k) + k) % k;
    const X = Math.round(x * s) - this.ox, Y = Math.round((y - lift) * s) - this.oy, zoom = (s / a.scale) * grow;
    this.cell(a.cells[dir * a.frames + (Math.floor(anim * a.frames) % a.frames)], X, Y, zoom);
    if (white <= 0) return;
    g.globalAlpha = white;
    this.cell(a.flash[dir], X, Y, zoom);
    g.globalAlpha = 1;
  }
  cell(c, X, Y, zoom) {
    if (Math.abs(zoom - 1) < 0.01) this.g.drawImage(c.img, Math.round(X + c.x), Math.round(Y + c.y));
    else this.g.drawImage(c.img, Math.round(X + c.x * zoom), Math.round(Y + c.y * zoom), Math.round(c.w * zoom), Math.round(c.h * zoom));
  }

  draw(world, dt, live) {
    const { g, s, W, H, fx, art, arena } = this, { p } = world;
    if (!art) return;
    this.t += dt;
    const { t } = this, q = QUALITY[this.level];
    // Wackeln in ganzen Pixeln, sonst müsste jede Kachel neu abgetastet werden
    const amp = fx.shake ** 2 * 15 * s;
    this.ox = Math.round(this.camX * s - W / 2 + Math.sin(t * 71) * amp);
    this.oy = Math.round(this.camY * s - H / 2 + Math.cos(t * 83) * amp);
    const x0 = this.ox / s, y0 = this.oy / s, x1 = x0 + W / s, y1 = y0 + H / s;
    const sees = (x, y, m) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;

    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    arena.draw(g, this.ox, this.oy, W, H);
    for (const d of fx.scorches) if (d.size && sees(d.x, d.y, d.size)) this.stamp(pickSize(art.scorch[d.look], d.size * s), d.x, d.y);
    for (const d of fx.stains) if (d.size && sees(d.x, d.y, d.size)) this.stamp(pickSize(art.goo[d.kind], d.size * s), d.x, d.y);

    g.globalCompositeOperation = 'lighter';
    if (q.lights) {
      arena.pulses(g, this.ox, this.oy, W, H, t);
      g.globalAlpha = 0.17;
      this.stamp(art.aura, p.x, p.y);
    }
    for (let i = 0; i < fx.lights.n; i++) { // Licht fällt auf den Boden, unter die Figuren
      const l = fx.lights.items[i];
      if (l.r < 80) continue;
      g.globalAlpha = (l.life / l.max) * 0.5 * l.a;
      this.put(art.lights[l.color], l.x, l.y, l.r * 2.2, l.r * 2.2 * FLAT);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    this.fields(world);
    this.markings(world);
    this.crowd(world, x0, y0, x1, y1);

    // ---------- Leuchtendes ----------
    this.foeShots(world, sees);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 1;
    this.aims(world);
    this.weapons(world);
    this.sparks(sees);
    this.numbers(sees);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    this.steam(dt, live, x0, y0, x1, y1, sees);
    if (world.boss?.alive) this.pointer(world.boss, x0, y0, x1, y1);
  }

  shadowLight(x, y) { // Schatten hellen auf, wenn in der Nähe etwas explodiert
    let a = 1;
    const { lights } = this.fx;
    for (let i = 0; i < lights.n; i++) {
      const l = lights.items[i];
      if (l.r < 90) continue;
      const d = Math.abs(l.x - x) + Math.abs(l.y - y);
      if (d < l.r * 2) a -= (1 - d / (l.r * 2)) * (l.life / l.max) * 0.7;
    }
    return a < 0.25 ? 0.25 : a;
  }

  crowd(world, x0, y0, x1, y1) {
    const { g, s, art, order, rows, rowOf } = this, { items, n } = world.enemies, { p, orbs } = world;
    // Sortieren nach Tiefe in festen Bildzeilen: ein Durchlauf statt eines Sortierverfahrens
    const step = (y1 - y0 + 400) / 1022;
    rows.fill(0);
    let seen = 0;
    for (let i = 0; i < n; i++) {
      const e = items[i], m = e.t.boss ? 200 : 60;
      if (e.x < x0 - m || e.x > x1 + m || e.y < y0 - m || e.y > y1 + m) { rowOf[i] = -1; continue; }
      rows[(rowOf[i] = Math.max(0, Math.min(1021, Math.floor((e.y - y0 + 200) / step)))) + 1]++;
      seen++;
    }
    for (let r = 0; r < 1022; r++) rows[r + 1] += rows[r];
    for (let i = 0; i < n; i++) if (rowOf[i] >= 0) order[rows[rowOf[i]]++] = i;
    this.seen = seen;

    for (let k = 0; k < seen; k++) {
      const e = items[order[k]], far = e.t.fly ? 10 : 0, img = art.shadows[e.type];
      g.globalAlpha = this.shadowLight(e.x, e.y) * (e.t.fly ? 0.7 : 1);
      if (e.elite) { this.put(img, e.x, e.y + 3 + far, (img.width / s) * ELITE.size, (img.height / s) * ELITE.size); this.stamp(art.halos[e.type][e.shield > 0 ? 1 : 0], e.x, e.y + 2); } else this.stamp(img, e.x + far * 0.5, e.y + 3 + far);
    }
    g.globalAlpha = this.shadowLight(p.x, p.y);
    if (!world.over) this.put(art.shadow, p.x + 3, p.y + 10, 58, 34);

    g.globalAlpha = 1;
    for (let i = 0; i < orbs.n; i++) {
      const o = orbs.items[i];
      if (o.x < x0 - 20 || o.x > x1 + 20 || o.y < y0 - 20 || o.y > y1 + 20) continue;
      this.stamp(art.orbs[o.tier], o.x, o.y - 5 - Math.sin(this.t * 4 + o.seed * 9) * 2);
    }

    let hero = world.over;
    for (let k = 0; k < seen; k++) {
      const e = items[order[k]];
      if (!hero && e.y > p.y) { hero = true; this.hero(world); }
      this.enemy(e);
    }
    if (!hero) this.hero(world);
  }
  enemy(e) {
    const { g, art } = this, a = art[e.type], lift = e.t.fly ? e.t.fly + Math.sin(this.t * 5 + e.seed * 9) * 3 : 0;
    const shiver = e.stun > 0 ? Math.sin(this.t * 60 + e.seed * 9) * 1.5 : 0;
    this.figure(a, e.x + shiver, e.y, e.face, e.anim, lift, Math.min(0.85, e.flash * 9) * (e.t.boss ? 0.3 : e.t.big || e.elite ? 0.5 : 1), e.elite ? ELITE.size : 1);
    if (e.type === 'koloss') this.guard(e);
    // Kamikaze blinkt immer schneller
    const frozen = e.stun > 0, charging = e.mode === WINDUP && !e.t.boss && (e.type !== 'sprinter' || Math.sin((AI.sprinter.fuse - e.clock) ** 2 * 90) > 0);
    if (charging || frozen) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = frozen ? 0.5 : 0.9;
      this.put(art.lights[frozen ? ICE : e.t.color], e.x, e.y - e.r * 0.7 - lift * 0.6, e.r * (e.type === 'sprinter' ? 6 : 3.4));
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    if ((e.t.big || e.elite) && (e.hp < e.maxHp || e.shield < e.maxShield)) {
      const { s } = this, bw = Math.round(e.r * 1.8 * s), bx = Math.round(e.x * s - this.ox - bw / 2), by = Math.round((e.y - e.r * 2) * s - this.oy), bh = Math.max(2, Math.round(3 * s));
      g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      g.fillStyle = COLORS[e.t.color]; g.fillRect(bx, by, Math.round(bw * Math.max(0, e.hp / e.maxHp)), bh);
      if (e.shield > 0) { g.fillStyle = COLORS[AMBER]; g.fillRect(bx, by - bh, Math.round((bw * e.shield) / e.maxShield), bh); }
    }
  }
  /** Energieschild des Schildträgers, nur nach vorn und nur solange er nicht betäubt ist */
  guard(e) {
    if (e.stun > 0) return;
    const set = this.art.guards[e.elite ? 1 : 0][e.flash > 0 ? 1 : 0], k = set.length;
    this.stamp(set[((Math.round((e.face / TAU) * k) % k) + k) % k], e.x, e.y - e.r * 0.55);
  }

  hero(world) {
    const { g, s, art, t } = this, { p } = world, size = 1.06, gun = p.arms.plasma;
    const wing = (i) => {
      const a = t * 2.1 + i * Math.PI, depth = Math.sin(a);
      return { x: p.x + Math.cos(a) * 42 * size, y: p.y + depth * 42 * FLAT * size, front: depth > 0, lift: 24 + Math.sin(t * 3 + i * 2) * 3, a };
    };
    // Mit der Drohnen-Waffe fliegen statt der beiden Begleiter die kämpfenden Drohnen mit.
    const c = specs(p, 'turret');
    const wings = c ? Array.from({ length: c.count }, (_, i) => { const q = droneAt(p, c, i); return { x: q.x, y: q.y, front: q.y > p.y, lift: 24 + Math.sin(t * 3 + i * 2) * 3 }; }) : [wing(0), wing(1)];
    for (const w of wings) if (!w.front) this.figure(art.wing, w.x, w.y, p.face, 0, w.lift);
    // Schubflammen
    const v = Math.hypot(p.vx, p.vy) / p.speed, fx = Math.cos(p.face), fy = Math.sin(p.face);
    g.globalCompositeOperation = 'lighter';
    for (const q of [-1, 1]) {
      const x = p.x - fx * 16 - fy * 7 * q, y = p.y + (-fy * 16 + fx * 7 * q) * FLAT - 15;
      g.globalAlpha = 0.5 + v * 0.4;
      this.put(art.lights[HOT], x, y, (18 + v * 16 + Math.sin(t * 50 + q) * 4) * size);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    // Neigung in Bewegungsrichtung
    const lean = (p.vx / p.speed) * 0.17, lift = Math.sin(t * 2.6) * 1.8 + 3, kick = gun.kick * 2.2;
    const hx = p.x - fx * kick, hy = p.y - fy * kick * FLAT;
    g.save();
    g.translate(hx * s - this.ox, hy * s - this.oy);
    g.transform(1, 0, -lean, 1 - Math.abs(p.vy / p.speed) * 0.05, 0, 0);
    const a = art.hero, k = a.dirs, dir = ((Math.round((p.face / TAU) * k) % k) + k) % k, f = a.cells[dir * a.frames + (Math.floor(t * 7) % a.frames)], z = (s * size) / a.scale;
    g.drawImage(f.img, f.x * z, f.y * z - lift * s, f.w * z, f.h * z);
    if (p.hurt > 0.42) {
      g.globalAlpha = Math.max(0, p.hurt - 0.4) * 1.3;
      const b = a.flash[dir];
      g.drawImage(b.img, b.x * z, b.y * z - lift * s, b.w * z, b.h * z);
    }
    g.restore();
    g.globalAlpha = 1;
    // Mündungsfeuer und pulsierender Kern
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.4 + Math.sin(t * 6) * 0.12;
    this.put(art.dots[HOT], hx, hy - 24 * size, 34 * size);
    if (gun.kick > 0.35) {
      g.globalAlpha = gun.kick;
      const q = gun.side ? 1 : -1, mx = p.x + fx * 33 - fy * 11 * q, my = p.y + (fy * 33 + fx * 11 * q) * FLAT - 17;
      this.put(art.dots[HOT], mx, my, 44); this.put(art.dots[WHITE], mx, my, 20);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    for (const w of wings) if (w.front) this.figure(art.wing, w.x, w.y, p.face, 0, w.lift);
    if (p.shield.hp > 0) this.ellipse(p.x, p.y - 12, 36 * size, 36 * size, `rgba(127,233,255,${0.25 + 0.5 * (p.shield.hp / p.shield.max)})`, 2, 'rgba(127,233,255,.07)');
  }

  ellipse(x, y, rx, ry, stroke, width, fill) {
    const { g, s } = this;
    g.beginPath();
    g.ellipse(x * s - this.ox, y * s - this.oy, rx * s, ry * s, 0, 0, TAU);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width * s; g.stroke(); }
  }

  /** Bodenmarkierungen: Was sich füllt, schlägt gleich ein. */
  markings(world) {
    const { g, s } = this, { zones, cage } = world;
    for (let i = 0; i < zones.n; i++) {
      const z = zones.items[i];
      if (z.t < 0) continue;
      const k = z.t / z.dur, blink = k > 0.75 && Math.sin(this.t * 40) > 0 ? 0.2 : 0;
      if (z.line) {
        g.save();
        g.translate(z.x * s - this.ox, z.y * s - this.oy);
        g.rotate(Math.atan2(z.dy, z.dx));
        const w = z.r * 2 * s, len = z.len * s;
        g.fillStyle = `rgba(255,40,80,${0.13 + blink})`; g.fillRect(0, -w / 2, len, w);
        g.fillStyle = 'rgba(255,60,95,.3)'; g.fillRect(0, (-w / 2) * k, len, w * k);
        g.strokeStyle = 'rgba(255,110,135,.9)'; g.lineWidth = 2 * s; g.strokeRect(0, -w / 2, len, w);
        g.restore();
      } else if (z.inner) this.donut(z, k, blink);
      else {
        this.ellipse(z.x, z.y, z.r, z.r, 'rgba(255,110,135,.9)', 2, `rgba(255,40,80,${0.13 + blink})`);
        this.ellipse(z.x, z.y, z.r * k, z.r * k, null, 0, 'rgba(255,60,95,.3)');
      }
    }
    if (cage.on > 0) {
      const r = CAGE * (1.4 - 0.4 * cage.on), a = cage.on;
      this.ellipse(cage.x, cage.y, r, r, `rgba(255,59,92,${0.16 * a})`, 15);
      this.ellipse(cage.x, cage.y, r, r, `rgba(255,150,165,${(0.6 + Math.sin(this.t * 5) * 0.2) * a})`, 2.2);
    }
  }
  /** Schockwelle: ein Ring, innen ist es sicher */
  donut(z, k, blink) {
    const { g, s } = this, X = z.x * s - this.ox, Y = z.y * s - this.oy;
    const ring = (r0, r1, fill) => { g.beginPath(); g.arc(X, Y, r1 * s, 0, TAU); g.arc(X, Y, r0 * s, 0, TAU, true); g.fillStyle = fill; g.fill(); };
    ring(z.inner, z.r, `rgba(255,40,80,${0.12 + blink})`);
    ring(z.inner, z.inner + (z.r - z.inner) * k, 'rgba(255,60,95,.26)');
    this.ellipse(z.x, z.y, z.r, z.r, 'rgba(255,110,135,.9)', 2);
    this.ellipse(z.x, z.y, z.inner, z.inner, 'rgba(255,110,135,.55)', 1.4);
  }
  /** Felder am Boden: Kryo, Stasis und Sog */
  fields(world) {
    if (world.over) return;
    const { p } = world, { t } = this, c = specs(p, 'kryo'), { stasis, over } = p.skills;
    if (c) {
      const r = c.radius * p.mods.area, big = p.evolved.kryo;
      this.ellipse(p.x, p.y, r, r, `rgba(127,233,255,${big ? 0.75 : 0.45})`, big ? 2.6 : 1.6, `rgba(110,205,255,${big ? 0.13 : 0.08})`);
      for (let i = 0; i < 2; i++) { const k = (t * 0.35 + i / 2) % 1; this.ellipse(p.x, p.y, r * k, r * k, `rgba(190,245,255,${0.24 * (1 - k)})`, 1.4); }
    }
    if (stasis.on > 0) {
      const r = SKILLS.stasis.radius, a = Math.min(1, stasis.on * 2);
      this.ellipse(p.x, p.y, r, r, `rgba(178,130,255,${0.85 * a})`, 2.6, `rgba(120,80,230,${0.17 * a})`);
      for (let i = 0; i < 3; i++) { const k = 1 - ((t * 0.3 + i / 3) % 1); this.ellipse(p.x, p.y, r * k, r * k, `rgba(200,170,255,${0.3 * k * a})`, 1.6); }
    }
    if (over.on > 0) this.ellipse(p.x, p.y + 4, 40 + Math.sin(t * 22) * 4, 30 + Math.sin(t * 22) * 3, 'rgba(255,140,60,.8)', 3, 'rgba(255,106,43,.2)');
    if (p.mods.sog) for (let i = 0; i < 2; i++) { const k = (t / 1.7 + i / 2) % 1, r = 150 * (1 - k); if (r > 30) this.ellipse(p.x, p.y + 4, r, r * FLAT, `rgba(255,106,43,${0.3 * k})`, 1.4); }
  }
  /** Rote Ziellinien der Artillerie und die Flugbahn der Kamikaze-Drohnen */
  aims(world) {
    const { g, s } = this, { items, n } = world.enemies;
    g.lineCap = 'butt';
    for (let i = 0; i < n; i++) {
      const e = items[i];
      if (e.mode !== WINDUP || !e.alive || e.stun > 0 || (e.type !== 'spitter' && e.type !== 'sprinter')) continue;
      const gun = e.type === 'spitter', locked = gun ? e.clock < AI.spitter.lock : e.clock < 0.22, from = gun ? 34 : 14, len = gun ? 760 : AI.sprinter.dash * AI.sprinter.time;
      const h = gun ? 17 : 12, x = e.x * s - this.ox, y = (e.y - h) * s - this.oy;
      g.globalAlpha = locked ? 0.95 : 0.55;
      g.strokeStyle = locked ? '#ff8a9c' : COLORS[RED]; g.lineWidth = (locked ? 2.6 : 1.3) * s;
      g.beginPath(); g.moveTo(x + e.dx * from * s, y + e.dy * from * s); g.lineTo(x + e.dx * len * s, y + e.dy * len * s + h * s * 0.5); g.stroke();
      if (gun && locked) this.put(this.art.lights[RED], e.x + e.dx * 36, e.y + e.dy * 36 - h, 60);
    }
    g.globalAlpha = 1;
  }

  weapons(world) {
    const { g, s, art, t } = this, { p, shots } = world;
    if (world.over) return;
    for (let i = 0; i < shots.n; i++) {
      const b = shots.items[i], img = art.shots[b.look], c = Math.cos(b.angle) * s, n = Math.sin(b.angle) * s, k = 1 / art.scale, w = img.width * k, h = img.height * k;
      g.setTransform(c, n, -n, c, b.x * s - this.ox, (b.y - 14) * s - this.oy);
      g.drawImage(img, -w * 0.72, -h / 2, w, h);
    }
    const c = specs(p, 'saw');
    if (c) {
      const big = p.evolved.saw, size = big ? 74 : 52, turn = t * 19;
      if (big) for (const k of [1, 1.65]) { g.setTransform(1, 0, 0, 1, 0, 0); const r = c.radius * p.mods.area * k; if (!this.level) this.ellipse(p.x, p.y - 8, r, r, 'rgba(255,120,40,.4)', 9); this.ellipse(p.x, p.y - 8, r, r, 'rgba(255,214,150,.7)', 1.8); }
      for (let i = 0; i < c.count; i++) {
        const q = bladeAt(p, c, i), a = Math.cos(turn) * s, n = Math.sin(turn) * s;
        g.setTransform(a, n, -n, a, q.x * s - this.ox, (q.y - 8) * s - this.oy);
        g.globalCompositeOperation = 'source-over';
        g.drawImage(art.saw, -size / 2, -size / 2, size, size);
        g.globalCompositeOperation = 'lighter';
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** Schadenszahlen aus fertigen Ziffern */
  numbers(sees) {
    const { g, s, art, fx } = this;
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < fx.numbers.n; i++) {
      const n = fx.numbers.items[i], set = art.digits[n.look], step = set[0].width * 0.76;
      if (!sees(n.x, n.y, 30)) continue;
      const k = n.life / n.max, pop = n.look === 1 && k > 0.8 ? 1 + (k - 0.8) * 2.5 : 1;
      g.globalAlpha = Math.min(1, k * 2.6);
      const w = Math.round(set[0].width * pop), h = Math.round(set[0].height * pop), x = Math.round(n.x * s - this.ox - (n.text.length * step * pop) / 2), y = Math.round(n.y * s - this.oy);
      for (let j = 0; j < n.text.length; j++) {
        const img = set[n.text.charCodeAt(j) - 48];
        if (!img) continue;
        if (pop === 1) g.drawImage(img, Math.round(x + j * step), y); else g.drawImage(img, Math.round(x + j * step * pop), y - Math.round((h - set[0].height) / 2), w, h);
      }
    }
    g.globalAlpha = 1;
  }
  foeShots(world, sees) {
    const { art } = this, { foeShots: f } = world, k = 1 + Math.sin(this.t * 18) * 0.12;
    for (let i = 0; i < f.n; i++) { const b = f.items[i]; if (sees(b.x, b.y, 30)) this.put(art.foeShot, b.x, b.y - 6, b.r * 4.6 * k); }
  }

  sparks(sees) {
    const { g, s, art, fx } = this;
    for (let i = 0; i < fx.sparks.n; i++) {
      const p = fx.sparks.items[i];
      if (!sees(p.x, p.y, 20)) continue;
      g.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      this.stamp(art.sparks[p.color][Math.min(SPARK_SIZES - 1, Math.round((p.size * 2.2 * s) / SPARK_STEP) - 1)] || art.sparks[p.color][0], p.x, p.y - p.z * 0.8);
    }
    for (let i = 0; i < fx.lights.n; i++) {
      const l = fx.lights.items[i], k = l.life / l.max;
      g.globalAlpha = k * k * 0.75 * l.a;
      this.put(art.lights[l.color], l.x, l.y, l.r * (1.5 - k * 0.4));
    }
    for (let i = 0; i < fx.rings.n; i++) {
      const r = fx.rings.items[i], k = 1 - r.life / r.max, e = 1 - (1 - k) ** 3;
      g.globalAlpha = (1 - k) * 0.9;
      this.put(art.rings[r.color], r.x, r.y, r.r * 2 * e, r.r * 2 * e * FLAT);
    }
    g.lineCap = 'round';
    for (let i = 0; i < fx.beams.n; i++) {
      const b = fx.beams.items[i], k = b.life / b.max, w = b.w * (0.35 + k * 0.65);
      for (const [f, col, a] of [[b.hot ? 2.6 : 2.2, COLORS[HOT], 0.22], [1.2, b.hot ? COLORS[AMBER] : COLORS[HOT], 0.6], [0.45, '#fff6ea', 1]]) {
        g.globalAlpha = k * a; g.strokeStyle = col; g.lineWidth = w * f * s;
        g.beginPath(); g.moveTo(b.x0 * s - this.ox, b.y0 * s - this.oy); g.lineTo(b.x1 * s - this.ox, b.y1 * s - this.oy); g.stroke();
      }
    }
    g.lineJoin = 'round';
    for (let i = 0; i < fx.arcs.n; i++) {
      const b = fx.arcs.items[i], k = b.life / b.max;
      g.beginPath();
      for (let j = 0; j < b.n; j += 2) g.lineTo(b.pts[j] * s - this.ox, b.pts[j + 1] * s - this.oy);
      g.globalAlpha = k * 0.35; g.strokeStyle = COLORS[b.color]; g.lineWidth = b.width * 3.4 * s; g.stroke();
      g.globalAlpha = k; g.strokeStyle = '#fff'; g.lineWidth = b.width * 0.7 * k * s + 0.5; g.stroke();
    }
  }
  steam(dt, live, x0, y0, x1, y1, sees) {
    const { g, art, fx, t } = this;
    this.trail += dt;
    if (this.trail > 0.16) {
      this.trail = 0;
      if (live) this.arena.eachVent(x0, y0, x1, y1, (x, y, seed) => { if ((t * 0.22 + seed) % 1 < 0.35) fx.puff(x, y, 34, 1.5, -46); });
    }
    for (let i = 0; i < fx.smoke.n; i++) {
      const p = fx.smoke.items[i], k = p.life / p.max;
      if (!sees(p.x, p.y, p.size)) continue;
      g.globalAlpha = Math.min(1, (1 - k) * 5) * k;
      this.put(art.smoke, p.x, p.y, p.size * 1.7);
    }
    g.globalAlpha = 1;
  }
  /** Pfeil am Rand, wenn der Boss außerhalb des Bildes ist */
  pointer(e, x0, y0, x1, y1) {
    if (e.x > x0 && e.x < x1 && e.y > y0 && e.y < y1) return;
    const { g, s, W, H } = this, a = Math.atan2(e.y - this.camY, e.x - this.camX), m = 34 * s;
    const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m * 2.6) / Math.abs(Math.sin(a) || 1e-6));
    g.save();
    g.translate(W / 2 + Math.cos(a) * k, H / 2 + Math.sin(a) * k);
    g.rotate(a);
    g.scale(s, s);
    g.beginPath(); g.moveTo(16, 0); g.lineTo(-9, 12); g.lineTo(-4, 0); g.lineTo(-9, -12); g.closePath();
    g.fillStyle = '#ff3b5c'; g.fill();
    g.restore();
  }

  thrust(p, dt) { // Schubpartikel hinter dem Exosuit
    const v = Math.hypot(p.vx, p.vy);
    this.jet = (this.jet || 0) + dt * (12 + v * 0.16);
    while (this.jet > 1) {
      this.jet--;
      const q = Math.random() < 0.5 ? -1 : 1, c = Math.cos(p.face), n = Math.sin(p.face), a = v > 30 ? Math.atan2(-p.vy, -p.vx) : p.face + Math.PI;
      this.fx.spark(p.x - c * 16 - n * 7 * q, p.y - n * 12 + c * 5 * q, HOT, 40 + v * 0.45, 0.32, 5, { z: 14, up: -10, angle: a, spread: 0.7, fall: 0, drag: 2 });
    }
  }
}
