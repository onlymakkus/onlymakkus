// Zeichnet den Tisch auf genau eine Fläche. Alles Unbewegte und jeder Lichtschein ist
// einmal je Auflösung vorgezeichnet und wird danach nur noch kopiert, nie skaliert.
// 2.5D: Wände haben eine Höhe. Ihr Fuß steht am physikalischen Ort, die Oberkante liegt darüber.
import { BALL, BUMPERS, CORE, FLIPPER, GATES, H, LANE, MID, RUBBERS, SATELLITES, SLINGS, SPINNER, W } from './table.js';
import { Particles } from './particles.js';
import { RANKS } from './missions.js';
import { INSERTS, PLANET, level } from './inserts.js';
import { HOLD } from './game.js';
import { arrow, letter, paintFloor, paintGlass, paintRail, paintWalls } from './artwork.js';
import { AMBER, BUMPER_COLORS, CYAN, DISPLAY, FLIPPER_RED, LIFT, MAGENTA, RED, TAU, VIOLET, WHITE, rgba, trace } from './palette.js';

const FLASH = { small: 60, mid: 105, big: 190 };
const POP = [1, 1.05, 1.1, 1.16, 1.22]; // Größenstufen beim Treffer, je Stufe ein eigenes Bild
const RAIL_BOX = { x: 44, y: 108, w: 420, h: 570 };
const TAIL = 0.2; // Länge des Schweifs in Sekunden

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.fx = new Particles();
    this.calm = false;
    this.quality = 1;
    this.shake = 0;
    this.time = 0;
    this.pop = [0, 0, 0];
    this.slap = [0, 0];
    this.flap = [0, 0];
    this.hitGlow = [0, 0, 0, 0, 0, 0]; // Ziele
    this.zap = [0, 0]; // Satelliten
    this.squash = RUBBERS.map(() => 0);
    this.banner = null;
    this.party = 0; // alle Inserts an
    this.glowing = INSERTS.map(() => 0);
    this.bright = { color: WHITE, t: 0 };
    this.trails = new WeakMap();
    this.sprites = new Map();
  }

  resize(cssWidth) {
    this.css = cssWidth;
    this.s = Math.max(0.5, cssWidth / W * Math.min(devicePixelRatio || 1, 2) * this.quality);
    this.canvas.width = Math.round(W * this.s);
    this.canvas.height = Math.round(H * this.s);
    this.sprites.clear();
    this.floor = this.bake(W, H, (g) => paintFloor(g, this.s));
    [this.walls, this.hotWalls] = [false, true].map((hot) => this.bake(W, H, (g) => { paintWalls(g, this.s, hot); paintGlass(g); }));
    // Die Schiene braucht nur ihren Ausschnitt, das spart in jedem Bild eine halbe Tischfläche.
    this.over = this.bake(RAIL_BOX.w, RAIL_BOX.h, (g) => { g.translate(-RAIL_BOX.x, -RAIL_BOX.y); paintRail(g, this.s); });
  }
  /** Weniger Pixel für langsame Rechner */
  relax() { this.quality *= 0.8; this.resize(this.css); }

  // ---------- Vorzeichnen ----------
  bake(w, h, paint) {
    const pw = Math.max(1, Math.ceil(w * this.s)), ph = Math.max(1, Math.ceil(h * this.s));
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(pw, ph) : Object.assign(document.createElement('canvas'), { width: pw, height: ph });
    const g = c.getContext('2d');
    g.scale(this.s, this.s);
    paint(g);
    return c.transferToImageBitmap ? c.transferToImageBitmap() : c;
  }
  sprite(key, size, paint) {
    let s = this.sprites.get(key);
    if (!s) this.sprites.set(key, s = this.bake(size, size, (g) => { g.translate(size / 2, size / 2); paint(g); }));
    return s;
  }
  glow(color, r) {
    return this.sprite(`glow${color}${r}`, r * 2, (g) => {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
      f.addColorStop(0, rgba(color, 0.85)); f.addColorStop(0.25, rgba(color, 0.36)); f.addColorStop(0.6, rgba(color, 0.09)); f.addColorStop(1, rgba(color, 0));
      g.fillStyle = f;
      g.fillRect(-r, -r, r * 2, r * 2);
    });
  }
  /** Mittig und auf ganze Bildpunkte gerundet kopieren */
  stamp(img, x, y, alpha = 1) {
    if (alpha <= 0.01) return;
    const { g, s } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = Math.min(1, alpha);
    g.drawImage(img, Math.round(x * s - img.width / 2), Math.round(y * s - img.height / 2));
    g.globalAlpha = 1;
    g.setTransform(s, 0, 0, s, 0, 0);
  }
  light(color, r, x, y, alpha) {
    this.g.globalCompositeOperation = 'lighter';
    this.stamp(this.glow(color, r), x, y, alpha);
    this.g.globalCompositeOperation = 'source-over';
  }

  // ---------- Reaktionen ----------
  jolt(n) { if (!this.calm) this.shake = Math.min(9, Math.max(this.shake, n)); }
  blaze(color, t = 0.5) { this.bright = { color, t, life: t }; }
  /** Alle Inserts leuchten kurz auf */
  celebrate(t = 0.9) { this.party = t; }
  /** Großer Schriftzug quer über den Tisch */
  announce(text, color = AMBER, life = 1.4) { this.banner = { text, color, t: 0, life }; }
  reset() { this.fx.clear(); this.banner = null; this.party = 0; this.shake = 0; this.bright.t = 0; }

  // ---------- Ein Bild ----------
  draw(game, dt) {
    const { g, s, fx } = this;
    this.time += dt;
    fx.update(dt);
    for (const list of [this.pop, this.slap, this.flap, this.hitGlow, this.zap, this.squash]) list.forEach((v, i) => { list[i] = Math.max(0, v - dt * 4.5); });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.drawImage(this.floor, 0, 0);
    g.setTransform(s, 0, 0, s, 0, 0);

    // Sanft atmender Hintergrund, im Multiball schneller und in Magenta
    const breath = 0.5 + 0.5 * Math.sin(this.time * (game.multi ? 5 : 1.1));
    const hot = game.overdrive > 0, fast = hot ? 0.5 + 0.5 * Math.sin(this.time * 7) : breath;
    this.light(hot ? RED : game.multi ? MAGENTA : '#5a7dff', 230, 262, 250, hot ? 0.16 + 0.24 * fast : 0.1 + 0.13 * breath);
    this.light(hot || game.multi ? AMBER : '#2f9fd0', 230, PLANET.x, PLANET.y + 40, hot ? 0.12 + 0.2 * (1 - fast) : 0.08 + 0.1 * (1 - breath));

    this.drawLamps(game, dt);
    for (const f of fx.flashes) this.light(f.color, FLASH[f.size], f.x, f.y, (1 - f.t / f.life) ** 1.5 * 0.8);
    this.drawPlanet(game);
    this.drawTargets(game);
    this.drawCore(game);
    this.drawPosts();
    this.drawGates(game);

    const balls = game.balls.map((b) => ({ b, ...game.place(b) }));
    // Im Core gefangen: Die Kugel zittert immer stärker.
    for (const p of balls) if (p.b.held && dt) { const k = 2.4 * (1 - p.b.hold / HOLD); p.x += (Math.random() - 0.5) * 2 * k; p.y += (Math.random() - 0.5) * 2 * k; }
    for (const p of balls) this.trail(p, dt, game);
    const low = balls.filter((p) => !p.b.rail);
    // Auf der Schiene schwebt die Kugel, ihr Schatten fällt weiter weg auf den Boden.
    for (const p of balls) this.stamp(this.shade(), p.x + (p.b.rail ? 13 : 4), p.y + (p.b.rail ? 24 : 7), p.b.rail ? 0.6 : 1);
    // Bumper stehen hoch: Kugeln dahinter zuerst, davor danach
    const near = (p) => BUMPERS.some((c) => Math.abs(p.x - c.x) < 45 && p.y > c.y && p.y - c.y < 50);
    for (const p of low) if (!near(p)) this.chrome(p, game.multi);
    this.drawBumpers(game);
    for (const p of low) if (near(p)) this.chrome(p, game.multi);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(hot ? this.hotWalls : this.walls, 0, 0);
    g.setTransform(s, 0, 0, s, 0, 0);
    this.drawSlings();
    this.drawFlippers(game);
    this.drawPlunger(game);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.over, Math.round(RAIL_BOX.x * s), Math.round(RAIL_BOX.y * s));
    g.setTransform(s, 0, 0, s, 0, 0);
    for (const p of balls) if (p.b.rail) this.chrome({ x: p.x, y: p.y - LIFT * 1.5 }, game.multi);
    this.drawFx();
    this.drawBanner(dt);
    this.drawTable(dt);
  }

  drawLamps(game, dt) {
    const idle = !game.over && !!game.waiting;
    this.party = Math.max(0, this.party - dt);
    INSERTS.forEach((l, i) => {
      // Glühlampen brauchen einen Moment, bis sie hell und wieder dunkel sind.
      const goal = this.party ? 1 : level(l, game, this.time, idle), now = this.glowing[i];
      this.glowing[i] = now + (goal - now) * Math.min(1, dt * (goal > now ? 26 : 11));
      const a = dt ? this.glowing[i] : goal;
      if (game.overdrive) { // Lichter wechseln auf pulsierendes Rot und Amber
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 7 + i % 2 * Math.PI);
        this.stamp(this.lamp({ ...l, color: i % 2 ? RED : AMBER }), l.x, l.y, Math.max(a, 0.25 + 0.6 * pulse));
      } else if (a > 0.03) this.stamp(this.lamp(l), l.x, l.y, a);
    });
  }
  /** Leuchtendes Insert samt Schein und Lichtpunkt */
  lamp(l) {
    return this.sprite(`lamp${l.kind === 'arrow' ? l.a.toFixed(2) : l.letter || ''}${l.r}${l.color}`, 76, (g) => {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, 36);
      f.addColorStop(0, rgba(l.color, 0.7)); f.addColorStop(0.35, rgba(l.color, 0.26)); f.addColorStop(1, rgba(l.color, 0));
      g.fillStyle = f; g.fillRect(-38, -38, 76, 76);
      const shape = (r) => { g.beginPath(); if (l.kind === 'arrow') trace(g, arrow({ x: 0, y: 0, a: l.a, r }), true); else g.arc(0, 0, r, 0, TAU); };
      g.lineJoin = 'round';
      shape(l.r); g.fillStyle = l.color; g.fill(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1; g.stroke();
      shape(l.r * (l.letter ? 0.8 : 0.55)); g.fillStyle = 'rgba(255,255,255,.72)'; g.fill();
      if (l.letter) letter(g, l.letter, 0, 0, '#04121a');
    });
  }

  /** Rang auf dem Planeten, der Ring darum zeigt den Fortschritt im Auftrag */
  drawPlanet(game) {
    const { g } = this, { x, y, r } = PLANET, part = game.progress / game.mission.goal;
    if (part > 0) {
      g.lineCap = 'round';
      for (const [w, a] of [[10, 0.22], [4, 1]]) { g.strokeStyle = rgba(AMBER, a); g.lineWidth = w; g.beginPath(); g.arc(x, y, r + 13, -Math.PI / 2, -Math.PI / 2 + TAU * part); g.stroke(); }
    }
    this.stamp(this.sprite(`rank${game.rank}`, 160, (t) => {
      const name = RANKS[game.rank].toUpperCase();
      t.textAlign = 'center';
      t.textBaseline = 'middle';
      t.font = `800 36px ${DISPLAY}`;
      const k = Math.min(1, 128 / t.measureText(name).width);
      t.scale(k, k);
      t.shadowColor = CYAN; t.shadowBlur = 12 * this.s;
      t.fillStyle = WHITE;
      t.fillText(name, 0, 0);
    }), x, y);
  }

  /** Stehende Ziele leuchten, versenkte lassen nur ihren Schacht zurück */
  drawTargets(game) {
    game.physics.targets.forEach((t, i) => {
      const lit = game.multi, k = this.hitGlow[i];
      if (t.down) this.stamp(this.sprite('slot', 60, (g) => {
        g.fillStyle = '#020308'; g.beginPath(); g.roundRect(-6, -13, 11, 26, 3); g.fill();
        g.strokeStyle = rgba(AMBER, 0.85); g.lineWidth = 1.2; g.setLineDash([3, 2.5]); g.stroke();
        g.setLineDash([]); g.fillStyle = rgba(AMBER, 0.85); g.fillRect(-3, 9.5, 6, 1.6); // Oberkante schaut noch heraus
      }), t.x, t.y);
      else this.stamp(this.sprite(`target${lit}`, 60, (g) => {
        g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.roundRect(-2, -9, 13, 28, 4); g.fill();
        for (let y = 2; y > -LIFT; y--) { g.fillStyle = y > -3 ? '#3b2407' : '#7d4d0e'; g.beginPath(); g.roundRect(-6, -13 + y, 11, 26, 2.5); g.fill(); }
        g.shadowColor = AMBER; g.shadowBlur = (lit ? 18 : 12) * this.s;
        const f = g.createLinearGradient(-6, 0, 5, 0);
        f.addColorStop(0, lit ? '#fff' : '#ffc866'); f.addColorStop(0.5, lit ? '#ffe9bd' : '#e8911c'); f.addColorStop(1, lit ? '#ffc65c' : '#9c5a0c');
        g.fillStyle = f; g.beginPath(); g.roundRect(-6, -13 - LIFT, 11, 26, 2.5); g.fill();
        g.shadowBlur = 0; g.strokeStyle = lit ? '#fff' : '#ffe2ad'; g.lineWidth = 1.1; g.stroke();
      }), t.x, t.y);
      if (k) this.light(WHITE, 40, t.x, t.y - 4, k);
    });
  }

  /** Obsidian-Core: zwei gegenläufige Ringe, beim Aufladen schließt sich der äußere */
  drawCore(game) {
    const { g } = this, { x, y, r } = CORE, ball = game.balls.find((b) => b.held), k = ball ? 1 - ball.hold / HOLD : 0;
    const wants = game.mission.lamp === 'core' || game.mission.lamp === 'multi', idle = 0.45 + 0.25 * Math.sin(this.time * (wants ? 8 : 2.4));
    this.light(RED, 60, x, y, ball ? 0.6 + 0.4 * k : idle);
    if (ball) this.light(AMBER, 105, x, y, k * (0.6 + 0.4 * Math.sin(this.time * 40)));
    const spin = this.time * (ball ? 6 + 14 * k : 1.1);
    g.lineCap = 'round';
    for (const [R, dir, n, color, w] of [[r - 1, 1, 3, RED, 3], [r - 7, -1.5, 2, AMBER, 2]]) for (let i = 0; i < n; i++) {
      const a = spin * dir + i * TAU / n;
      g.strokeStyle = rgba(color, 0.3); g.lineWidth = w + 4; g.beginPath(); g.arc(x, y, R, a, a + TAU / n * 0.62); g.stroke();
      g.strokeStyle = color; g.lineWidth = w; g.stroke();
    }
    if (ball) { g.strokeStyle = WHITE; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r + 5, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke(); }
  }

  /** Satelliten und Gummi-Posts */
  drawPosts() {
    SATELLITES.forEach((c, i) => {
      const k = this.zap[i], z = k > 0.5 ? 1.16 : k > 0 ? 1.08 : 1;
      this.light(MAGENTA, 40, c.x, c.y, 0.45 + 0.55 * k);
      this.stamp(this.sprite(`satellite${z}${k > 0.4}`, 64, (g) => {
        g.scale(z, z);
        const disc = (y, r) => { g.beginPath(); g.arc(0, y, r, 0, TAU); };
        for (let q = 3; q > -LIFT; q--) { disc(q, c.r - 0.5); g.fillStyle = q > -3 ? '#1c1430' : '#3a2350'; g.fill(); }
        disc(-LIFT, c.r); g.fillStyle = k > 0.4 ? '#ffd3ea' : '#140d22'; g.fill();
        g.shadowColor = MAGENTA; g.shadowBlur = 9 * this.s; g.strokeStyle = MAGENTA; g.lineWidth = 2.6; disc(-LIFT, c.r - 1.4); g.stroke();
        g.fillStyle = MAGENTA; disc(-LIFT, 4); g.fill();
      }), c.x, c.y);
    });
    RUBBERS.forEach((c, i) => {
      const k = this.squash[i];
      if (k > 0) this.light(WHITE, 34, c.x, c.y, k);
      this.stamp(this.sprite(`rubber${k > 0.3}`, 44, (g) => {
        const disc = (y, r) => { g.beginPath(); g.arc(0, y, r, 0, TAU); };
        for (let q = 2; q > -LIFT; q--) { disc(q, c.r); g.fillStyle = q > -3 ? '#10141f' : '#262f45'; g.fill(); }
        g.shadowColor = WHITE; g.shadowBlur = (k > 0.3 ? 12 : 4) * this.s;
        disc(-LIFT, c.r); g.fillStyle = k > 0.3 ? '#fff' : '#c6d3ea'; g.fill();
        g.shadowBlur = 0; disc(-LIFT, c.r * 0.52); g.fillStyle = '#20293e'; g.fill();
        disc(-LIFT - 0.6, c.r * 0.22); g.fillStyle = '#e9f1ff'; g.fill();
      }), c.x, c.y);
    });
  }

  drawBanner(dt) {
    const b = this.banner, { g } = this;
    if (!b) return;
    b.t += dt;
    if (b.t >= b.life) { this.banner = null; return; }
    const into = Math.min(1, b.t / 0.16), out = Math.min(1, (b.life - b.t) / 0.25), a = Math.min(into, out), y = 500;
    g.globalAlpha = a;
    const half = 34 * a;
    g.fillStyle = 'rgba(5,6,13,.78)'; g.fillRect(24, y - half, 452, half * 2);
    g.fillStyle = b.color; g.fillRect(24, y - half - 2, 452, 2); g.fillRect(24, y + half, 452, 2);
    g.globalAlpha = 1;
    const slide = this.calm ? 0 : (1 - into) ** 2 * -150 + (1 - out) ** 2 * 150;
    this.stamp(this.sprite(`banner${b.text}${b.color}`, 440, (t) => {
      t.textAlign = 'center'; t.textBaseline = 'middle'; t.font = `800 74px ${DISPLAY}`;
      const k = Math.min(1, 410 / t.measureText(b.text).width);
      t.scale(k, k);
      t.shadowColor = b.color; t.shadowBlur = 20 * this.s; t.fillStyle = b.color; t.fillText(b.text, 0, 3);
      t.shadowBlur = 0; t.fillStyle = 'rgba(255,255,255,.88)'; t.fillText(b.text, 0, 1.5);
    }), MID + slide, y, a);
  }

  drawGates(game) {
    const { g } = this;
    GATES.forEach((o, i) => {
      const k = this.flap[i], mx = (o.bx - o.ax), my = (o.by - o.ay);
      const draw = (w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(o.bx, o.by - LIFT); g.lineTo(o.bx - mx * (1 - k * 0.35) + o.nx * k * 26, o.by - my * (1 - k * 0.35) - LIFT + o.ny * k * 26); g.stroke(); };
      draw(5, rgba(AMBER, 0.25)); draw(2, AMBER);
    });
    // Spinner: dreht sich um die Querachse, sichtbar ist nur seine wechselnde Höhe
    const h = 11 * Math.cos(game.spin * Math.PI);
    g.fillStyle = h > 0 ? rgba(CYAN, 0.75) : rgba(MAGENTA, 0.75);
    g.fillRect(SPINNER.x - 15, SPINNER.y - Math.abs(h), 30, Math.abs(h) * 2 + 1);
    g.strokeStyle = WHITE; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(SPINNER.x - SPINNER.half, SPINNER.y); g.lineTo(SPINNER.x + SPINNER.half, SPINNER.y); g.stroke();
  }

  shade() {
    return this.sprite('shade', 54, (g) => { const f = g.createRadialGradient(0, 0, 4, 0, 0, 19); f.addColorStop(0, 'rgba(0,0,0,.8)'); f.addColorStop(0.45, 'rgba(0,0,0,.45)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(-27, -27, 54, 54); });
  }
  chrome({ x, y }, multi) {
    this.stamp(this.sprite('ball', BALL * 2 + 4, (g) => {
      const r = BALL;
      g.save();
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
      // Chrom: heller Himmel, weicher dunkler Horizont, Widerschein vom Boden
      const f = g.createLinearGradient(-3, -r, 3, r);
      [[0, '#fbfdff'], [0.22, '#dfe9f8'], [0.4, '#9fb0cd'], [0.5, '#4a5878'], [0.57, '#131a2b'], [0.68, '#2c3a59'], [0.84, '#8ba3c8'], [1, '#d4e4fa']].forEach((c) => f.addColorStop(...c));
      g.fillStyle = f; g.fillRect(-r, -r, 2 * r, 2 * r);
      // Rundung: die Horizontlinie wölbt sich nach unten
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(0, -4.4, r * 0.84, 5, 0, 0, TAU); g.fill();
      const rim = g.createRadialGradient(-2.8, -3.4, r * 0.5, 0, 0, r);
      rim.addColorStop(0, 'rgba(6,10,20,0)'); rim.addColorStop(0.75, 'rgba(6,10,20,.22)'); rim.addColorStop(1, 'rgba(6,10,20,.85)');
      g.fillStyle = rim; g.fillRect(-r, -r, 2 * r, 2 * r);
      const spot = g.createRadialGradient(-3.6, -4.8, 0, -3.6, -4.8, 4.2);
      spot.addColorStop(0, '#fff'); spot.addColorStop(0.45, 'rgba(255,255,255,.95)'); spot.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = spot; g.fillRect(-r, -r, 2 * r, 2 * r);
      g.restore();
    }), x, y);
    // Die Farben der Umgebung spiegeln sich im unteren Rand.
    const near = (px, py, d) => Math.max(0, 1 - Math.hypot(x - px, y - py) / d);
    const pink = multi ? 0.9 : Math.max(near(262, 250, 210), near(122, 730, 120), near(376, 730, 120)), gold = Math.max(near(58, 560, 120), near(440, 560, 120));
    for (const [color, a] of [[MAGENTA, pink], [AMBER, gold], [CYAN, 0.9 - Math.max(pink, gold)]]) this.stamp(this.tint(color), x, y, a);
  }
  tint(color) {
    return this.sprite(`tint${color}`, BALL * 2 + 4, (g) => {
      g.lineCap = 'round';
      for (const [w, a] of [[5, 0.25], [2.6, 0.5], [1.1, 0.95]]) { g.strokeStyle = rgba(color, a); g.lineWidth = w; g.beginPath(); g.arc(0, 0, BALL - 2.6, 0.35, Math.PI - 0.75); g.stroke(); }
    });
  }

  /** Schweif als ein zusammenhängendes, spitz zulaufendes Band statt vieler Einzelstücke */
  trail(p, dt, game) {
    const { g } = this, up = p.b.rail ? LIFT * 1.5 : 0;
    let t = this.trails.get(p.b);
    if (!t) this.trails.set(p.b, t = []);
    const head = { x: p.x, y: p.y - up, at: this.time };
    // Sprung, etwa beim Einsetzen einer Kugel: kein Strich quer über den Tisch
    if (t.length && Math.hypot(t[0].x - head.x, t[0].y - head.y) > 130) t.length = 0;
    if (dt) t.unshift(head);
    while (t.length && this.time - t.at(-1).at > TAIL) t.pop();
    const heat = Math.min(1, Math.max(0, (Math.hypot(p.b.vx, p.b.vy) - 300) / 800));
    if (!heat || t.length < 3) return;
    const color = game.multi ? '#ff7ac4' : CYAN, end = t.at(-1);
    const left = [], right = [];
    t.forEach((q, i) => {
      const a = t[Math.max(0, i - 1)], b = t[Math.min(t.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = 1 - (this.time - q.at) / TAIL;
      const nx = -(b.y - a.y) / l * k, ny = (b.x - a.x) / l * k;
      left.push([q.x, q.y, nx, ny]); right.unshift([q.x, q.y, -nx, -ny]);
    });
    const smooth = (pts, w, first) => pts.forEach(([x, y, nx, ny], i) => {
      const px = x + nx * w, py = y + ny * w;
      if (!i) { if (first) g.moveTo(px, py); else g.lineTo(px, py); return; }
      const [ox, oy, mx, my] = pts[i - 1], qx = ox + mx * w, qy = oy + my * w;
      g.quadraticCurveTo(qx, qy, (qx + px) / 2, (qy + py) / 2);
      if (i === pts.length - 1) g.lineTo(px, py);
    });
    g.globalCompositeOperation = 'lighter';
    for (const [w, a, c] of [[BALL * 1.25, 0.22, color], [BALL * 0.8, 0.38, color], [BALL * 0.32, 0.55, WHITE]]) {
      const f = g.createLinearGradient(head.x, head.y, end.x, end.y);
      f.addColorStop(0, rgba(c, a * heat)); f.addColorStop(0.5, rgba(c, a * heat * 0.4)); f.addColorStop(1, rgba(c, 0));
      g.fillStyle = f;
      g.beginPath(); smooth(left, w, true); smooth(right, w, false); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    this.light(color, 34, p.x, p.y - up, heat * 0.6);
  }

  drawBumpers(game) {
    const { g } = this, wanted = game.mission.lamp === 'bumper' ? 0.35 * (0.5 + 0.5 * Math.sin(this.time * 8)) : 0;
    BUMPERS.forEach((b, i) => {
      const color = BUMPER_COLORS[i];
      const k = this.pop[i], step = Math.round(Math.sin(k * Math.PI * 0.62) * (POP.length - 1)), z = POP[step], size = (b.r * 2 + 30) * z;
      this.light(color, 74, b.x, b.y, 0.32 + wanted + 0.68 * k);
      this.stamp(this.sprite(`bumper${color}${step}`, size, (t) => {
        t.scale(z, z);
        const r = b.r, disc = (y, rr) => { t.beginPath(); t.arc(0, y, rr, 0, TAU); };
        for (let q = 5; q > -LIFT; q--) { disc(q, r - 1); const v = (5 - q) / 13; t.fillStyle = `rgb(${18 + 30 * v},${16 + 18 * v},${34 + 40 * v})`; t.fill(); }
        const top = t.createRadialGradient(-8, -LIFT - 10, 2, 0, -LIFT, r);
        top.addColorStop(0, '#39466e'); top.addColorStop(0.55, '#121730'); top.addColorStop(1, '#090c18');
        disc(-LIFT, r); t.fillStyle = top; t.fill();
        t.shadowColor = color; t.shadowBlur = 11 * this.s;
        t.strokeStyle = color; t.lineWidth = 3; disc(-LIFT, r - 2); t.stroke();
        t.lineWidth = 1.8; disc(-LIFT, r * 0.56); t.stroke();
        // Kompassrose in der Mitte
        t.fillStyle = color;
        t.beginPath();
        for (let q = 0; q < 8; q++) { const a = q * TAU / 8 - Math.PI / 2, rr = q % 2 ? 3 : 11; t.lineTo(Math.cos(a) * rr, Math.sin(a) * rr - LIFT); }
        t.closePath(); t.fill();
        t.shadowBlur = 0;
        t.strokeStyle = 'rgba(255,255,255,.6)'; t.lineWidth = 1.6; t.lineCap = 'round';
        t.beginPath(); t.arc(0, -LIFT, r * 0.79, -2.7, -1.6); t.stroke();
      }), b.x, b.y);
      if (k <= 0) return;
      g.globalCompositeOperation = 'lighter';
      this.stamp(this.rays(color), b.x, b.y - LIFT, k);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = k;
      g.fillStyle = WHITE; g.beginPath(); g.arc(b.x, b.y - LIFT, b.r * 0.56, 0, TAU); g.fill();
      g.strokeStyle = WHITE; g.lineWidth = 3.4; g.beginPath(); g.arc(b.x, b.y - LIFT, b.r * z, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    });
  }

  /** Strahlenkranz für den Lichtblitz */
  rays(color) {
    return this.sprite(`rays${color}`, 230, (g) => {
      const f = g.createRadialGradient(0, 0, 24, 0, 0, 112);
      f.addColorStop(0, rgba(color, 0.75)); f.addColorStop(1, rgba(color, 0));
      g.fillStyle = f; g.beginPath();
      for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + 0.1, w = i % 2 ? 0.035 : 0.07, R = i % 2 ? 80 : 112; g.moveTo(0, 0); g.lineTo(Math.cos(a - w) * R, Math.sin(a - w) * R); g.lineTo(Math.cos(a + w) * R, Math.sin(a + w) * R); g.closePath(); }
      g.fill();
    });
  }

  drawSlings() {
    const { g } = this;
    SLINGS.forEach((o, i) => {
      const k = this.slap[i];
      if (k <= 0) return;
      const m = i ? -1 : 1, wave = Math.sin(k * 9) * k, mx = (o.a[0] + o.c[0]) / 2 + m * wave * 13, my = (o.a[1] + o.c[1]) / 2 - wave * 7 - LIFT;
      const cx = (o.a[0] + o.b[0] + o.c[0]) / 3, cy = (o.a[1] + o.b[1] + o.c[1]) / 3;
      this.light(VIOLET, 105, cx, cy, k);
      g.globalAlpha = k;
      g.lineJoin = 'round';
      g.beginPath(); trace(g, [o.a, o.b, o.c].map(([x, y]) => [x, y - LIFT]), true);
      g.fillStyle = rgba(k > 0.7 ? WHITE : VIOLET, 0.6); g.fill();
      g.strokeStyle = WHITE; g.lineWidth = 2; g.stroke();
      // Das Gummi schwingt nach
      for (const [w, c] of [[7, rgba(VIOLET, 0.5)], [3, WHITE]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(o.a[0], o.a[1] - LIFT); g.quadraticCurveTo(mx, my, o.c[0], o.c[1] - LIFT); g.stroke(); }
      g.globalAlpha = 1;
    });
  }

  drawFlippers(game) {
    const { g } = this, { length: L, base, tip } = FLIPPER, lean = Math.asin((base - tip) / L);
    const shape = () => { g.beginPath(); g.arc(0, 0, base, Math.PI / 2 + lean, -Math.PI / 2 - lean); g.arc(L, 0, tip, -Math.PI / 2 - lean, Math.PI / 2 + lean); g.closePath(); };
    for (const f of game.physics.flippers) {
      const color = game.tilt ? '#5b6478' : f.on ? '#ff8a6e' : FLIPPER_RED;
      const pose = (dy) => { g.save(); g.translate(f.x, f.y + dy); g.scale(-f.side, 1); g.rotate(f.angle); };
      // Weicher Schatten: drei Lagen, nach außen blasser
      g.save(); g.translate(f.x + 6, f.y + 12); g.scale(-f.side, 1); g.rotate(f.angle); shape();
      g.lineJoin = 'round'; g.fillStyle = 'rgba(0,0,0,.4)'; g.fill();
      for (const w of [5, 11]) { g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = w; g.stroke(); }
      g.restore();
      for (let k = 1; k >= -LIFT + 2; k -= 2) { pose(k); shape(); g.fillStyle = `rgb(${54 - k * 4},${10 - k},${14 - k})`; g.fill(); g.restore(); }
      pose(-LIFT);
      shape();
      // Rotes Glas mit heller Fassung, wie auf dem Cover
      const body = g.createLinearGradient(0, -base, 0, base);
      body.addColorStop(0, game.tilt ? '#3a4152' : f.on ? '#ff9a7c' : '#ff5f52');
      body.addColorStop(0.55, game.tilt ? '#252b38' : f.on ? '#e8382f' : '#b9151c');
      body.addColorStop(1, game.tilt ? '#171b24' : '#5c070f');
      g.fillStyle = body; g.fill();
      g.strokeStyle = rgba(color, 0.34); g.lineWidth = 7; g.stroke();
      g.strokeStyle = game.tilt ? color : '#ffd9d2'; g.lineWidth = 1.6; g.stroke();
      // Lichtkante im Glas und Gelenk
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(6, -base * 0.5); g.lineTo(L - 6, -tip * 0.4); g.stroke();
      g.fillStyle = color; g.beginPath(); g.arc(0, 0, 4.4, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 1.8, 0, TAU); g.fill();
      g.restore();
    }
  }

  /** Kolben mit Feder, links daneben die Energie in zwölf Stufen */
  drawPlunger(game) {
    const { g } = this, pull = game.charge * 34, top = LANE.rest + BALL + 2 + pull;
    g.strokeStyle = '#8fa6cc'; g.lineWidth = 2; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i <= 12; i++) g.lineTo(LANE.x + (i % 2 ? 9 : -9), top + 8 + (H - top - 6) * i / 12);
    g.stroke();
    g.fillStyle = '#22304f'; g.fillRect(LANE.x - 13, top, 26, 8);
    g.fillStyle = CYAN; g.fillRect(LANE.x - 13, top, 26, 2);
    if (!game.charge) return;
    const steps = Math.ceil(game.charge * 12), full = game.charge >= 1 && Math.sin(this.time * 30) > 0;
    for (let i = 0; i < 12; i++) {
      const c = i < 5 ? CYAN : i < 9 ? AMBER : MAGENTA;
      g.fillStyle = i < steps ? (full ? WHITE : c) : 'rgba(255,255,255,.08)';
      g.fillRect(LANE.left + 6, 842 - i * 15, 5, 11);
      g.fillRect(LANE.right - 11, 842 - i * 15, 5, 11);
    }
    this.light(steps > 9 ? MAGENTA : steps > 5 ? AMBER : CYAN, 60, LANE.x, LANE.rest, game.charge * 0.8);
  }

  drawFx() {
    const { g, fx } = this;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const p of fx.sparks) {
      g.globalAlpha = 1 - p.t / p.life;
      g.strokeStyle = p.color; g.lineWidth = 1.9;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022); g.stroke();
    }
    for (const r of fx.rings) {
      const k = r.t / r.life;
      g.globalAlpha = (1 - k) ** 1.4;
      g.strokeStyle = r.color; g.lineWidth = 1 + 4 * (1 - k);
      g.beginPath(); g.arc(r.x, r.y, r.from + (r.to - r.from) * (1 - (1 - k) ** 3), 0, TAU); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    g.textAlign = 'center';
    for (const t of fx.texts) {
      const k = t.t / t.life;
      g.globalAlpha = Math.min(1, (1 - k) * 2.2);
      g.font = `800 ${t.big ? 34 : t.small ? 16 : 21}px ${DISPLAY}`;
      const y = t.y - 16 - 34 * (1 - (1 - k) ** 2), half = g.measureText(t.text).width / 2, x = Math.max(24 + half, Math.min(474 - half, t.x));
      g.lineWidth = 4; g.strokeStyle = 'rgba(5,7,14,.85)'; g.lineJoin = 'round'; g.strokeText(t.text, x, y);
      g.fillStyle = t.big ? AMBER : WHITE; g.fillText(t.text, x, y);
    }
    g.globalAlpha = 1;
  }

  /** Neonblitz über alles und Rütteln in ganzen Bildpunkten */
  drawTable(dt) {
    const { g, bright } = this;
    if (bright.t > 0) {
      g.globalAlpha = (bright.t / bright.life) ** 2 * (this.calm ? 0.15 : 0.55);
      g.fillStyle = bright.color; g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      bright.t -= dt;
    }
    const n = this.shake;
    this.shake = n < 0.6 ? 0 : n * Math.exp(-9 * dt);
    const to = n ? `translate(${Math.round((Math.random() - 0.5) * 2 * n)}px, ${Math.round((Math.random() - 0.5) * 2 * n)}px)` : '';
    if (to !== this.moved) { this.canvas.style.transform = to; this.moved = to; }
  }
}
