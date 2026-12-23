// Karte ohne DOM: Gelände, Bereiche, Kollision und alles, was fest in der Welt steht.
export const W = 3200, H = 2200;
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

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

// ---------- Bereiche ----------
export const ZONES = {
  pad: { name: 'Landeplattform', x: 1590, y: 1420, rx: 560, ry: 460, ambient: [104, 104, 146], tint: '#7a7488', accent: '#ffb454' },
  forest: { name: 'Kristallwald', x: 600, y: 1150, rx: 600, ry: 720, ambient: [54, 88, 128], tint: '#4a7284', accent: '#72e0ff' },
  scrap: { name: 'Schrottplatz', x: 2620, y: 1150, rx: 600, ry: 720, ambient: [108, 88, 110], tint: '#86705f', accent: '#ff8a5c' },
  dome: { name: 'Alte Kuppel', x: 1620, y: 430, rx: 520, ry: 420, ambient: [98, 84, 146], tint: '#66608c', accent: '#b89bff' },
};
export function zoneAt(x, y) {
  let best = 'pad', near = Infinity;
  for (const id in ZONES) {
    const z = ZONES[id], d = Math.hypot((x - z.x) / z.rx, (y - z.y) / z.ry);
    if (d < near) { near = d; best = id; }
  }
  return best;
}

// ---------- Gelände: Ovale und Wege, weich verschmolzen ----------
const BLOBS = [
  [1600, 1560, 430, 290], [1580, 1130, 300, 200], // Landeplattform, Leuchtturm
  [620, 1250, 470, 400], [480, 790, 310, 230], [700, 1810, 250, 160], // Kristallwald
  [2600, 1250, 460, 390], [2760, 790, 300, 230], [2480, 1820, 260, 160], // Schrottplatz
  [1600, 420, 410, 290], // Alte Kuppel
];
export const LANES = [
  [1250, 1580, 980, 1400, 74], [1950, 1580, 2240, 1420, 74], [1720, 1040, 1660, 620, 74],
  [630, 1560, 690, 1760, 62], [2560, 1560, 2500, 1760, 62], [560, 1000, 500, 880, 90], [2690, 1000, 2740, 880, 90],
];
function shape(x, y) {
  let d = 1e3;
  const melt = (e) => { const h = Math.max(46 - Math.abs(d - e), 0) / 46; d = Math.min(d, e) - h * h * 11.5; };
  for (const [cx, cy, rx, ry] of BLOBS) melt((Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry));
  for (const [x1, y1, x2, y2, r] of LANES) {
    const dx = x2 - x1, dy = y2 - y1, t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy), 0, 1);
    melt(Math.hypot(x - x1 - dx * t, y - y1 - dy * t) - r);
  }
  return d + 9 * Math.sin(x * 0.021 + 2 * Math.sin(y * 0.013)) + 7 * Math.sin(y * 0.03 + x * 0.011);
}
// Grobes Raster: Dadurch bekommt der Obsidian seine kantigen Bruchlinien.
const CELL = 40, GW = W / CELL + 1, GH = H / CELL + 1;
const grid = new Float32Array(GW * GH);
for (let j = 0; j < GH; j++) {
  for (let i = 0; i < GW; i++) {
    const edge = i === 0 || j === 0 || i === GW - 1 || j === GH - 1;
    grid[j * GW + i] = edge ? 60 : shape(i * CELL, j * CELL) || 0.01;
  }
}
/** Abstand zur Felskante, negativ auf begehbarem Boden */
export function depth(x, y) {
  const gx = clamp(x / CELL, 0, GW - 1.001), gy = clamp(y / CELL, 0, GH - 1.001), i = gx | 0, j = gy | 0, u = gx - i, v = gy - j, n = j * GW + i;
  return lerp(lerp(grid[n], grid[n + 1], u), lerp(grid[n + GW], grid[n + GW + 1], u), v);
}

/** Felskante als geschlossene Linienzüge, der Boden liegt in Laufrichtung links */
export const OUTLINE = (() => {
  const next = new Map(), at = new Map();
  const cases = { 1: 'LT', 2: 'TR', 4: 'RB', 8: 'BL', 3: 'LR', 6: 'TB', 12: 'RL', 9: 'BT', 14: 'TL', 13: 'RT', 11: 'BR', 7: 'LB', 5: 'LTRB', 10: 'TRBL' };
  for (let j = 0; j < GH - 1; j++) {
    for (let i = 0; i < GW - 1; i++) {
      const a = grid[j * GW + i], b = grid[j * GW + i + 1], c = grid[(j + 1) * GW + i + 1], d = grid[(j + 1) * GW + i];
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
  }
  const loops = [];
  while (next.size) {
    const loop = [], [start] = next.keys();
    for (let k = start; next.has(k);) { loop.push(at.get(k)); const n = next.get(k); next.delete(k); k = n; }
    loops.push(loop);
  }
  return loops;
})();

// ---------- Orte ----------
const P = (x, y, more) => ({ x, y, ...more });
export const POI = {
  spawn: P(1600, 1650), nimbus: P(1490, 1560), bench: P(1360, 1500), ship: P(1810, 1500), tower: P(1450, 1090),
  gardener: P(560, 1190), bed: P(700, 1240), piep: P(2700, 1290), mug: P(2380, 1830), boss: P(1600, 420),
  barrier: P(1689, 820),
};
export const RELAYS = [P(440, 735, { zone: 'forest' }), P(2800, 735, { zone: 'scrap' }), P(1600, 262, { zone: 'dome' })];
export const ORBS = [
  P(250, 1330, { relay: 0 }), P(780, 1820, { relay: 0 }), P(950, 1090, { relay: 0 }),
  P(2960, 1340, { relay: 1 }), P(2360, 1030, { relay: 1 }), P(2600, 1840, { relay: 1 }),
];
export const MOSS = [P(380, 1130), P(830, 1430), P(510, 1500), P(300, 880), P(585, 735), P(600, 1810), P(880, 1260)];
export const MOSS_NEEDED = 5;
export const SCANS = [
  P(290, 1190, { id: 'kristall', t: 'sign' }), P(690, 1880, { id: 'rover8', t: 'rover8' }), P(2930, 1010, { id: 'satellit', t: 'sign' }),
  P(2690, 1870, { id: 'kiste', t: 'sign' }), P(1310, 470, { id: 'kuppel', t: 'sign' }), P(1770, 1190, { id: 'tafel', t: 'sign' }),
];
export const SPAWNS = [
  ['slime', 1070, 1450], ['slime', 420, 1370], ['slime', 830, 1080], ['slime', 330, 1010], ['slime', 560, 850], ['slime', 700, 1780], ['slime', 480, 1420],
  ['slime', 650, 1290, 'bed'], ['slime', 770, 1230, 'bed'], ['slime', 710, 1170, 'bed'], ['zapper', 640, 780],
  ['zapper', 2440, 1230], ['zapper', 2870, 1120], ['zapper', 2650, 830], ['zapper', 2620, 1360, 'piep'], ['zapper', 2790, 1230, 'piep'],
  ['cleaner', 2560, 1080], ['cleaner', 2890, 1420], ['cleaner', 2860, 880], ['cleaner', 2490, 1810], ['slime', 2330, 1380], ['slime', 1700, 700],
].map(([kind, x, y, tag]) => ({ kind, x, y, tag }));
export const CRATES = [
  P(2430, 1420), P(2470, 1450), P(2740, 1480), P(2990, 1200), P(2960, 1230), P(2540, 950), P(2620, 700), P(2900, 690), P(2330, 1160),
  P(2400, 1870), P(2580, 1760), P(1950, 1640), P(1300, 1645), P(1332, 1660), P(820, 1860), P(1840, 1100),
];

// ---------- Fest stehende Dinge ----------
/** r = Kollisionsradius, light = [Farbe, Radius, Stärke, Höhe] */
const KINDS = {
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
  sign: { r: 7, light: ['#8fd8ff', 60, 0.6, 16] }, rover8: { r: 14, light: ['#ffb75e', 70, 0.5, 16] },
};

function build() {
  const list = [], solids = [], rnd = seeded(909);
  const put = (t, x, y, more = {}) => {
    const k = KINDS[t], p = { t, x, y, v: 0, r: k.r, light: k.light, ...more };
    list.push(p);
    if (p.r) solids.push({ x, y, r: p.r });
    return p;
  };
  const wall = (x, y, r) => solids.push({ x, y, r });

  put('tower', POI.tower.x, POI.tower.y); wall(POI.tower.x, POI.tower.y - 16, 52);
  put('ship', POI.ship.x, POI.ship.y); wall(POI.ship.x - 34, POI.ship.y - 12, 27); wall(POI.ship.x + 34, POI.ship.y - 12, 27); wall(POI.ship.x, POI.ship.y - 14, 30);
  put('bench', POI.bench.x, POI.bench.y); wall(POI.bench.x - 24, POI.bench.y - 8, 17); wall(POI.bench.x + 24, POI.bench.y - 8, 17); wall(POI.bench.x, POI.bench.y - 8, 17);
  put('bed', POI.bed.x, POI.bed.y);
  put('arches', 1600, 190);
  for (const [x, y] of [[1300, 330], [1900, 330], [1330, 590], [1870, 590]]) put('pillar', x, y);
  for (const s of SCANS) put(s.t, s.x, s.y);
  for (const r of RELAYS) wall(r.x, r.y - 6, 22);
  for (const [x, y] of [
    [1450, 1690], [1750, 1690], [1420, 1600], [1700, 1400], [1290, 1530], [1930, 1530], [1560, 1330], [1660, 1060], [1330, 1160],
    [1130, 1560], [990, 1330], [2110, 1548], [2260, 1350], [1748, 890], [1626, 712], [560, 1610], [2620, 1610], [620, 1130], [2640, 1230],
  ]) put('lantern', x, y);

  // Streuung: genug Abstand zu Wegen, Orten und untereinander, sonst wird etwas unerreichbar.
  const keep = [
    ...Object.values(POI).map((p) => [p, 78]), ...RELAYS.map((p) => [p, 80]), ...ORBS.map((p) => [p, 48]), ...MOSS.map((p) => [p, 44]),
    ...SCANS.map((p) => [p, 48]), ...SPAWNS.map((p) => [p, 34]), ...CRATES.map((p) => [p, 38]),
  ];
  const free = (x, y, gap) => {
    for (const [p, r] of keep) if (Math.hypot(p.x - x, p.y - y) < r) return false;
    for (const p of list) if (Math.hypot(p.x - x, p.y - y) < gap + (p.r || 8)) return false;
    for (const [x1, y1, x2, y2] of LANES) {
      const dx = x2 - x1, dy = y2 - y1, t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy), 0, 1);
      if (Math.hypot(x - x1 - dx * t, y - y1 - dy * t) < 46) return false;
    }
    return true;
  };
  /** edge: nur so nah an der Felskante, null = überall */
  const scatter = (zone, t, count, gap, edge) => {
    const z = ZONES[zone];
    for (let n = 0, tries = 0; n < count && tries < 4000; tries++) {
      const x = z.x + (rnd() * 2 - 1) * z.rx * 1.25, y = z.y + (rnd() * 2 - 1) * z.ry * 1.1, d = depth(x, y);
      const r = KINDS[t].r;
      if (r && d < -r - 4 && d > -r - 34) continue; // kein Spalt, in dem man hängen bleibt
      if (d > -12 - KINDS[t].r * 0.4 || (edge && d < -edge) || zoneAt(x, y) !== zone || !free(x, y, gap)) continue;
      put(t, x, y, { v: Math.floor(rnd() * 4), flip: rnd() < 0.5 });
      n++;
    }
  };
  scatter('forest', 'crystal', 26, 46, 80); scatter('forest', 'mushroom', 30, 50); scatter('forest', 'shrooms', 30, 34); scatter('forest', 'shard', 34, 26); scatter('forest', 'rock', 8, 40, 60);
  scatter('scrap', 'dish', 7, 74, 150); scatter('scrap', 'plates', 11, 56); scatter('scrap', 'coil', 9, 50); scatter('scrap', 'barrel', 16, 34); scatter('scrap', 'antenna', 7, 60);
  scatter('scrap', 'post', 10, 60); scatter('scrap', 'rock', 10, 40, 60);
  scatter('pad', 'rock', 16, 46, 60); scatter('pad', 'barrel', 4, 50, 90); scatter('dome', 'rock', 12, 46, 60); scatter('dome', 'shard', 10, 50, 90);
  for (const zone in ZONES) scatter(zone, 'pebble', 40, 16);
  return { list, solids };
}
export const { list: PROPS, solids: SOLIDS } = build();

const BIN = 100, bins = new Map();
for (const s of SOLIDS) {
  for (let i = Math.floor((s.x - s.r - 40) / BIN); i <= (s.x + s.r + 40) / BIN; i++) {
    for (let j = Math.floor((s.y - s.r - 40) / BIN); j <= (s.y + s.r + 40) / BIN; j++) {
      const k = i * 1000 + j;
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(s);
    }
  }
}

/** Sperrfeld vor der Kuppel: ein waagrechter Riegel quer über den Weg */
export const BARRIER = { x: POI.barrier.x, y: POI.barrier.y, half: 92, thick: 10 };

/** Schiebt eine Figur aus Fels und Gegenständen. Gibt true zurück, wenn sie angestoßen ist. */
export function collide(p, r, barrier) {
  let hit = false;
  for (let n = 0; n < 3; n++) {
    const d = depth(p.x, p.y) + r;
    if (d <= 0) break;
    const e = 6, gx = depth(p.x + e, p.y) - depth(p.x - e, p.y), gy = depth(p.x, p.y + e) - depth(p.x, p.y - e), l = Math.hypot(gx, gy) || 1;
    p.x -= (gx / l) * d;
    p.y -= (gy / l) * d;
    hit = true;
  }
  for (const s of bins.get(Math.floor(p.x / BIN) * 1000 + Math.floor(p.y / BIN)) || []) {
    const dx = p.x - s.x, dy = p.y - s.y, l = Math.hypot(dx, dy) || 1, over = s.r + r - l;
    if (over > 0) { p.x += (dx / l) * over; p.y += (dy / l) * over; hit = true; }
  }
  if (barrier && Math.abs(p.x - BARRIER.x) < BARRIER.half + r && Math.abs(p.y - BARRIER.y) < BARRIER.thick + r) {
    p.y = BARRIER.y + (p.y < BARRIER.y ? -1 : 1) * (BARRIER.thick + r);
    hit = true;
  }
  return hit;
}
/** Steht an dieser Stelle etwas im Weg? Für Schüsse. */
export function blocked(x, y, barrier) {
  if (depth(x, y) > -2) return true;
  if (barrier && Math.abs(x - BARRIER.x) < BARRIER.half && Math.abs(y - BARRIER.y) < BARRIER.thick) return true;
  for (const s of bins.get(Math.floor(x / BIN) * 1000 + Math.floor(y / BIN)) || []) if (Math.hypot(x - s.x, y - s.y) < s.r) return true;
  return false;
}
