// Baut aus den Daten eines Sektors die Karte: Gelände, Kollision und alles, was fest darin steht. Ohne DOM.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const CELL = 40, BIN = 100;

/** Zufall mit Startwert, damit die Welt bei jedem Besuch gleich aussieht */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Abstand eines Punkts zu einer Strecke */
export function gapTo(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
}

/** r = Kollisionsradius, light = [Farbe, Radius, Stärke, Höhe] */
export const KINDS = {
  lantern: { r: 6, light: ['#ffb75e', 190, 0.95, 44] },
  tower: { r: 0, light: ['#ffb75e', 150, 0.55, 40] },
  ship: { r: 0, light: ['#ffc98a', 170, 0.6, 50] },
  bench: { r: 0, light: ['#ffb75e', 170, 0.85, 50] },
  bed: { r: 0 },
  mushroom: { r: 9, light: ['#5df2d0', 105, 0.62, 26] },
  shrooms: { r: 0, light: ['#a78bff', 78, 0.55, 8] },
  crystal: { r: 17, light: ['#4fb8ff', 135, 0.62, 24] },
  shard: { r: 0, light: ['#72e0ff', 60, 0.4, 6] },
  rock: { r: 17 }, pebble: { r: 0 },
  dish: { r: 30 }, barrel: { r: 11 }, plates: { r: 20 }, coil: { r: 15 }, antenna: { r: 7, light: ['#ff5d4a', 55, 0.6, 74] },
  post: { r: 7, light: ['#ff9a5c', 70, 0.5, 40] },
  arches: { r: 0 }, pillar: { r: 14, light: ['#b89bff', 110, 0.5, 40] },
  // Kryo-Spalte
  glacier: { r: 24, light: ['#8fdcff', 95, 0.32, 26] }, icicle: { r: 11, light: ['#bff2ff', 70, 0.4, 20] }, snow: { r: 0 }, shelf: { r: 19, light: ['#5df2d0', 70, 0.4, 26] },
  // Rost-Schmiede
  pipe: { r: 19, light: ['#ff7a3c', 80, 0.42, 20] }, vent: { r: 13, light: ['#ff9a4a', 85, 0.55, 8] }, anvil: { r: 17 }, gear: { r: 20 }, furnace: { r: 27, light: ['#ff8a3c', 170, 0.85, 26] }, slag: { r: 0, light: ['#ff6a30', 85, 0.6, 2] },
  // Orbitaler Kern
  server: { r: 18, light: ['#5fe6ff', 85, 0.5, 30] }, lamp: { r: 6, light: ['#8feaff', 180, 0.85, 50] }, holo: { r: 13, light: ['#ffd27a', 95, 0.55, 26] }, cargo: { r: 20, light: ['#ffd27a', 50, 0.3, 14] }, duct: { r: 0 },
  snowman: { r: 13 },
  sign: { r: 7, light: ['#8fd8ff', 60, 0.6, 16] }, rover8: { r: 14, light: ['#ffb75e', 70, 0.5, 16] },
};


const LANTERN = { lantern: 1, lamp: 1 };

export class World {
  constructor(def) {
    this.def = def;
    this.w = def.w;
    this.h = def.h;
    this.zones = def.zones;
    this.gw = def.w / CELL + 1;
    this.gh = Math.ceil(def.h / CELL) + 1;
    this.terrain();
    this.outline = this.trace();
    this.props = [];
    this.solids = [];
    this.furnish();
    this.index();
  }

  zoneAt(x, y) {
    let best = '', near = Infinity;
    for (const id in this.zones) {
      const z = this.zones[id], d = Math.hypot((x - z.x) / z.rx, (y - z.y) / z.ry);
      if (d < near) { near = d; best = id; }
    }
    return best;
  }

  // ---------- Gelände: Ovale und Wege, weich verschmolzen ----------
  shape(x, y) {
    const { blobs, lanes, rough = 1 } = this.def;
    let d = 1e3;
    const melt = (e) => { const h = Math.max(46 - Math.abs(d - e), 0) / 46; d = Math.min(d, e) - h * h * 11.5; };
    // Fünfter Wert: Raum mit abgeschrägten Ecken statt Oval
    for (const [cx, cy, rx, ry, room] of blobs) {
      const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
      melt(room ? Math.max(dx - rx, dy - ry, (dx - rx + dy - ry + 90) * 0.707) : (Math.hypot(dx / rx, dy / ry) - 1) * Math.min(rx, ry));
    }
    for (const [x1, y1, x2, y2, r] of lanes) melt(gapTo(x, y, x1, y1, x2, y2) - r);
    return d + rough * (9 * Math.sin(x * 0.021 + 2 * Math.sin(y * 0.013)) + 7 * Math.sin(y * 0.03 + x * 0.011));
  }
  /** Grobes Raster: Dadurch bekommt der Obsidian seine kantigen Bruchlinien. */
  terrain() {
    const { gw, gh } = this;
    this.grid = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const edge = i === 0 || j === 0 || i === gw - 1 || j === gh - 1;
      this.grid[j * gw + i] = edge ? 60 : this.shape(i * CELL, j * CELL) || 0.01;
    }
  }
  /** Abstand zur Felskante, negativ auf begehbarem Boden */
  depth(x, y) {
    const { grid, gw, gh } = this, gx = clamp(x / CELL, 0, gw - 1.001), gy = clamp(y / CELL, 0, gh - 1.001), i = gx | 0, j = gy | 0, u = gx - i, v = gy - j, n = j * gw + i;
    return lerp(lerp(grid[n], grid[n + 1], u), lerp(grid[n + gw], grid[n + gw + 1], u), v);
  }
  /** Felskante als geschlossene Linienzüge, der Boden liegt in Laufrichtung links */
  trace() {
    const { grid, gw, gh } = this, next = new Map(), at = new Map();
    const cases = { 1: 'LT', 2: 'TR', 4: 'RB', 8: 'BL', 3: 'LR', 6: 'TB', 12: 'RL', 9: 'BT', 14: 'TL', 13: 'RT', 11: 'BR', 7: 'LB', 5: 'LTRB', 10: 'TRBL' };
    for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
      const a = grid[j * gw + i], b = grid[j * gw + i + 1], c = grid[(j + 1) * gw + i + 1], d = grid[(j + 1) * gw + i];
      const plan = cases[(a < 0) + 2 * (b < 0) + 4 * (c < 0) + 8 * (d < 0)];
      if (!plan) continue;
      const cut = (p, q) => p / (p - q);
      const edge = {
        T: [`h${i},${j}`, () => [i + cut(a, b), j]], B: [`h${i},${j + 1}`, () => [i + cut(d, c), j + 1]],
        L: [`v${i},${j}`, () => [i, j + cut(a, d)]], R: [`v${i + 1},${j}`, () => [i + 1, j + cut(b, c)]],
      };
      for (let n = 0; n < plan.length; n += 2) {
        const [from, point] = edge[plan[n]], [to] = edge[plan[n + 1]];
        next.set(from, to);
        at.set(from, point().map((v) => v * CELL));
      }
    }
    const loops = [];
    while (next.size) {
      const loop = [], [start] = next.keys();
      for (let k = start; next.has(k);) { loop.push(at.get(k)); const n = next.get(k); next.delete(k); k = n; }
      loops.push(loop);
    }
    return loops;
  }

  // ---------- Fest stehende Dinge ----------
  furnish() {
    const { def, props, solids } = this, rnd = seeded(def.seed);
    const put = (t, x, y, more = {}) => {
      const k = KINDS[t];
      props.push({ t, x, y, v: 0, r: k.r, light: k.light, ...more });
      if (k.r) solids.push({ x, y, r: k.r });
    };
    const wall = (x, y, r) => solids.push({ x, y, r });
    const { tower, ship, bench } = def;
    put('tower', tower.x, tower.y, { v: def.id - 1 });
    wall(tower.x, tower.y - 16, 52);
    put('ship', ship.x, ship.y);
    wall(ship.x - 34, ship.y - 12, 27); wall(ship.x + 34, ship.y - 12, 27); wall(ship.x, ship.y - 14, 30);
    put('bench', bench.x, bench.y);
    for (const dx of [-24, 0, 24]) wall(bench.x + dx, bench.y - 8, 17);
    for (const [t, x, y, more] of def.props || []) put(t, x, y, more);
    for (const s of def.scans || []) put(s.t || 'sign', s.x, s.y);
    for (const m of def.machines) if (m.r) wall(m.x, m.y - 4, m.r);
    for (const c of [...def.caches, ...def.logs]) wall(c.x, c.y - 4, 13);

    // Streuung: genug Abstand zu Wegen, Orten und untereinander, sonst wird etwas unerreichbar.
    const near = (list, r) => list.map((p) => [p, r]);
    const keep = [
      ...near([def.spawn, tower, ship, bench, def.boss, ...def.people], 80), ...near(def.machines, 74), ...near(def.items, 46), ...near([...def.caches, ...def.logs, ...(def.scans || [])], 50),
      ...near(def.spawns, 34), ...near(def.crates, 38), ...near(def.gates, 74), ...near(def.hazards || [], 74),
    ];
    const [px, py, prx, pry] = def.pad, plaza = (x, y) => Math.hypot((x - px) / (prx + 14), (y - py) / (pry + 16)) < 1 || Math.hypot((x - def.boss.x) / 296, (y - def.boss.y - 10) / 214) < 1;
    const free = (x, y, gap) => !plaza(x, y) && keep.every(([p, r]) => Math.hypot(p.x - x, p.y - y) >= r) && props.every((p) => Math.hypot(p.x - x, p.y - y) >= gap + (p.r || 8)) && def.lanes.every((l) => gapTo(x, y, ...l) >= 46);
    // edge: nur so nah an der Felskante, sonst überall
    for (const [zone, t, count, gap, edge] of def.scatter) {
      const z = this.zones[zone], r = KINDS[t].r;
      for (let n = 0, tries = 0; n < count && tries < 3000; tries++) {
        const x = z.x + (rnd() * 2 - 1) * z.rx * 1.25, y = z.y + (rnd() * 2 - 1) * z.ry * 1.1, d = this.depth(x, y);
        if (r && d < -r - 4 && d > -r - 34) continue; // kein Spalt, in dem man hängen bleibt
        if (d > -12 - r * 0.4 || (edge && d < -edge) || this.zoneAt(x, y) !== zone || !free(x, y, gap)) continue;
        put(t, x, y, { v: Math.floor(rnd() * 4), flip: !LANTERN[t] && rnd() < 0.5 });
        n++;
      }
    }
  }
  index() {
    this.bins = new Map();
    for (const s of this.solids) {
      for (let i = Math.floor((s.x - s.r - 40) / BIN); i <= (s.x + s.r + 40) / BIN; i++) for (let j = Math.floor((s.y - s.r - 40) / BIN); j <= (s.y + s.r + 40) / BIN; j++) {
        const k = i * 1000 + j;
        if (!this.bins.has(k)) this.bins.set(k, []);
        this.bins.get(k).push(s);
      }
    }
  }
  around(x, y) { return this.bins.get(Math.floor(x / BIN) * 1000 + Math.floor(y / BIN)) || []; }

  /** Schiebt eine Figur aus Fels, Gegenständen und geschlossenen Toren. Gibt true zurück, wenn sie angestoßen ist. */
  collide(p, r, gates = []) {
    let hit = false;
    for (let n = 0; n < 3; n++) {
      const d = this.depth(p.x, p.y) + r;
      if (d <= 0) break;
      const e = 6, gx = this.depth(p.x + e, p.y) - this.depth(p.x - e, p.y), gy = this.depth(p.x, p.y + e) - this.depth(p.x, p.y - e), l = Math.hypot(gx, gy) || 1;
      p.x -= (gx / l) * d;
      p.y -= (gy / l) * d;
      hit = true;
    }
    for (const s of this.around(p.x, p.y)) {
      const dx = p.x - s.x, dy = p.y - s.y, l = Math.hypot(dx, dy) || 1, over = s.r + r - l;
      if (over > 0) { p.x += (dx / l) * over; p.y += (dy / l) * over; hit = true; }
    }
    for (const g of gates) {
      const [a, b] = g.vertical ? ['y', 'x'] : ['x', 'y'];
      if (Math.abs(p[a] - g[a]) < g.half + r && Math.abs(p[b] - g[b]) < THICK + r) { p[b] = g[b] + (p[b] < g[b] ? -1 : 1) * (THICK + r); hit = true; }
    }
    return hit;
  }
  /** Steht an dieser Stelle etwas im Weg? Für Schüsse und Laser. */
  blocked(x, y, gates = []) {
    if (this.depth(x, y) > -2) return true;
    for (const g of gates) { const [a, b] = g.vertical ? ['y', 'x'] : ['x', 'y']; if (Math.abs((a === 'x' ? x : y) - g[a]) < g.half && Math.abs((b === 'x' ? x : y) - g[b]) < THICK) return true; }
    for (const s of this.around(x, y)) if (Math.hypot(x - s.x, y - s.y) < s.r) return true;
    return false;
  }
  /** Führt von a nach b ein Weg, solange diese Tore zu sind? */
  reaches(a, b, gates = []) {
    const S = 20, nx = Math.ceil(this.w / S), cell = (p) => Math.floor(p.y / S) * nx + Math.floor(p.x / S), seen = new Set([cell(a)]), queue = [cell(a)], goal = cell(b);
    const closed = (x, y) => this.depth(x, y) > -12 || gates.some((g) => { const [m, n] = g.vertical ? [y - g.y, x - g.x] : [x - g.x, y - g.y]; return Math.abs(m) < g.half && Math.abs(n) < 21; });
    for (let q = 0; q < queue.length; q++) {
      const n = queue[q];
      if (n === goal) return true;
      for (const m of [n - 1, n + 1, n - nx, n + nx]) if (!seen.has(m) && !closed(((m % nx) + 0.5) * S, (Math.floor(m / nx) + 0.5) * S)) { seen.add(m); queue.push(m); }
    }
    return false;
  }
  /** Eisfläche? */
  icy(x, y) { return (this.def.ice || []).some(([cx, cy, rx, ry]) => Math.hypot((x - cx) / rx, (y - cy) / ry) < 1); }
}
const THICK = 10;
