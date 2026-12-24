// Alles Unbewegte am Tisch. Jede Funktion malt einmal je Auflösung in ein Offscreen-Bild,
// deshalb darf hier auch teurer Weichzeichner vorkommen. `s` ist Bildpunkte je Einheit.
import { ARCH, ARCS, BUMPERS, CORE, H, LANE, MID, POSTS, RAIL, RAMP, RUBBERS, SATELLITES, SLINGS, W, WALLS } from './table.js';
import { INSERTS, PLANET } from './inserts.js';
import { AMBER, CYAN, DISPLAY, LIFT, MAGENTA, TAU, VIOLET, WHITE, heat, rgba, seeded, trace } from './palette.js';

/** Innenraum: linke Wand, großer Bogen, rechte Wand der Abschussbahn */
function field(g) {
  g.moveTo(20, H); g.lineTo(20, 650); g.lineTo(52, 610); g.lineTo(52, 510); g.lineTo(20, 470); g.lineTo(20, 270);
  g.arc(ARCH.x, ARCH.y, ARCH.outer, Math.PI, 0);
  g.lineTo(520, H); g.closePath();
}

/** Alle Wände als Pfade, mit halber Dicke und Leuchtfarbe */
function eachWall(each) {
  WALLS.forEach((w, i) => each((g) => trace(g, w.pts), w.r, i === 2 ? '#7f9dff' : CYAN));
  for (const a of ARCS) each((g) => { g.moveTo(a.x + Math.cos(a.a0) * a.R, a.y + Math.sin(a.a0) * a.R); g.arc(a.x, a.y, a.R, a.a0, a.a1); }, a.r, CYAN);
  for (const p of POSTS) each((g) => { g.moveTo(p.x, p.y0); g.lineTo(p.x, p.y1); }, p.r, WHITE);
  each((g) => trace(g, RAMP.wall.pts), RAMP.wall.r, CYAN);
  for (const s of SLINGS) each((g) => trace(g, [s.a, s.b, s.c], true), s.r, VIOLET);
}

/** Pfeilform der Inserts, Spitze in Richtung a */
export function arrow({ x, y, a, r }) {
  const c = Math.cos(a), s = Math.sin(a), k = r / 9;
  return [[13, 0], [-7, -9], [-3, 0], [-7, 9]].map(([u, v]) => [x + (u * c - v * s) * k, y + (u * s + v * c) * k]);
}

export function letter(g, text, x, y, color) {
  g.fillStyle = color; g.font = `800 17px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, x, y + 1);
  g.textBaseline = 'alphabetic';
}

function screw(g, x, y, r, turn = 0.6) {
  g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(x + r * 0.3, y + r * 0.5, r * 1.12, 0, TAU); g.fill();
  const f = g.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.1, x, y, r);
  f.addColorStop(0, '#dfe9fb'); f.addColorStop(0.5, '#8492b0'); f.addColorStop(1, '#2b344b');
  g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(10,14,26,.85)'; g.lineWidth = r * 0.3; g.lineCap = 'round';
  for (const a of [turn, turn + Math.PI / 2]) { g.beginPath(); g.moveTo(x - Math.cos(a) * r * 0.55, y - Math.sin(a) * r * 0.55); g.lineTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55); g.stroke(); }
}

/** Runder Metallpfosten mit Neonring, rein optisch: steht auf Wandecken, die es schon gibt */
function post(g, x, y, r, color, s) {
  for (let k = 1; k > -LIFT; k--) { g.fillStyle = k > -3 ? '#1b2236' : '#39455f'; g.beginPath(); g.arc(x, y + k, r, 0, TAU); g.fill(); }
  g.save();
  g.shadowColor = color; g.shadowBlur = 8 * s;
  g.strokeStyle = color; g.lineWidth = 1.8; g.beginPath(); g.arc(x, y - LIFT, r, 0, TAU); g.stroke();
  g.restore();
  screw(g, x, y - LIFT, r * 0.72, x * 0.7);
}

// ---------- Boden ----------
export function paintFloor(g, s) {
  const random = seeded(4711);
  g.fillStyle = '#05060c';
  g.fillRect(0, 0, W, H);
  g.save();
  g.beginPath(); field(g); g.clip();
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#121936'); base.addColorStop(0.5, '#0b1022'); base.addColorStop(1, '#080a14');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  space(g, random);
  circuits(g, random);
  radar(g);
  planet(g);
  lanes(g);
  well(g);
  sockets(g);
  shadows(g, s);
  g.restore();
}

const haze = (g, x, y, r, color, a) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, rgba(color, a)); f.addColorStop(1, rgba(color, 0)); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); };

/** Nebel aus vielen kleinen Wolken entlang zweier Bänder, darüber Sternenstaub */
function space(g, random) {
  haze(g, 265, 235, 270, '#7a2ea8', 0.3);
  haze(g, 110, 470, 240, '#1c6fa8', 0.24);
  haze(g, 400, 700, 240, '#a83a6e', 0.16);
  g.globalCompositeOperation = 'lighter';
  const bands = [['#8a3bd0', 60, 470, 420, 150], ['#1f8fc4', 40, 640, 470, 380], ['#c43b86', 120, 880, 470, 610]];
  for (const [color, x0, y0, x1, y1] of bands) for (let i = 0; i < 46; i++) {
    const t = random(), off = (random() + random() - 1) * 85;
    haze(g, x0 + (x1 - x0) * t + off * 0.6, y0 + (y1 - y0) * t + off, 18 + random() * 58, color, 0.02 + random() * 0.05);
  }
  for (let i = 0; i < 900; i++) { // Staub sitzt dichter in den Bändern
    const b = bands[i % 3], t = random(), off = (random() + random() + random() - 1.5) * 90;
    g.fillStyle = `rgba(200,220,255,${0.05 + random() * 0.2})`;
    g.fillRect(b[1] + (b[3] - b[1]) * t + off * 0.6, b[2] + (b[4] - b[2]) * t + off, 0.9, 0.9);
  }
  for (let i = 0; i < 170; i++) {
    g.fillStyle = `rgba(225,236,255,${0.15 + random() ** 4 * 0.8})`;
    g.beginPath(); g.arc(random() * W, random() * H, 0.4 + random() ** 3 * 1.1, 0, TAU); g.fill();
  }
  for (const [x, y, r] of [[128, 196, 9], [404, 128, 7], [330, 352, 8], [160, 640, 7], [372, 842, 9], [440, 330, 6]]) {
    haze(g, x, y, r * 1.6, '#cfe4ff', 0.3);
    g.strokeStyle = 'rgba(225,240,255,.55)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 9; i++) { // Schliffkanten im Obsidian
    const x = random() * 480, y = 80 + random() * 820, w = 90 + random() * 150, f = g.createLinearGradient(x, y, x + w, y + w * 0.7);
    f.addColorStop(0, 'rgba(170,200,255,.05)'); f.addColorStop(1, 'rgba(170,200,255,0)');
    g.fillStyle = f;
    g.beginPath(); trace(g, [[x, y], [x + w, y + 14 + random() * 40], [x + w * 0.55, y + w * 0.75]], true); g.fill();
  }
}

/** Leiterbahnen: gerade Stücke mit 45°-Knicken, in Bündeln, am Ende ein Lötauge */
function circuits(g, random) {
  g.lineJoin = 'round';
  const pad = (x, y, color) => { g.fillStyle = '#0a0f1e'; g.strokeStyle = rgba(color, 0.42); g.lineWidth = 1.1; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); g.stroke(); };
  // Start, dann Schritte [dx, dy]
  const buses = [
    [CYAN, 5, 7, 0, [72, 655], [[0, -34], [38, -38], [0, -40]]],
    [CYAN, 4, 7, 0, [398, 655], [[0, -30], [-30, -30], [0, -44]]],
    [MAGENTA, 5, 6, 0, [172, 440], [[0, -58], [-34, -34], [0, -60]]],
    [CYAN, 5, 6, 0, [312, 440], [[0, -40], [44, -44], [0, -72]]],
    [AMBER, 4, 0, 7, [150, 742], [[58, 0], [26, 26], [44, 0]]],
    [AMBER, 4, 0, 7, [348, 742], [[-34, 0], [-20, 20], [-30, 0]]],
    [MAGENTA, 4, 7, 0, [236, 208], [[0, -18], [10, -10], [0, -16]]],
    [CYAN, 3, 6, 0, [70, 640], [[0, 0], [0, -190]]],
    [CYAN, 3, -6, 0, [430, 640], [[0, 0], [0, -190]]],
  ];
  for (const [color, n, gx, gy, from, steps] of buses) for (let i = 0; i < n; i++) {
    const pts = [[from[0] + gx * i, from[1] + gy * i]];
    steps.forEach(([dx, dy], k) => { const [x, y] = pts.at(-1), cut = k === steps.length - 1 ? 0.45 + 0.55 * random() : 1; pts.push([x + dx * cut, y + dy * cut]); });
    g.strokeStyle = rgba(color, 0.17); g.lineWidth = 1.1; g.beginPath(); trace(g, pts); g.stroke();
    pad(...pts[0], color); pad(...pts.at(-1), color);
  }
  // Kleine Chips mit Beinchen
  for (const [x, y, w, h] of [[214, 700, 30, 18], [268, 700, 18, 18]]) {
    g.strokeStyle = 'rgba(140,190,255,.26)'; g.lineWidth = 1;
    g.beginPath(); for (let i = 3; i < w; i += 5) { g.moveTo(x + i, y - 4); g.lineTo(x + i, y); g.moveTo(x + i, y + h); g.lineTo(x + i, y + h + 4); } g.stroke();
    g.fillStyle = 'rgba(9,13,26,.9)'; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h);
    g.fillStyle = 'rgba(140,190,255,.4)'; g.beginPath(); g.arc(x + 4, y + 4, 1.1, 0, TAU); g.fill();
  }
}

/** Konzentrische Radarringe mit Gradteilung um das Zentrum */
function radar(g) {
  const { x, y, r } = PLANET;
  const sweep = g.createConicGradient(-0.9, x, y);
  sweep.addColorStop(0, rgba(CYAN, 0.09)); sweep.addColorStop(0.16, rgba(CYAN, 0)); sweep.addColorStop(1, rgba(CYAN, 0));
  g.fillStyle = sweep; g.beginPath(); g.arc(x, y, 176, 0, TAU); g.fill();
  [[98, 0.2, []], [118, 0.13, []], [140, 0.22, [2, 5]], [158, 0.12, []], [176, 0.2, [14, 6]], [214, 0.09, []], [252, 0.07, [3, 9]]].forEach(([R, a, dash]) => {
    g.strokeStyle = rgba(CYAN, a); g.lineWidth = 1; g.setLineDash(dash); g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
  });
  g.setLineDash([]);
  g.strokeStyle = rgba(CYAN, 0.28); g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < 72; i++) { const a = i * TAU / 72, l = i % 6 ? 4 : 10; g.moveTo(x + Math.cos(a) * 176, y + Math.sin(a) * 176); g.lineTo(x + Math.cos(a) * (176 - l), y + Math.sin(a) * (176 - l)); }
  for (const a of [0.25, 1.25, 2.25, 3.25]) { const q = a * Math.PI / 2 * 2; g.moveTo(x + Math.cos(q) * (r + 24), y + Math.sin(q) * (r + 24)); g.lineTo(x + Math.cos(q) * 158, y + Math.sin(q) * 158); }
  g.stroke();
}

function planet(g) {
  const { x, y, r } = PLANET;
  haze(g, x - 26, y - 34, r * 1.9, '#3b7bd6', 0.26);
  const body = g.createRadialGradient(x - 30, y - 38, 8, x, y, r);
  body.addColorStop(0, '#31538a'); body.addColorStop(0.5, '#142042'); body.addColorStop(1, '#070a14');
  g.fillStyle = body;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
  g.strokeStyle = 'rgba(130,190,255,.09)';
  for (let i = -4; i < 5; i++) { g.lineWidth = 3 + (i & 1) * 5; g.beginPath(); g.ellipse(x, y + i * 19, r * 1.25, 13, -0.24, 0, TAU); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(150,215,255,.8)'; g.lineWidth = 1.8;
  g.beginPath(); g.arc(x, y, r - 0.8, Math.PI * 0.86, Math.PI * 1.7); g.stroke();
  g.strokeStyle = '#0a1020'; g.lineWidth = 8; g.beginPath(); g.arc(x, y, r + 13, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(170,205,255,.22)'; g.lineWidth = 1; for (const d of [8.5, 17.5]) { g.beginPath(); g.arc(x, y, r + d, 0, TAU); g.stroke(); }
}

function lanes(g) {
  // Schussbahnen unter den Pfeilketten
  const lane = (pts, color) => { for (const [w, a] of [[24, 0.07], [16, 0.07]]) { g.strokeStyle = rgba(color, a); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(...pts[0]); g.quadraticCurveTo(...pts[1], ...pts[2]); g.stroke(); } };
  lane([[142, 512], [48, 390], [41, 280]], CYAN);
  lane([[356, 540], [380, 478], [394, 440]], CYAN);
  g.lineCap = 'butt';
  g.fillStyle = 'rgba(255,255,255,.035)';
  g.fillRect(LANE.left, 270, LANE.right - LANE.left, H);
  for (let i = 0; i < 7; i++) { g.strokeStyle = rgba(CYAN, 0.12 + i * 0.04); g.lineWidth = 2; g.beginPath(); trace(g, [[489, 800 - i * 70], [499, 790 - i * 70], [509, 800 - i * 70]]); g.stroke(); }
  // Fassung der Target-Bänke
  for (const m of [1, -1]) {
    const X = (x) => (m > 0 ? x : 2 * MID - x);
    g.fillStyle = 'rgba(255,180,60,.07)'; g.beginPath(); trace(g, [[X(54), 510], [X(92), 518], [X(92), 602], [X(54), 610]], true); g.fill();
    g.strokeStyle = rgba(AMBER, 0.32); g.lineWidth = 1.2; g.beginPath(); trace(g, [[X(74), 514], [X(92), 518], [X(92), 602], [X(74), 606]]); g.stroke();
  }
}

/** Schacht des Obsidian-Cores: Trichter mit Stufen, außen eine gefräste Fassung */
function well(g) {
  const { x, y, r } = CORE;
  haze(g, x, y, 74, '#ff5a3c', 0.2);
  g.fillStyle = '#0b1020'; g.beginPath(); g.arc(x, y, r + 7, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(200,220,255,.35)'; g.lineWidth = 1; g.stroke();
  for (let i = 0; i < 24; i++) { const a = i * TAU / 24; g.strokeStyle = `rgba(255,150,90,${i % 3 ? 0.25 : 0.7})`; g.beginPath(); g.moveTo(x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2)); g.lineTo(x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6)); g.stroke(); }
  for (let k = 0; k < 6; k++) { const v = 26 - k * 4; g.fillStyle = `rgb(${v + 12},${v >> 1},${v})`; g.beginPath(); g.arc(x, y + k * 0.5, r - k * 2.4, 0, TAU); g.fill(); }
  g.fillStyle = '#020206'; g.beginPath(); g.arc(x, y + 2, r - 13, 0, TAU); g.fill();
}

/** Unbeleuchtete Inserts: farbiges Glas in einer gefrästen Fassung */
function sockets(g) {
  for (const l of INSERTS) {
    const shape = (grow) => { g.beginPath(); if (l.kind === 'arrow') trace(g, arrow({ ...l, r: l.r + grow }), true); else g.arc(l.x, l.y, l.r + grow, 0, TAU); };
    g.lineJoin = 'round';
    shape(2); g.fillStyle = 'rgba(0,0,0,.6)'; g.fill();
    g.strokeStyle = 'rgba(200,220,255,.2)'; g.lineWidth = 0.8; g.stroke();
    shape(0);
    const f = g.createLinearGradient(l.x, l.y - l.r, l.x, l.y + l.r);
    f.addColorStop(0, rgba(l.color, 0.34)); f.addColorStop(1, rgba(l.color, 0.1));
    g.fillStyle = f; g.fill();
    g.strokeStyle = rgba(l.color, 0.6); g.lineWidth = 1.1; g.stroke();
    if (l.letter) letter(g, l.letter, l.x, l.y, rgba(WHITE, 0.55));
  }
}

/** Weiche Schlagschatten. Das Licht kommt von links oben: je höher ein Teil, desto weiter rückt der Schatten. */
function shadows(g, s) {
  const cast = (height, blur, alpha, paint) => {
    g.save();
    // Das Teil selbst liegt weit außerhalb, nur sein Schatten fällt ins Bild.
    g.shadowColor = `rgba(0,0,0,${alpha})`; g.shadowBlur = blur * s; g.shadowOffsetX = (2000 + height * 0.55) * s; g.shadowOffsetY = height * s;
    g.translate(-2000, 0);
    g.fillStyle = g.strokeStyle = '#000'; g.lineCap = g.lineJoin = 'round';
    paint(); g.restore();
  };
  eachWall((path, r) => cast(8, 9, 0.8, () => { g.lineWidth = r * 2 + 3; g.beginPath(); path(g); g.stroke(); }));
  for (const sl of SLINGS) cast(9, 12, 0.7, () => { g.beginPath(); trace(g, [sl.a, sl.b, sl.c], true); g.fill(); });
  for (const b of BUMPERS) { cast(17, 17, 0.85, () => { g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill(); }); cast(4, 6, 0.8, () => { g.beginPath(); g.arc(b.x, b.y, b.r + 1, 0, TAU); g.fill(); }); }
  for (const c of [...SATELLITES, ...RUBBERS]) cast(11, 9, 0.8, () => { g.beginPath(); g.arc(c.x, c.y, c.r + 1, 0, TAU); g.fill(); });
  cast(24, 10, 0.75, () => { g.lineWidth = 5; for (const d of [-10, 10]) { g.beginPath(); trace(g, offset(d)); g.stroke(); } g.globalAlpha = 0.35; g.lineWidth = 20; g.beginPath(); trace(g, RAIL.pts); g.stroke(); });
}

// ---------- Wände, Rahmen und Blenden ----------
/** Mit `hot` entstehen dieselben Wände in den Farben des Overdrive. */
export function paintWalls(g, s, hot) {
  const tone = (c) => (hot ? heat(c) : c);
  g.lineCap = g.lineJoin = 'round';
  g.save();
  g.translate(0, -LIFT);
  g.beginPath(); g.rect(-5, -5, W + 10, H + 30); field(g);
  const slab = g.createLinearGradient(0, 0, W, 420);
  slab.addColorStop(0, '#26304c'); slab.addColorStop(0.35, '#0e1322'); slab.addColorStop(0.7, '#0b0e1a'); slab.addColorStop(1, '#221a3e');
  g.fillStyle = slab; g.fill('evenodd');
  g.lineWidth = 1;
  for (const k of [12, 17, 26]) { g.strokeStyle = `rgba(190,215,255,${0.24 - k * 0.006})`; g.beginPath(); g.arc(ARCH.x, ARCH.y, ARCH.outer + k, -Math.PI * 0.86, -Math.PI * 0.14); g.stroke(); }
  g.restore();
  for (const [x, y] of [[30, 38], [510, 38], [68, 84], [472, 84], [9, 300], [531, 300], [9, 560], [531, 560], [9, 820], [531, 820], [34, 530], [34, 586], [464, 530], [464, 586]]) screw(g, x, y - LIFT, 4, x + y);

  // Glaskörper: Füße, Flanke, Oberkante
  const glass = (pts, color) => {
    g.beginPath(); trace(g, pts.map(([x, y]) => [x, y - LIFT]), true);
    const ys = pts.map((p) => p[1]), f = g.createLinearGradient(0, Math.min(...ys) - LIFT, 0, Math.max(...ys));
    f.addColorStop(0, rgba(color, 0.42)); f.addColorStop(0.5, rgba(color, 0.12)); f.addColorStop(1, 'rgba(8,11,20,.6)');
    g.fillStyle = 'rgba(8,11,20,.8)'; g.fill();
    g.fillStyle = f; g.fill();
  };
  eachWall((path, r) => {
    for (let k = 2; k >= -LIFT + 1; k--) {
      const t = (2 - k) / (LIFT + 1);
      g.strokeStyle = `rgb(${10 + 20 * t},${14 + 32 * t},${26 + 54 * t})`;
      g.lineWidth = r * 2;
      g.save(); g.translate(0, k); g.beginPath(); path(g); g.stroke(); g.restore();
    }
  });
  for (const o of SLINGS) {
    glass([o.a, o.b, o.c], tone(VIOLET));
    // Innerer Glasrand
    const cx = (o.a[0] + o.b[0] + o.c[0]) / 3, cy = (o.a[1] + o.b[1] + o.c[1]) / 3 - LIFT;
    g.strokeStyle = rgba(tone(VIOLET), 0.45); g.lineWidth = 1; g.beginPath(); trace(g, [o.a, o.b, o.c].map(([x, y]) => [cx + (x - cx) * 0.66, cy + (y - LIFT - cy) * 0.66]), true); g.stroke();
  }
  glass(RAMP.wall.pts, tone(CYAN));
  eachWall((path, r, cold) => {
    const color = tone(cold);
    g.save();
    g.translate(0, -LIFT);
    g.strokeStyle = rgba(color, 0.22); g.lineWidth = r * 2 + 2; g.beginPath(); path(g); g.stroke();
    g.shadowColor = color; g.shadowBlur = 9 * s;
    g.strokeStyle = color; g.lineWidth = 1.7; g.beginPath(); path(g); g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 0.6; g.beginPath(); path(g); g.stroke();
    g.restore();
  });
  // Pfosten auf den vorhandenen Ecken
  for (const o of SLINGS) for (const [x, y] of [o.a, o.b, o.c]) post(g, x, y, 5.6, tone(VIOLET), s);
  for (const x of [54, 2 * MID - 54]) post(g, x, 690, 5, tone(CYAN), s);
  for (const p of POSTS) { screw(g, p.x, p.y0 - LIFT, 3.2, p.x); screw(g, p.x, p.y1 - LIFT, 3.2, p.x + 1); }
  for (const p of [RAMP.wall.pts[0], RAMP.wall.pts.at(-1)]) post(g, ...p, 5, tone(CYAN), s);
  post(g, 70, 382, 4.6, tone(CYAN), s);
  aprons(g, s, tone(CYAN));
}

/** Blenden unten, unter denen die verlorene Kugel verschwindet: gebürstetes Metall mit Rillen */
function aprons(g, s, edgeColor) {
  const random = seeded(99);
  for (const m of [1, -1]) {
    const X = (x) => (m > 0 ? x : 2 * MID - x), edge = [[20, 884], [66, 884], [150, 914], [204, 962]], pts = [...edge, [20, 962]].map(([x, y]) => [X(x), y]);
    g.save();
    g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 14 * s; g.shadowOffsetY = -3 * s;
    g.beginPath(); trace(g, pts, true); g.fillStyle = '#0b0f1c'; g.fill();
    g.restore();
    g.save();
    g.beginPath(); trace(g, pts, true); g.clip();
    const f = g.createLinearGradient(X(20), 884, X(190), 962);
    [[0, '#33405f'], [0.22, '#161d31'], [0.42, '#46557a'], [0.52, '#1a2238'], [0.8, '#0e1322'], [1, '#2b2350']].forEach((c) => f.addColorStop(...c));
    g.fillStyle = f; g.fillRect(0, 870, W, 100);
    for (let y = 884; y < 962; y += 0.8) { g.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${random() * 0.055})`; g.fillRect(0, y, W, 0.8); }
    // Rillen folgen der Schrägkante, je eine dunkle und eine helle Linie
    for (let k = 8; k < 20; k += 5.5) for (const [dy, c] of [[0, 'rgba(0,0,0,.6)'], [1, 'rgba(190,215,255,.2)']]) { g.strokeStyle = c; g.lineWidth = 1; g.beginPath(); trace(g, edge.map(([x, y]) => [X(x), y + k + dy])); g.stroke(); }
    // Abgesetztes Schriftfeld
    g.beginPath(); g.roundRect(m > 0 ? 34 : X(136), 917, 102, 30, 6); g.fillStyle = 'rgba(5,8,16,.72)'; g.fill(); g.strokeStyle = 'rgba(170,205,255,.28)'; g.stroke();
    g.restore();
    g.save();
    g.shadowColor = edgeColor; g.shadowBlur = 9 * s;
    g.strokeStyle = edgeColor; g.lineWidth = 1.7; g.beginPath(); trace(g, pts.slice(0, 4)); g.stroke();
    g.shadowBlur = 5 * s;
    g.fillStyle = WHITE; g.font = `800 20px ${DISPLAY}`; g.textAlign = 'center';
    g.fillText(m > 0 ? 'OBSIDIAN' : 'CADET', X(85), 939.5);
    g.restore();
    screw(g, X(27), 953, 3, m); screw(g, X(172), 953, 3, 1 + m); screw(g, X(30), 906, 3, 2);
  }
}

// ---------- Rampe und Glas ----------
const RAIL_LIFT = LIFT * 1.5;
function offset(d) {
  const p = RAIL.pts.slice(7);
  return p.map(([x, y], i) => { const [ax, ay] = p[Math.max(0, i - 1)], [bx, by] = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay); return [x - (by - ay) / l * d, y + (bx - ax) / l * d]; });
}

/** Wireform: zwei dicke Glasdrähte mit Glanzkante, Querbügel darunter, dazwischen ein Hauch Glas */
export function paintRail(g, s) {
  g.save();
  g.translate(0, -RAIL_LIFT);
  g.lineJoin = 'round';
  const a = offset(-11), b = offset(11), line = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); trace(g, pts); g.stroke(); };
  line(RAIL.pts.slice(7), 22, 'rgba(110,200,255,.085)');
  for (let i = 10; i < a.length; i += 13) {
    // Bügel hängt unter den Drähten durch
    const [x0, y0] = a[i], [x1, y1] = b[i], mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + 6;
    for (const [w, c, dy] of [[3.4, '#1c2a44', 0.8], [2, '#7f9cc4', 0], [0.7, '#eaf6ff', -0.5]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0 + dy); g.quadraticCurveTo(mx, my + dy, x1, y1 + dy); g.stroke(); }
  }
  for (const side of [a, b]) {
    g.save(); g.shadowColor = CYAN; g.shadowBlur = 8 * s; line(side, 4.6, '#173a57'); g.restore();
    line(side, 3.4, '#3f9fc6');
    g.save(); g.translate(-0.7, -0.8); line(side, 1.3, '#f2fdff'); g.restore();
  }
  for (const side of [a, b]) for (const p of [side[0], side.at(-1)]) { g.fillStyle = '#dff8ff'; g.beginPath(); g.arc(...p, 2.6, 0, TAU); g.fill(); }
  g.restore();
}

/** Spiegelung der Deckscheibe: zwei schräge, sehr schwache Bahnen und eine Lichtkante */
export function paintGlass(g) {
  const band = (x, w, a) => {
    const f = g.createLinearGradient(x, 0, x + w, w * 0.45);
    f.addColorStop(0, 'rgba(215,232,255,0)'); f.addColorStop(0.12, `rgba(215,232,255,${a})`); f.addColorStop(0.8, `rgba(215,232,255,${a * 0.35})`); f.addColorStop(1, 'rgba(215,232,255,0)');
    g.fillStyle = f;
    g.beginPath(); trace(g, [[x, 0], [x + w, 0], [x + w - 430, H], [x - 430, H]], true); g.fill();
  };
  band(300, 190, 0.055);
  band(530, 60, 0.05);
  const top = g.createLinearGradient(0, 0, 0, 130);
  top.addColorStop(0, 'rgba(215,232,255,.07)'); top.addColorStop(1, 'rgba(215,232,255,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, 130);
}
