// Eine einzige undurchsichtige Zeichenfläche. Boden und Gegenstände sind vorberechnete Bilder,
// das Licht entsteht klein und wird einmal je Bild über die Szene multipliziert.
import { TAU, clamp, lerp } from './world.js';
import { Sprites, surface, glow, rgba, oval, poly, line, box, fade, INK } from './sprites.js';
import * as fig from './figures.js';
import { Ground, CHUNK } from './ground.js';
import { plateAt } from './combat.js';
import { Particles } from './particles.js';

const COARSE = 4; // Welteinheiten je Lichtpixel
const CONE = 300;
const FOE = { slime: fig.slime, magma: fig.slime, zapper: fig.zapper, cleaner: fig.cleaner, frost: fig.frost, turret: fig.turret, bot: fig.bot };
const BURN = { ice: '#9fe9ff', slag: '#ff7a3c', gold: '#ffd27a' };

/** Scheinwerferkegel nach rechts, einmal berechnet */
const beam = (() => {
  const S = 192, [c, g] = surface(S, S), d = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = (y - S / 2) / (S / 2), a = Math.abs(Math.atan2(v, u * 1.55)), edge = clamp((0.52 - a) / 0.3, 0, 1), far = clamp(1 - Math.hypot(u, v * 0.6), 0, 1), n = (y * S + x) * 4;
    d.data[n] = 255; d.data[n + 1] = 232; d.data[n + 2] = 190;
    d.data[n + 3] = 255 * edge * edge * (3 - 2 * edge) * far ** 1.25 * clamp(u * 14, 0, 1);
  }
  g.putImageData(d, 0, 0);
  return c;
})();
const shroud = (() => { const [c, g] = surface(128, 128), f = g.createRadialGradient(64, 64, 26, 64, 64, 90); f.addColorStop(0, 'rgba(0,0,8,0)'); f.addColorStop(1, 'rgba(0,0,8,.62)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); return c; })();

const TALL = new Set(['tower', 'ship', 'dish', 'bench', 'antenna', 'crystal', 'mushroom', 'glacier', 'shelf', 'pipe', 'furnace', 'server', 'icicle']);
const FLAT = new Set(['pebble', 'snow', 'slag', 'duct']);

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.fx = new Particles();
    this.budget = 4e6;
    this.cam = { x: 0, y: 0 };
    this.world = null;
    this.shake = 0;
    this.dawn = 0;
    this.ambient = [90, 90, 130];
    this.touch = false;
    this.calm = false;
    [this.dark, this.l] = surface(8, 8, true);
    this.resize();
  }

  /** Neuer Sektor: anderer Boden, andere Stimmung */
  enter(game) {
    if (this.world !== game.world) {
      this.world = game.world;
      this.ground = new Ground(game.world);
      this.chunks.clear();
    }
    this.def = game.def;
    this.dawn = game.lit ? 1 : 0;
    this.ambient = [...this.zone(game.player).ambient];
    this.jump(game.player);
  }
  zone(p) { return this.world.zones[this.world.zoneAt(p.x, p.y)]; }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(this.budget / (w * h)));
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.css = Math.max(0.92, Math.sqrt((w * h) / 640000)); // CSS-Pixel je Welteinheit
    this.k = this.css * dpr;
    this.vw = w / this.css;
    this.vh = h / this.css;
    this.dark.width = Math.ceil(this.vw / COARSE) + 1;
    this.dark.height = Math.ceil(this.vh / COARSE) + 1;
    this.sprites = new Sprites(this.k);
    this.chunks = new Map();
    // Mindestens das Sichtbare plus Rand, sonst am Rechner bis 160 MB und am Handy bis 64 MB Bildspeicher
    const memory = matchMedia('(pointer: coarse)').matches ? 1.6e7 : 4e7;
    this.keep = Math.max((Math.ceil(this.vw / CHUNK) + 2) * (Math.ceil(this.vh / CHUNK) + 2), Math.floor(memory / (CHUNK * this.k) ** 2));
  }
  /** Rechner kommt nicht mit: weniger Pixel */
  relax() { if (this.budget < 1.1e6) return false; this.budget = Math.min(this.budget, this.canvas.width * this.canvas.height) * 0.62; this.resize(); return true; }

  toWorld(px, py) { return { x: this.cam.x + (px / innerWidth - 0.5) * this.vw, y: this.cam.y + (py / innerHeight - 0.5) * this.vh }; }
  jump(p) { this.cam.x = p.x; this.cam.y = p.y - 30; this.clampCam(); }
  clampCam() {
    const { vw, vh, cam, world: { w, h } } = this;
    cam.x = vw > w ? w / 2 : clamp(cam.x, vw / 2, w - vw / 2);
    cam.y = vh > h ? h / 2 : clamp(cam.y, vh / 2, h - vh / 2);
  }

  chunk(i, j) {
    const key = j * 100 + i;
    let c = this.chunks.get(key);
    if (c) { this.chunks.delete(key); this.chunks.set(key, c); return c; }
    const k = this.k, px = Math.round(i * CHUNK * k), py = Math.round(j * CHUNK * k);
    const [image, g] = surface(Math.round((i + 1) * CHUNK * k) - px, Math.round((j + 1) * CHUNK * k) - py, true);
    g.setTransform(k, 0, 0, k, -px, -py);
    this.ground.paint(g, i, j);
    c = { image, px, py };
    this.chunks.set(key, c);
    if (this.chunks.size > this.keep) this.chunks.delete(this.chunks.keys().next().value);
    return c;
  }

  follow(game, dt) {
    const p = game.player, f = game.cut?.focus, talk = game.mode === 'talk' ? this.vh * 0.1 : 0;
    const tx = f ? f.x : p.x + p.vx * 0.22 + Math.cos(p.look) * 16, ty = (f ? f.y : p.y - 24 + p.vy * 0.16 + Math.sin(p.look) * 12) + talk;
    const k = 1 - Math.exp(-(f ? 2.6 : 5.5) * dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.clampCam();
  }

  draw(game, dt, ui = true) {
    const { g, k, vw, vh, fx, canvas } = this, t = game.t;
    this.follow(game, dt);
    fx.update(dt);
    this.shake = Math.max(0, this.shake - dt * 22);
    const amp = this.calm ? 0 : this.shake * k * 0.5;
    // Kamera und Wackeln in ganzen Gerätepixeln, damit der Boden 1:1 kopiert wird
    const ox = Math.round((this.cam.x - vw / 2) * k + Math.sin(t * 71) * amp), oy = Math.round((this.cam.y - vh / 2) * k + Math.cos(t * 83) * amp);
    const x0 = ox / k, y0 = oy / k;
    const see = (x, y, r) => x > x0 - r && x < x0 + vw + r && y > y0 - r && y < y0 + vh + r;
    const world = () => g.setTransform(k, 0, 0, k, -ox, -oy);

    // 1. Boden
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    const { w: W, h: H } = this.world, { def, save } = game;
    const i0 = Math.max(0, Math.floor(x0 / CHUNK)), i1 = Math.min(Math.ceil(W / CHUNK) - 1, Math.floor((x0 + vw) / CHUNK)), j0 = Math.max(0, Math.floor(y0 / CHUNK)), j1 = Math.min(Math.ceil(H / CHUNK) - 1, Math.floor((y0 + vh) / CHUNK));
    if (vw > W || vh > H) { g.fillStyle = '#05060c'; g.fillRect(0, 0, canvas.width, canvas.height); }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = this.chunk(i, j); g.drawImage(c.image, c.px - ox, c.py - oy); }
    this.prefetch(i0, i1, j0, j1, !ui || game.mode !== 'play');

    // 2. Alles, was steht oder läuft, von hinten nach vorn
    const list = [], lights = [], p = game.player, cut = game.cut;
    const lit = (x, y, color, r, a, halo = 0.46) => { if (see(x, y, r)) lights.push([x, y, color, r, a, halo]); };
    const fly = cut?.type === 'fly' ? (cut.t < 1.3 ? (cut.t / 1.3) ** 2.4 : clamp(1 - (cut.t - 1.3) / 1.1, 0, 1) ** 2) * 520 : 0;
    for (const o of this.world.props) {
      if (!see(o.x, o.y, 340)) continue;
      const s = this.sprites.get(o.t, o.v, o.t === 'tower' && this.dawn > 0);
      if (o.light) {
        const [color, r, a, up] = o.light, wave = o.t === 'post' ? (Math.sin(t * 31 + o.x) * Math.sin(t * 17 + o.y) > 0.25 ? 1 : 0.25) : o.t === 'furnace' || o.t === 'slag' ? 0.8 + 0.2 * Math.sin(t * 5 + o.x) : 0.92 + 0.08 * Math.sin(t * 1.7 + o.x);
        lit(o.x + (o.t === 'lantern' ? 11 : 0), o.y - up, color, r, a * wave);
        if ((o.t === 'post' || o.t === 'pipe') && Math.random() < dt * (o.t === 'pipe' ? 0.35 : 0.9)) fx.burst({ x: o.x + 18, y: o.y - (o.t === 'pipe' ? 30 : 6), color: 'amber', n: 4, speed: 70 });
        if (o.t === 'vent' && Math.random() < dt * 7) fx.steam({ x: o.x, y: o.y - 8 });
      }
      if (FLAT.has(o.t)) { this.stamp(g, s, o, ox, oy); continue; }
      list.push([o.t === 'arches' ? o.y - 60 : o.y, () => {
        let a = 1;
        if (TALL.has(o.t)) {
          const hide = p.y < o.y - 4 && p.y > o.y - s.up * 0.95 && Math.abs(p.x - o.x) < s.half * 0.75;
          o.a = lerp(o.a ?? 1, hide ? 0.42 : 1, 1 - Math.exp(-10 * dt));
          a = o.a > 0.99 ? 1 : o.a;
        }
        if (a < 1) g.globalAlpha = a;
        this.stamp(g, s, o, ox, oy + (o.t === 'ship' ? fly * k : 0));
        g.globalAlpha = 1;
      }]);
    }
    const put = (o, draw, r = 60) => { if (see(o.x, o.y, r)) list.push([o.y, () => { world(); g.translate(o.x, o.y); draw(); }]); };
    const still = (o, name, v, on, r = 60) => { if (see(o.x, o.y, r)) list.push([o.y, () => this.stamp(g, this.sprites.get(name, v, on), o, ox, oy)]); };
    for (const m of def.machines) {
      const on = def.on(game, m);
      still(m, m.kind, m.v || 0, on, 130);
      const color = on ? { relay: INK.amber, node: INK.ice, valve: INK.green, terminal: INK.gold }[m.kind] : { relay: INK.red, node: '#5f9ac8', valve: INK.red, terminal: INK.ice }[m.kind];
      lit(m.x, m.y - (m.kind === 'relay' ? 60 : 48), color, on ? (m.kind === 'relay' ? 330 : 190) : 90, on ? 1 : 0.5 + 0.3 * Math.sin(t * 3));
    }
    for (const c of game.caches) { still(c, 'chest', 0, c.open); if (!c.open) lit(c.x, c.y - 14, INK.gold, 80, 0.55 + 0.2 * Math.sin(t * 2.2)); }
    for (const l of def.logs) { const read = save.logs.includes(l.id); still(l, 'log', 0, read, 80); lit(l.x, l.y - 32, read ? INK.green : '#8fe6ff', read ? 70 : 120, read ? 0.5 : 0.75 + 0.2 * Math.sin(t * 2.6)); }
    for (const c of game.crates) if (!c.broken) still(c, 'crate', 0, false);
    game.items.forEach((o, i) => {
      put(o, () => fig.things[o.kind](g, t + i, o));
      const [color, r] = { orb: [INK.amber, 125], moss: [INK.green, 64], mug: [INK.amber, 60], lens: [INK.ice, 130], core: [INK.teal, 90], coal: [INK.magma, 120], module: [INK.red, 100] }[o.kind];
      lit(o.x, o.y - 14, color, r, 0.8);
    });
    for (const o of game.loot) if (o.t < 54 || Math.sin(o.t * 18) > 0) { put(o, () => { if (o.kind === 'cell') fig.cell(g, o.z); else { if (o.worth > 1) g.scale(1.3, 1.3); fig.scrap(g, o.v, o.z); } }); if (o.kind === 'cell') lit(o.x, o.y - 10, INK.green, 46, 0.7); else if (o.worth > 1) lit(o.x, o.y - 8, INK.gold, 40, 0.5); }
    const happy = game.lit;
    for (const n of game.folk) { put(n, () => fig.person(g, n.id, t, game.talk?.who === n.id ? 'joy' : n.id === 'piep' && !happy ? 'ouch' : happy ? 'heart' : null)); lit(n.x, n.y - 22, INK.amber, 125, 0.8, 0.2); }
    if (game.pal && !fly) { const c = game.pal; put(c, () => { fig.person(g, 'piep', t, happy ? 'heart' : c.lineT ? 'joy' : null); if (save.tools.gun) { box(g, -4, -14, 8, 5, 1.6, '#6a739a', '#1f2236', 1); oval(g, 0, -9, 2, 2, '#ff5d4a'); } }); lit(c.x, c.y - 24, INK.amber, 105, 0.5, 0.1); }
    for (const e of game.enemies) {
      if (e.dead) continue;
      if (e.boss) {
        e.t = t; e.mood = happy && e.mode === 'friend' ? 'heart' : null;
        put(e, () => fig.boss[e.kind](g, e), 130);
        lit(e.x, e.y - 34, e.mode === 'friend' ? INK.green : e.phase ? [INK.violet, INK.ice, INK.magma][e.phase - 1] : INK[e.glow], 160, 0.75);
        continue;
      }
      put(e, () => { if (e.slow > 0 && !e.flash) g.globalAlpha = 0.85; FOE[e.kind](g, e, t); }, 110);
      const hot = e.warn > 0 || ['aim', 'rush', 'track', 'lock', 'fire'].includes(e.mode);
      lit(e.x, e.y - (e.kind === 'frost' || e.kind === 'turret' ? 26 : 9), e.slow > 0 ? INK.ice : hot ? INK.red : INK[e.color], hot ? 105 : e.gel ? 74 : 60, 0.62);
    }
    const beamT = cut?.type === 'beam' ? cut.t : -1;
    if (!fly || cut.t > 2.2) put(p, () => {
      if (beamT >= 0) { const u = beamT < 1.2 ? clamp(1 - (beamT - 0.5) / 0.6, 0, 1) : clamp((beamT - 1.4) / 0.5, 0, 1); if (u <= 0) return; g.globalAlpha = u; g.translate(0, -(1 - u) * 34); g.scale(0.35 + 0.65 * u, 1 + (1 - u) * 0.6); }
      fig.rover(g, { t, look: cut?.type === 'repair' ? Math.PI / 2 : p.look, roll: p.roll, speed: Math.hypot(p.vx, p.vy), mood: this.mood(game), swing: p.swing, safe: beamT >= 0 || game.mode !== 'play' || p.dash ? 0 : p.safe, level: save.upgradeTiers.pulse, mag: save.upgradeTiers.magnet > 0, emp: save.tools.emp, frost: save.tools.frost, hammer: p.hammer, slow: p.slow > 0 });
      g.globalAlpha = 1;
    });
    for (const o of def.gates) {
      if (!see(o.x, o.y, 150)) continue;
      const shut = game.gates.includes(o);
      for (const s of [-1, 1]) { const x = o.x + (o.vertical ? 0 : s * (o.half - 4)), y = o.y + (o.vertical ? s * (o.half - 4) : 0); list.push([y + 2, () => { world(); g.translate(x, y); this.post(g, o, game); }]); }
      if (shut) lit(o.x, o.y - 20, INK.red, 160, 0.6);
    }
    for (const s of game.shots) { const [color, r] = { emp: [INK.ice, 130], frost: [INK.ice, 110], gun: [INK.amber, 50], ice: [INK.ice, 64], spark: [INK.red, 44] }[s.kind]; lit(s.x, s.y - 10, color, r, 0.85); }
    for (const h of def.hazards || []) { const u = plateAt(h, t); if (u.state !== 'off') lit(h.x, h.y, u.state === 'hot' ? INK.magma : INK.gold, 150, u.state === 'hot' ? 0.95 : 0.25 + 0.4 * u.u, 0.2); }
    for (const f of game.fields) if (f.kind === 'puddle') lit(f.x, f.y, INK.magma, f.r * 3.2, 0.7 * clamp((f.life - f.t) * 2, 0, 1), 0.3); else if (f.kind === 'drop' && f.t > f.warn) lit(f.x, f.y - 6, BURN[f.look], 130, 1 - (f.t - f.warn) / 0.35);

    list.sort((a, b) => a[0] - b[0]);
    world();
    fx.drawDust(g);
    for (const [, draw] of list) draw();

    // 3. Licht
    this.light(game, lights, x0, y0, dt);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(this.dark, 0, 0, this.dark.width * COARSE * k, this.dark.height * COARSE * k);

    // 4. Leuchtendes
    world();
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, color, r, a, halo] of lights) { const s = r * 0.29; g.globalAlpha = a * halo; g.drawImage(glow(color), x - s, y - s, s * 2, s * 2); }
    this.motes(g, game, x0, y0);
    this.signals(g, game, t);
    fx.drawLight(g);
    if (this.dawn > 0) this.lighthouse(g, t);
    if (fly > 1) { const { x, y } = def.ship; g.globalAlpha = 0.9; const s = 70 + Math.random() * 14; g.drawImage(glow(INK.amber), x - s, y - fly - s * 0.7, s * 2, s * 2); }
    if (beamT >= 0) {
      const u = Math.sin(clamp(beamT < 1.2 ? beamT / 1.2 : (beamT - 1.2) / 0.9, 0, 1) * Math.PI);
      g.globalAlpha = u; g.fillStyle = fade(g, p.x - 26, 0, p.x + 26, 0, 'rgba(114,224,255,0)', 'rgba(190,244,255,.9)', 'rgba(114,224,255,0)'); g.fillRect(p.x - 26, y0, 52, p.y + 6 - y0);
      g.drawImage(glow(INK.ice), p.x - 70, p.y - 46, 140, 80);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    // 5. Hinweise
    if (fly) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = clamp(1 - Math.abs(cut.t - 1.3) / 0.45, 0, 1); g.fillStyle = '#05060c'; g.fillRect(0, 0, canvas.width, canvas.height); g.globalAlpha = 1; world(); }
    fx.drawHearts(g);
    if (ui) this.hints(g, game, t, x0, y0);
  }

  stamp(g, s, o, ox, oy) {
    const k = this.k, x = Math.round(o.x * k) - ox, y = Math.round(o.y * k) - oy;
    if (o.flip) { g.setTransform(-1, 0, 0, 1, x, y); g.drawImage(s.image, -s.ax, -s.ay); } else { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(s.image, x - s.ax, y - s.ay); }
  }
  /**
   * Zeichnet je Bild höchstens eine Kachel im Voraus, damit beim Fahren nichts stockt.
   * In Menü und Gesprächen ist Zeit für den Rest der Karte, soweit der Speicher reicht.
   */
  prefetch(i0, i1, j0, j1, all) {
    const cols = Math.ceil(this.world.w / CHUNK), rows = Math.ceil(this.world.h / CHUNK), pad = all && this.keep >= cols * rows ? 9 : 1;
    this.busy = false;
    if (pad === 1 && this.keep < (i1 - i0 + 3) * (j1 - j0 + 3)) return;
    for (let j = Math.max(0, j0 - pad); j <= Math.min(rows - 1, j1 + pad); j++) {
      for (let i = Math.max(0, i0 - pad); i <= Math.min(cols - 1, i1 + pad); i++) {
        if (!this.chunks.has(j * 100 + i)) { this.chunk(i, j); this.busy = true; return; }
      }
    }
  }

  mood(game) {
    const p = game.player;
    if (p.ouch > 0) return 'ouch';
    if (p.love > 0) return 'heart';
    if (p.ask > 0 || (game.talk?.who === 'rover' && game.mode === 'talk')) return 'ask';
    if (p.focus > 0) return 'focus';
    if (p.joy > 0) return 'joy';
    return game.save.hp <= 2 ? 'low' : 'normal';
  }

  light(game, lights, x0, y0, dt) {
    const l = this.l, { width: w, height: h } = this.dark, zone = this.zone(this.cam).ambient, p = game.player, { tower, look } = game.def;
    const goal = game.lit ? 1 : 0;
    this.dawn += clamp(goal - this.dawn, -dt * 2, dt * 0.35);
    for (let i = 0; i < 3; i++) this.ambient[i] += (zone[i] - this.ambient[i]) * (1 - Math.exp(-1.8 * dt));
    const c = this.ambient.map((v, i) => Math.round(v + [62, 50, 46][i] * this.dawn));
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'source-over';
    l.globalAlpha = 1;
    l.fillStyle = `rgb(${c.join(',')})`;
    l.fillRect(0, 0, w, h);
    l.drawImage(shroud, 0, 0, w, h);
    l.globalCompositeOperation = 'lighter';
    l.setTransform(1 / COARSE, 0, 0, 1 / COARSE, -x0 / COARSE, -y0 / COARSE);
    if (look.sky === 'aurora') {
      // Polarlicht: breite Bänder, die langsam über den Boden wandern. Im kleinen Lichtbild kostet das fast nichts.
      for (let i = 0; i < 7; i++) {
        const x = x0 + ((i * 260 + game.t * (12 + i * 3)) % (this.vw + 700)) - 350, y = y0 + this.vh * (0.2 + 0.6 * Math.sin(i * 1.7 + game.t * 0.11) ** 2);
        l.globalAlpha = 0.36 + 0.16 * Math.sin(game.t * 0.6 + i * 2);
        l.drawImage(glow(['#3dffb0', '#58d8ff', '#b07aff'][i % 3]), x - 330, y - 150, 660, 300);
      }
    }
    for (const [x, y, color, r, a] of lights) { l.globalAlpha = a; l.drawImage(glow(color), x - r, y - r * 0.8, r * 2, r * 1.75); }
    if (game.cut?.type !== 'beam' && game.cut?.type !== 'fly') {
      l.globalAlpha = 0.62;
      l.drawImage(glow('#ffe6c0'), p.x - 105, p.y - 95, 210, 170);
      l.globalAlpha = 0.95;
      l.translate(p.x, p.y - 14);
      l.scale(1, 0.86);
      l.rotate(p.look);
      l.drawImage(beam, 6, -CONE / 2, CONE, CONE);
    }
    if (this.dawn > 0) {
      l.setTransform(1 / COARSE, 0, 0, 1 / COARSE, -x0 / COARSE, -y0 / COARSE);
      l.globalAlpha = this.dawn * 0.9;
      l.drawImage(glow('#ffd9a0'), tower.x - 560, tower.y - 420, 1120, 840);
      for (const s of [0, Math.PI]) { const a = game.t * 0.55 + s; for (const d of [300, 560, 820]) { const x = tower.x + Math.cos(a) * d, y = tower.y + Math.sin(a) * d * 0.62, r = 90 + d * 0.24; l.drawImage(glow('#ffd9a0'), x - r, y - r * 0.7, r * 2, r * 1.4); } }
    }
  }
  lighthouse(g, t) {
    const { tower } = this.def, x = tower.x, y = tower.y - 263, a0 = t * 0.55;
    g.globalAlpha = this.dawn;
    g.drawImage(glow('#ffe0a0'), x - 190, y - 190, 380, 380);
    for (const s of [0, Math.PI]) {
      const at = (a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5 + d * 0.1], a = a0 + s, L = 1250, [ex, ey] = at(a, L);
      g.globalAlpha = this.dawn * 0.5;
      for (const w of [0.13, 0.07]) poly(g, [[x, y], at(a - w, L), at(a + w, L)], fade(g, x, y, ex, ey, 'rgba(255,232,180,.62)', 'rgba(255,205,130,.2)', 'rgba(255,190,110,0)'));
    }
  }

  /** Was in der Luft liegt: Staub, Schnee, Funkenflug oder Datenlicht */
  motes(g, game, x0, y0) {
    const { vw, vh } = this, t = game.t, { weather } = this.def.look, accent = glow(this.zone(game.player).accent);
    const [n, vx, vy, size, a, color] = { dust: [26, 5, -4, 1, 0.3, accent], snow: [64, -26, 46, 0.75, 0.55, glow('#ffffff')], embers: [40, 10, -34, 0.9, 0.5, glow('#ff8a3c')], data: [30, 0, -14, 0.8, 0.4, accent] }[weather];
    const wrap = (v, m) => ((v % m) + m) % m;
    for (let i = 0; i < (this.calm ? n / 3 : n); i++) {
      const x = x0 + wrap(i * 173.3 + t * vx * (0.7 + (i % 5) * 0.2) + Math.sin(t * 0.8 + i) * (weather === 'snow' ? 22 : 8) - x0, vw + 40) - 20, y = y0 + wrap(i * 97.7 + t * vy * (0.7 + (i % 4) * 0.25) + Math.sin(t * 0.7 + i) * 8 - y0, vh + 40) - 20, s = (3 + (i % 4) * 1.6) * size;
      g.globalAlpha = a * (0.6 + 0.4 * Math.sin(t * 1.3 + i * 2.1));
      if (weather === 'data') { g.fillStyle = i % 3 ? '#5fe6ff' : '#ffd27a'; g.fillRect(x, y, 1.6, 7); } else g.drawImage(color, x - s, y - s, s * 2, s * 2);
    }
  }

  /** Torpfosten mit Lämpchen für jede Bedingung */
  post(g, gate, game) {
    oval(g, 0, 1, 15, 6, 'rgba(4,5,12,.5)');
    box(g, -8, -52, 16, 54, 4, fade(g, -8, 0, 8, 0, '#4a5072', '#8d95be', '#2c3049'), '#1f2236', 1.2); box(g, -10, -58, 20, 9, 3, '#6a7190', '#1f2236', 1);
    const lamps = gate.lamps[0] === 'nodes' ? [0, 1, 2].map((i) => game.flag('nodes') > i) : gate.lamps.length ? gate.lamps.map((k) => game.flag(k) > 0) : [!game.gates.includes(gate)];
    lamps.forEach((on, i) => oval(g, 0, -40 + i * 13, 3.6, 3.6, on ? '#6df5b8' : '#ff5d4a', '#1f2236', 1.2));
  }

  /** Telegrafierte Angriffe, Schüsse, Schilde und Energiefelder */
  signals(g, game, t) {
    const { def } = game;
    for (const h of def.hazards || []) this.plate(g, h, plateAt(h, t), t);
    for (const f of game.fields) this.field(g, f, t);
    for (const e of game.enemies) {
      if (e.dead) continue;
      if (e.kind === 'zapper' && e.mode === 'aim' && e.stun <= 0) this.lane(g, e, 236, 11, e.wait < 0.25 ? 0.8 : 0.32);
      if ((e.kind === 'cleaner' || e.kind === 'frost') && e.warn > 0) { g.globalAlpha = 0.6; const u = 1 - e.warn / 0.7, y = e.kind === 'frost' ? 26 : 6; oval(g, e.x, e.y - y, 20 + 26 * u, (20 + 26 * u) * 0.7, null, e.kind === 'frost' ? INK.ice : INK.red, 1.6 + 2 * u); }
      if (e.kind === 'turret' && (e.mode === 'track' || e.mode === 'lock')) {
        const lock = e.mode === 'lock', y = e.y - 24; g.globalAlpha = lock ? 0.9 : 0.4 + 0.2 * Math.sin(t * 20);
        line(g, [[e.x + Math.cos(e.face) * 28, y + Math.sin(e.face) * 24], [e.x + Math.cos(e.face) * e.reach, e.y - 6 + Math.sin(e.face) * e.reach]], lock ? '#ffd0b0' : INK.red, lock ? 2.6 : 1.4);
      }
      if (!e.boss) continue;
      const tone = e.phase ? [INK.violet, INK.ice, INK.magma][e.phase - 1] : INK[e.glow];
      if (e.mode === 'aim') this.lane(g, e, 400, 28, e.wait < 0.3 ? 0.7 : 0.3);
      if (['lift', 'cast', 'rain', 'slag', 'beam'].includes(e.mode)) { const u = clamp(1 - e.wait / (e.lead || 1), 0, 1); g.globalAlpha = 0.5; oval(g, e.x, e.y, 60 * u + 20, 42 * u + 14, e.mode === 'lift' ? 'rgba(255,93,74,.25)' : rgba(tone, 0.2), e.mode === 'lift' ? INK.red : tone, 2.4); }
      if (e.shield > 0 && !e.calm) {
        const hit = e.flash > 0, R = e.r + 28; g.globalAlpha = 0.5 + 0.14 * Math.sin(t * 5);
        oval(g, e.x, e.y - 40, R, R, rgba(tone, hit ? 0.5 : 0.13), hit ? '#fff' : tone, 2.4);
        for (let i = 0; i < e.shield; i++) { const a = t * 1.6 + (i / e.full) * TAU; g.globalAlpha = 1; g.drawImage(glow(tone), e.x + Math.cos(a) * R - 13, e.y - 38 + Math.sin(a) * 18 - 13, 26, 26); }
      }
    }
    for (const s of game.shots) this.shot(g, s, t);
    for (const b of game.bolts) { g.globalAlpha = b.t / 0.2; line(g, [[b.x1, b.y1], [(b.x1 + b.x2) / 2 + (Math.random() - 0.5) * 30, (b.y1 + b.y2) / 2 + (Math.random() - 0.5) * 30], [b.x2, b.y2]], '#d6f8ff', 2.6); }
    const pal = game.pal;
    if (pal?.zapT) { g.globalAlpha = pal.zapT / 0.18; const mx = (pal.x + pal.zap.x) / 2 + (Math.random() - 0.5) * 24, my = (pal.y - 24 + pal.zap.y) / 2 + (Math.random() - 0.5) * 24; line(g, [[pal.x, pal.y - 24], [mx, my], [pal.zap.x, pal.zap.y]], '#fff0c4', 2.4); }
    for (const m of def.machines) if (def.on(game, m)) this.running(g, m, t); else if (game.cut?.machine === m) this.feed(g, game, m);
    for (const o of game.gates) this.barrier(g, o, t);
  }
  shot(g, s) {
    let y = s.y - 10;
    g.globalAlpha = 1;
    if (s.kind === 'frost') { const u = 1 - s.life / s.full; y -= Math.sin(u * Math.PI) * 46; g.drawImage(glow(INK.ice), s.x - 24, y - 24, 48, 48); poly(g, [[s.x, y - 8], [s.x + 7, y], [s.x, y + 8], [s.x - 7, y]], '#e8fbff'); g.globalAlpha = 0.4; oval(g, s.x, s.y, 9, 4, INK.ice); return; }
    const emp = s.kind === 'emp', r = { emp: 22, ice: 24, gun: 10, spark: 13 }[s.kind], color = { emp: INK.ice, ice: INK.ice, gun: INK.amber, spark: INK.red }[s.kind];
    g.drawImage(glow(color), s.x - r, y - r, r * 2, r * 2); oval(g, s.x, y, r * 0.24, r * 0.24, '#fff');
    if (s.kind === 'ice') { g.save(); g.translate(s.x, y); g.rotate(s.life * 4); for (let i = 0; i < 3; i++) { g.rotate(1.047); line(g, [[-9, 0], [9, 0]], '#eafbff', 1.5); } g.restore(); }
    if (emp || s.kind === 'gun') { g.globalAlpha = 0.35; line(g, [[s.x, y], [s.x - s.vx * 0.07, y - s.vy * 0.07]], color, emp ? 7 : 3); }
    if (emp) { g.globalAlpha = 0.8; for (let i = 0; i < 2; i++) { const a = Math.random() * TAU; line(g, [[s.x, y], [s.x + Math.cos(a) * 7, y + Math.sin(a) * 7], [s.x + Math.cos(a + 0.7) * 14, y + Math.sin(a + 0.7) * 14]], '#c8f6ff', 1.2); } }
  }
  /** Hitzeplatte: glimmt gelb als Vorwarnung, dann rot und weiß */
  plate(g, h, { state, u }, t) {
    if (state === 'off') return;
    const hot = state === 'hot';
    g.globalAlpha = hot ? 0.75 : 0.12 + 0.3 * u + 0.1 * Math.sin(t * 24) * u;
    g.fillStyle = hot ? fade(g, 0, h.y - h.hh, 0, h.y + h.hh, '#ff5a24', '#ffb04a', '#ff5a24') : '#ffc04a';
    g.fillRect(h.x - h.hw, h.y - h.hh, h.hw * 2, h.hh * 2);
    g.globalAlpha = hot ? 1 : 0.4 + 0.5 * u;
    box(g, h.x - h.hw, h.y - h.hh, h.hw * 2, h.hh * 2, 4, null, hot ? '#fff0c4' : '#ffd27a', hot ? 3 : 1.6);
    if (hot) for (let i = 0; i < 5; i++) { const x = h.x - h.hw + ((i + 0.5) / 5) * h.hw * 2, y = h.y + Math.sin(i * 2.4) * h.hh * 0.5, s = 10 + Math.sin(t * 18 + i) * 4; g.globalAlpha = 0.7; g.drawImage(glow('#ffd27a'), x - s, y - s * 2.6, s * 2, s * 3); }
  }
  field(g, f, t) {
    if (f.t < 0) return;
    const out = clamp((f.life - f.t) * 3, 0, 1);
    if (f.kind === 'puddle') {
      const ready = f.t > (f.warn || 0), r = f.r * Math.min(1, 0.5 + f.t * 2.4); g.globalAlpha = out * (ready ? 0.8 : 0.4); oval(g, f.x, f.y, r, r * 0.62, 'rgba(255,90,36,.75)', '#ffc46b', 1.8);
      g.globalAlpha = out * 0.8; for (let i = 0; i < 4; i++) { const a = i * 1.7 + f.x, s = 8 + Math.sin(t * 12 + i * 2) * 3; g.drawImage(glow('#ffb04a'), f.x + Math.cos(a) * r * 0.5 - s, f.y + Math.sin(a) * r * 0.3 - s * 1.8, s * 2, s * 2.4); }
    } else if (f.kind === 'frost') { g.globalAlpha = out * 0.32; oval(g, f.x, f.y, f.r, f.r * 0.68, 'rgba(120,210,255,.5)', '#dff8ff', 1.6); } else if (f.kind === 'drop') {
      const c = BURN[f.look], u = Math.min(1, f.t / f.warn);
      if (f.t < f.warn) {
        g.globalAlpha = 0.35 + 0.4 * u; oval(g, f.x, f.y, f.r, f.r * 0.66, rgba(c, 0.22), c, 1.8); oval(g, f.x, f.y, f.r * u, f.r * 0.66 * u, rgba(c, 0.3));
        const y = f.y - 10 - (1 - u) ** 1.4 * 330; g.globalAlpha = 0.5 + 0.5 * u; if (f.look === 'ice') poly(g, [[f.x - 7, y - 40], [f.x + 7, y - 40], [f.x, y + 6]], '#dff8ff'); else { g.drawImage(glow(c), f.x - 22, y - 30, 44, 44); oval(g, f.x, y - 8, 8, 9, '#fff0c4'); }
      } else { const v = (f.t - f.warn) / 0.35; g.globalAlpha = 1 - v; oval(g, f.x, f.y, f.r * (1 + v * 0.4), f.r * 0.66 * (1 + v * 0.4), rgba(c, 0.6), '#fff', 3); }
    } else if (f.kind === 'wave') { g.globalAlpha = out; const c = INK[f.color]; for (const [w, a] of [[16, 0.2], [4, 0.9]]) { g.save(); g.globalAlpha *= a; oval(g, f.x, f.y, f.r, f.r, null, w > 10 ? c : '#fff4e6', w); g.restore(); } } else {
      const hot = f.t > f.warn, c = INK[f.color], a = [f.x + Math.cos(f.a) * 24, f.y + Math.sin(f.a) * 24 - 10], b = [f.x + Math.cos(f.a) * f.len, f.y + Math.sin(f.a) * f.len - 6];
      if (!hot) { g.globalAlpha = 0.3 + 0.3 * Math.sin(t * 26); line(g, [a, b], c, 2); return; }
      for (const [w, al, col] of [[20, 0.25, c], [9, 0.6, c], [3.4, 1, '#ffffff']]) { g.globalAlpha = al * out; line(g, [a, b], col, w); } g.globalAlpha = out; g.drawImage(glow(c), b[0] - 26, b[1] - 26, 52, 52);
    }
  }
  /** Laufendes Gerät: Relais mit Kern und Lichtsäule, Spiegelknoten mit Strahl zum Tor */
  running(g, m, t) {
    if (m.kind === 'relay') {
      const y = m.y - 70; g.globalAlpha = 0.95; const s = 46 + Math.sin(t * 3) * 4; g.drawImage(glow(INK.amber), m.x - s, y - s, s * 2, s * 2); oval(g, m.x, y, 7.5, 7.5, '#fff3d0');
      for (const [n, v] of [[17, 1.4], [13, -2]]) { g.save(); g.translate(m.x, y); g.rotate(t * v * 0.5); oval(g, 0, 0, n, n * 0.36, null, 'rgba(255,214,140,.85)', 1.6); g.restore(); }
      g.globalAlpha = 0.12; g.fillStyle = fade(g, 0, y - 420, 0, y, 'rgba(255,190,100,0)', '#ffbe64'); g.fillRect(m.x - 9, y - 420, 18, 420);
    } else if (m.kind === 'node') {
      const o = this.def.gates[0], y = m.y - 60; for (const [w, a] of [[9, 0.14], [2, 0.6]]) { g.globalAlpha = a + 0.05 * Math.sin(t * 5); line(g, [[m.x, y], [o.x, o.y - 30]], '#bff2ff', w); }
      g.globalAlpha = 0.8; g.drawImage(glow(INK.ice), m.x - 40, y - 40, 80, 80);
    }
  }
  /** Orbs fliegen von ROVER-9 ins Relais */
  feed(g, game, m) {
    const y = m.y - 70, p = game.player;
    for (let n = 0; n < 3; n++) {
      const u = clamp((game.cut.t - n * 0.18) / 1.05, 0, 1), e = u * u * (3 - 2 * u), a = u * 5 + n * 2.1, x = lerp(p.x, m.x, e) + Math.cos(a) * 34 * (1 - u) * u * 3, yy = lerp(p.y - 30, y, e) + Math.sin(a) * 20 * (1 - u) * u * 3 - Math.sin(u * Math.PI) * 30;
      g.globalAlpha = 1; g.drawImage(glow(m.i === 2 ? INK.violet : INK.amber), x - 24, yy - 24, 48, 48); oval(g, x, yy, 4.4, 4.4, '#fff3d0');
    }
  }
  /** Energiefeld in einem geschlossenen Tor */
  barrier(g, o, t) {
    const L = o.half * 2 - 24; g.globalAlpha = 0.62 + 0.1 * Math.sin(t * 4);
    if (o.vertical) {
      g.fillStyle = fade(g, o.x - 16, 0, o.x + 16, 0, 'rgba(255,93,74,.1)', 'rgba(255,93,74,.55)', 'rgba(255,93,74,.1)'); g.fillRect(o.x - 16, o.y - L / 2 - 30, 32, L + 20);
      g.globalAlpha = 0.8; for (let i = 0; i < 3; i++) line(g, Array.from({ length: 10 }, (_, n) => [o.x - 8 + i * 8 + Math.sin(t * 9 + n * 1.9 + i * 2) * 2.6, o.y - L / 2 - 28 + (n * (L + 16)) / 9]), i % 2 ? '#ff8a6a' : '#ffc0a0', 1.4);
      return;
    }
    const x = o.x - L / 2, y = o.y; g.fillStyle = fade(g, 0, y - 50, 0, y, 'rgba(255,93,74,.08)', 'rgba(255,93,74,.5)'); g.fillRect(x, y - 48, L, 48);
    g.globalAlpha = 0.75; for (let i = 0; i < 4; i++) { const yy = y - 6 - i * 13; line(g, Array.from({ length: 9 }, (_, n) => [x + (n * L) / 8, yy + Math.sin(t * 9 + n * 1.9 + i * 2) * 2.6]), i % 2 ? '#ff8a6a' : '#ffc0a0', 1.4); }
  }
  /** Leuchtspur, die zeigt, wohin gleich gestürmt wird */
  lane(g, e, length, half, a) {
    g.save(); g.translate(e.x, e.y - 3); g.rotate(e.face); g.globalAlpha = a; g.fillStyle = fade(g, 0, 0, length, 0, 'rgba(255,93,74,.85)', 'rgba(255,140,70,0)'); g.fillRect(0, -half, length, half * 2);
    for (let i = 0; i < 4; i++) { const x = 34 + ((i * length) / 4.6 + performance.now() * 0.12) % (length * 0.8); g.globalAlpha = a * (1 - x / length); line(g, [[x - 6, -half * 0.6], [x + 3, 0], [x - 6, half * 0.6]], '#ffe0c0', 2.4); }
    g.restore();
  }

  /** Ausrufezeichen, Sprechblasen, Taste zum Benutzen und Wegweiser */
  hints(g, game, t, x0, y0) {
    if (game.mode !== 'play') return;
    const p = game.player, { def } = game, { vw, vh } = this, bounce = Math.sin(t * 4) * 2.5;
    const mark = (x, y, sign, color) => { g.font = '800 25px "Big Shoulders Display",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,10,18,.85)'; g.strokeText(sign, x, y + bounce); g.fillStyle = color; g.fillText(sign, x, y + bounce); };
    for (const n of game.marks()) mark(n.x, n.y - (n.id === 'piep' ? 44 : 72), n.sign, '#ffcf7a');
    if (game.pal?.lineT) this.label(g, game.pal.x, game.pal.y - 48, game.pal.line, null, Math.min(1, game.pal.lineT * 3));
    const spot = game.spot();
    if (spot && !this.touch) this.label(g, spot.x, spot.y + 22, spot.label, 'E', 1); // am Handy steht es auf der Taste

    const { to } = game.goals();
    if (!to) return;
    const cx = x0 + vw / 2, cy = y0 + vh / 2, dx = to.x - cx, dy = to.y - 20 - cy, mx = vw / 2 - 40, my = vh / 2 - (this.touch ? 128 : 66), f = Math.max(Math.abs(dx) / mx, Math.abs(dy) / my);
    if (f > 1) {
      const x = cx + dx / f, y = cy + dy / f, a = Math.atan2(dy, dx);
      g.save(); g.translate(x, y); oval(g, 0, 0, 17, 17, 'rgba(10,13,22,.8)', 'rgba(255,190,100,.5)', 1); g.rotate(a); g.translate(Math.sin(t * 5) * 1.5, 0); poly(g, [[-6, -7], [8, 0], [-6, 7], [-2.5, 0]], '#ffb75e'); g.restore();
    } else if (Math.hypot(to.x - p.x, to.y - p.y) > 90 && !def.people.includes(to)) { const y = to.y - (to === def.tower ? 120 : to === def.ship ? 160 : def.machines.includes(to) ? 122 : 46) + bounce; poly(g, [[to.x - 8, y - 9], [to.x + 8, y - 9], [to.x, y + 2]], '#ffb75e', 'rgba(8,10,18,.8)', 1.5); }
  }
  label(g, x, y, text, key, a) {
    const s = clamp(1.2 / this.css, 0.72, 1.15); // auf jedem Bildschirm gut lesbar
    g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(s, s); g.font = '600 13px "Work Sans",sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const w = g.measureText(text).width, pad = key ? 27 : 0, W0 = w + pad + 22; box(g, -W0 / 2, -14, W0, 28, 9, 'rgba(10,13,22,.88)', 'rgba(190,210,255,.28)', 1);
    if (key) { box(g, -W0 / 2 + 7, -9, 19, 18, 5, '#ffcf8a'); g.fillStyle = '#1d1408'; g.font = '600 12px "IBM Plex Mono",monospace'; g.fillText(key, -W0 / 2 + 12.8, 0.8); g.font = '600 13px "Work Sans",sans-serif'; }
    g.fillStyle = '#edf1fa'; g.fillText(text, -W0 / 2 + 11 + pad, 0.8); g.restore();
  }
}

/** Figur für die Dialogkarte */
export function portrait(canvas, who, t, talking) {
  const g = canvas.getContext('2d'), w = canvas.width, s = w / 74;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, canvas.height);
  const [big, foot] = { bollo: [0.72, 68], piep: [1.5, 74], kryo: [0.68, 70], koloss: [0.55, 68], hueter: [0.58, 73], esse: [0.98, 64], log: [1.2, 64] }[who] || [1.12, 62];
  g.setTransform(s * big, 0, 0, s * big, w / 2, s * (foot + (talking ? Math.sin(t * 16) * 0.9 : 0)));
  fig.person(g, who, t, who === 'rover' ? 'ask' : null);
}
