// Figuren werden in jedem Bild frisch gezeichnet, damit sie blinzeln, wippen und reagieren können.
// Ursprung ist immer der Punkt am Boden zwischen den Füßen.
import { TAU, clamp } from './world.js';
import { box, oval, poly, line, fade } from './sprites.js';

const shade = (g, rx, ry, a = 0.42) => { oval(g, 0, 1, rx, ry, `rgba(4,5,12,${a * 0.5})`); oval(g, 0, 1, rx * 0.78, ry * 0.78, `rgba(4,5,12,${a})`); };
function heart(g, x, y, s, color) {
  g.beginPath();
  g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.7, y - s * 1.1, x, y - s * 0.3);
  g.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.5, y - s * 0.2, x, y + s * 0.9);
  g.fillStyle = color;
  g.fill();
}
const lid = (t, seed = 0) => { const c = (t + seed) % 3.7; return c < 0.14 ? Math.abs(c - 0.07) / 0.07 : 1; };

/** Display-Gesicht: normal, heart, focus, ask, ouch, joy, low */
function face(g, mood, t, dx, dy, color = '#7fe9ff') {
  g.save();
  g.translate(dx, dy);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = 2.3;
  const both = (fn) => { fn(-5); fn(5); };
  if (mood === 'heart') both((x) => heart(g, x, 0, 3.4 + Math.sin(t * 8) * 0.4, '#ff8fb0'));
  else if (mood === 'ask') { g.font = '700 14px "IBM Plex Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd27a'; g.fillText('?', Math.sin(t * 5) * 1.5, 0.8); } else if (mood === 'ouch') both((x) => { const s = Math.sign(x); g.strokeStyle = '#ff9a80'; g.beginPath(); g.moveTo(x + s * 2.2, -3); g.lineTo(x - s * 1.6, 0); g.lineTo(x + s * 2.2, 3); g.stroke(); });
  else if (mood === 'joy') both((x) => { g.beginPath(); g.arc(x, 1.6, 3, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); });
  else if (mood === 'focus') both((x) => { const s = Math.sign(x); g.fillStyle = '#ffc46b'; g.beginPath(); g.moveTo(x - 2.6, s < 0 ? -3.4 : -0.6); g.lineTo(x + 2.6, s < 0 ? -0.6 : -3.4); g.lineTo(x + 2.2, 3.2); g.lineTo(x - 2.2, 3.2); g.closePath(); g.fill(); });
  else {
    const o = mood === 'low' ? 0.35 : lid(t);
    if (mood === 'low') g.fillStyle = '#ff9a80';
    both((x) => { g.beginPath(); g.roundRect(x - 1.9, -3.6 * o, 3.8, Math.max(1.2, 7.2 * o), 1.9); g.fill(); });
  }
  g.restore();
}

export function rover(g, { t, look, roll = 0, speed = 0, mood = 'normal', swing = 0, safe = 0, level = 0, mag = false, emp = false }) {
  const cx = Math.cos(look), cy = Math.sin(look), bob = Math.sin(roll * 0.16) * Math.min(1, speed / 120) * 1.3 + Math.sin(t * 2.4) * 0.5;
  shade(g, 20, 8.5);
  if (safe > 0 && Math.sin(t * 38) > 0.35) g.globalAlpha = 0.42;
  const back = cy < -0.55;
  // Ketten
  for (const s of [-1, 1]) {
    const x = s * 11.5;
    box(g, x - 5.5, -10, 11, 12, 4.5, '#262a3c', '#4c5270', 1);
    for (let i = 0; i < 3; i++) { const y = -8 + ((i * 4 + (roll * 0.28 * (cy >= 0 ? 1 : -1))) % 12 + 12) % 12; if (y > -9 && y < 1) line(g, [[x - 4, y], [x + 4, y]], '#5d6486', 1.3, 'butt'); }
  }
  const wrench = () => {
    const a = look + (swing > 0 ? (swing / 0.2) * 2.4 - 1.2 : 0.9), r = swing > 0 ? 24 : 19;
    g.save(); g.translate(Math.cos(a) * r, -14 + Math.sin(a) * r * 0.75 + bob); g.rotate(a);
    line(g, [[-7, 0], [6, 0]], '#c9d0e6', 3.6); g.beginPath(); g.arc(9, 0, 4.4, 0.75, TAU - 0.75); g.strokeStyle = swing > 0 ? '#fff0c4' : '#ffb75e'; g.lineWidth = 3; g.stroke(); g.restore();
  };
  if (Math.sin(look + (swing > 0 ? 0 : 0.9)) < 0) wrench();
  g.save();
  g.translate(0, bob);
  g.rotate(clamp(cx * speed * 0.0005, -0.1, 0.1));
  // Körper
  box(g, -17, -33, 34, 27, 11, fade(g, -17, -33, 15, -6, '#fffaf0', '#efe2cb', '#b7a58f'), '#6d6068', 1.1);
  box(g, -16.4, -12.6, 32.8, 3.6, 1.6, '#ffb75e');
  if (mag) for (const s of [-1, 1]) box(g, s * 17 - 2.5, -26, 5, 9, 2, '#ff6d5a', '#5a2a2a', 0.8);
  if (emp) { box(g, 6, -38, 9, 6, 2, '#3f4868', '#8fe6ff', 1); }
  if (back) {
    box(g, -9, -28, 18, 12, 3, '#cbbca4', '#93846f', 1);
    for (const y of [-25, -22, -19]) line(g, [[-6, y], [6, y]], '#877a68', 1.3);
  } else {
    const fx = cx * 4.2, fy = cy * 1.6;
    box(g, -12.5 + fx, -29 + fy, 25, 16.5, 6.4, '#0c1320', '#4a5272', 1.4);
    face(g, mood, t, fx * 1.25, -20.8 + fy);
    g.beginPath(); g.moveTo(-8.5 + fx, -26.6 + fy); g.lineTo(-3 + fx, -26.6 + fy); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.2; g.stroke();
  }
  // Antenne, Birne wird mit jedem Puls-Upgrade größer
  const lean = -cx * Math.min(6, speed * 0.02) + Math.sin(t * 3) * 0.8;
  g.beginPath(); g.moveTo(-6, -32.5); g.quadraticCurveTo(-6, -39, -6 + lean, -43); g.strokeStyle = '#8d8494'; g.lineWidth = 1.9; g.stroke();
  oval(g, -6 + lean, -44.5, 2.9 + level * 0.7, 2.9 + level * 0.7, '#ffcf8a', '#a8683a', 1);
  g.restore();
  if (Math.sin(look + (swing > 0 ? 0 : 0.9)) >= 0) wrench();
  g.globalAlpha = 1;
}

const CAST = {
  nimbus(g, t, mood) {
    const y = Math.sin(t * 1.7) * 1.6;
    shade(g, 19, 7.5);
    box(g, -11, -9, 22, 10, 4, '#363c56', '#5d6486', 1); oval(g, -6, 1, 3.6, 3.2, '#1d2032'); oval(g, 6, 1, 3.6, 3.2, '#1d2032');
    g.save(); g.translate(0, y);
    line(g, [[0, -40], [0, -52]], '#8d95b4', 2);
    const spin = t * 3; for (let i = 0; i < 3; i++) { const a = spin + (i * TAU) / 3, x = Math.cos(a) * 10; line(g, [[0, -52], [x, -52 + Math.sin(a) * 2.4]], '#aab2cf', 1.4); oval(g, x, -52 + Math.sin(a) * 2.4, 2.6, 2.6, '#ffb75e'); }
    // Wolkenkörper
    g.beginPath(); for (const [x, yy, r] of [[-11, -19, 10], [11, -19, 10], [0, -16, 11], [-7, -30, 10.5], [7, -31, 10]]) { g.moveTo(x + r, yy); g.arc(x, yy, r, 0, TAU); }
    g.fillStyle = fade(g, 0, -42, 0, -6, '#ffffff', '#cfdcf2', '#8a9cc4'); g.fill();
    box(g, -12, -30, 24, 15, 6, '#0f1828', '#52608a', 1.2); face(g, mood || 'normal', t + 1.3, 0, -22.4, '#ffd27a');
    g.restore();
  },
  moosbert(g, t, mood) {
    shade(g, 20, 8); const sway = Math.sin(t * 1.1) * 0.05;
    for (const x of [-9, 3]) box(g, x, -7, 7, 8, 2, '#3d4a44');
    box(g, -15, -30, 30, 25, 5, fade(g, -15, 0, 15, 0, '#7fb08c', '#5b8a6e', '#38574d'), '#2a3f3a', 1.2); box(g, -15, -12, 30, 3, 1, '#c98d5c');
    box(g, -11, -26, 22, 13, 4, '#0f1c1a', '#3f6354', 1.2); face(g, mood || (Math.sin(t * 0.5) > 0.6 ? 'joy' : 'normal'), t + 2.6, 0, -19.6, '#9dffb8');
    // Blumentopf auf dem Kopf
    poly(g, [[-11, -39], [11, -39], [8, -30], [-8, -30]], fade(g, -11, 0, 11, 0, '#d38a5e', '#8a4f38'), '#5a3428', 1); box(g, -12.5, -42, 25, 4, 1.6, '#e0996c');
    g.save(); g.translate(0, -42); g.rotate(sway);
    for (const [a, l] of [[-0.8, 13], [-0.3, 19], [0.25, 17], [0.8, 12]]) { const x = Math.sin(a) * l, y = -Math.cos(a) * l; line(g, [[0, 0], [x, y]], '#5fbf80', 1.8); oval(g, x, y, 3.6, 3.6, a === -0.3 ? '#ffd27a' : '#8ff0a8'); }
    g.restore();
    line(g, [[15, -20], [22, -15 + Math.sin(t * 2)]], '#5b8a6e', 3.4); box(g, 20, -16 + Math.sin(t * 2), 11, 9, 2, '#a9b2cc', '#5a6180', 1); line(g, [[31, -13 + Math.sin(t * 2)], [37, -18 + Math.sin(t * 2)]], '#a9b2cc', 2);
  },
  piep(g, t, mood) {
    shade(g, 8, 3.6, 0.3); g.save(); g.translate(0, -24 + Math.sin(t * 3.4) * 3); g.rotate(Math.sin(t * 2.1) * 0.08);
    line(g, [[0, -8], [0, -13]], '#8d95b4', 1.6); const w = Math.abs(Math.cos(t * 34)) * 12 + 2; oval(g, 0, -13, w, 1.6, 'rgba(200,225,255,.55)');
    for (const s of [-1, 1]) line(g, [[s * 8, 2], [s * 12, 6]], '#8d95b4', 1.8);
    oval(g, 0, 0, 10, 9.4, fade(g, -8, -8, 8, 8, '#fff4dc', '#ffc67a', '#c97a45'), '#7a4a34', 1.1); box(g, -7.5, -4.6, 15, 9.4, 4.4, '#141a28');
    g.scale(0.7, 0.7); face(g, mood || 'normal', t + 0.7, 0, 0.2, '#8fe6ff'); g.restore();
  },
  bollo(g, t, mood) { guard(g, { t, face: Math.PI / 2, mode: 'friend', mood }); },
  funk(g, t) {
    shade(g, 16, 6); box(g, -16, -30, 32, 29, 5, fade(g, 0, -30, 0, 0, '#59617e', '#2b3046'), '#8d95b4', 1.3); line(g, [[9, -30], [15, -48]], '#aab2cf', 2); oval(g, 15, -48, 2.4, 2.4, '#ffb75e');
    oval(g, -5, -15, 8, 8, '#171b2b', '#6a708a', 1.2); for (let i = 0; i < 4; i++) box(g, 6, -24 + i * 5, 3 + Math.abs(Math.sin(t * 7 + i)) * 5, 2.4, 1, '#72e0ff');
  },
  rover(g, t, mood) { rover(g, { t, look: Math.PI / 2, mood: mood || 'normal' }); },
};
export const person = (g, id, t, mood) => CAST[id](g, t, mood);

// ---------- Gegner ----------
const GEL = { green: ['#d6ffe9', '#5ff0b0', '#1f9f86'], pink: ['#ffe0f1', '#ff94c8', '#b64d92'], violet: ['#eee2ff', '#b48cff', '#6a48c4'] };
export function slime(g, e, t) {
  const air = e.hop > 0 ? Math.sin((1 - e.hop / 0.46) * Math.PI) : 0, ready = !e.hop && e.wait < 0.18 ? 1 - e.wait / 0.18 : 0;
  const sx = 1 + ready * 0.22 - air * 0.14 + Math.sin(t * 4 + e.t) * 0.03, sy = 2 - sx, c = GEL[e.color];
  shade(g, 15 - air * 4, 6 - air * 1.6, 0.36);
  g.save(); g.translate(0, -air * 20); g.scale(sx, sy); g.globalAlpha = e.flash ? 1 : 0.84;
  g.beginPath(); g.moveTo(-15, -2); g.bezierCurveTo(-17, -26, 17, -26, 15, -2); g.quadraticCurveTo(8, 3, 0, 1); g.quadraticCurveTo(-8, 3, -15, -2); g.closePath();
  g.fillStyle = e.flash ? '#fff' : fade(g, 0, -21, 0, 2, ...c); g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.1; g.stroke();
  g.globalAlpha = 0.5; oval(g, 5, -5, 2.6, 2.2, c[0]); oval(g, -7, -6, 1.6, 1.4, c[0]); g.globalAlpha = 0.85; oval(g, -5.5, -14.5, 3.6, 2.1, '#fff'); g.globalAlpha = 1;
  const lx = Math.cos(e.face) * 2.6, o = e.stun > 0 ? 0.3 : lid(t, e.t);
  for (const s of [-1, 1]) oval(g, s * 4.6 + lx, -9.4, 1.9, 2.7 * o + 0.3, '#16253a');
  if (e.seen) { g.beginPath(); g.arc(lx, -5.6, 2.2, 0.2, Math.PI - 0.2); g.strokeStyle = '#16253a'; g.lineWidth = 1.3; g.stroke(); }
  g.restore();
}
export function zapper(g, e, t) {
  const aim = e.mode === 'aim', blink = aim && Math.sin(t * (e.wait < 0.25 ? 70 : 34)) > 0, tired = e.mode === 'tired' || e.stun > 0;
  const jit = aim ? (Math.random() - 0.5) * 1.8 : 0, a = e.face, walk = Math.sin(t * 22) * Math.min(1, Math.hypot(e.vx, e.vy) / 60);
  shade(g, 15, 6.4); g.save(); g.translate(jit, -7 + (tired ? 1.5 : 0)); g.scale(1, 0.82); g.rotate(a);
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) line(g, [[i * 6, s * 7], [i * 7 + walk * 2.4 * (i || 1) * s, s * 14]], '#59607e', 2.2);
  const hot = e.flash ? '#ffffff' : blink ? (e.wait < 0.25 ? '#ff4a3a' : '#ff8a3c') : null;
  oval(g, 0, 0, 14, 10.5, hot || fade(g, 0, -10, 0, 10, '#8f98bd', '#565d80', '#2f3450'), '#1f2236', 1.3); line(g, [[-13, 0], [7, 0]], hot ? '#fff0d0' : '#22263a', 1.5);
  oval(g, 10.5, 0, 6, 7, hot || '#3a4060', '#1f2236', 1.2); for (const s of [-1, 1]) { oval(g, 13, s * 3.2, 1.9, 1.9, tired ? '#5f6684' : hot ? '#fff' : '#ffb75e'); line(g, [[14, s * 4], [21, s * 8]], '#aab2cf', 1.6); oval(g, 21, s * 8, 1.7, 1.7, '#ffd27a'); }
  oval(g, -5, -4.5, 3.4, 1.6, 'rgba(255,255,255,.35)'); g.restore();
  if (tired) for (let i = 0; i < 3; i++) { const b = t * 5 + (i * TAU) / 3; oval(g, Math.cos(b) * 11, -23 + Math.sin(b) * 3, 1.7, 1.7, '#ffe3a8'); }
}
export function cleaner(g, e, t) {
  shade(g, 17, 7); g.save(); g.translate(0, -3 + Math.sin(t * 6) * 0.7);
  for (let i = 0; i < 6; i++) { const a = t * 9 + (i * TAU) / 6; line(g, [[Math.cos(a) * 11, Math.sin(a) * 5], [Math.cos(a) * 17, Math.sin(a) * 7.6 + 1.4]], '#7f88aa', 2); }
  const hot = e.warn > 0;
  oval(g, 0, -4, 15, 10.5, e.flash ? '#fff' : '#3a4060', '#1f2236', 1.2); oval(g, 0, -8.5, 14.4, 10, e.flash ? '#fff' : fade(g, -12, -16, 12, 0, '#f0eef0', '#b4b6c8', '#6d7290'), '#4a4f68', 1.1);
  const fx = Math.cos(e.face) * 3.4, fy = Math.sin(e.face) * 1.8; box(g, -8.5 + fx, -14 + fy, 17, 9.4, 4.4, '#1a0f18', '#5a4a5c', 1);
  const r = hot ? 3.4 + Math.sin(t * 40) * 1 : e.stun > 0 ? 1.4 : 2.7; oval(g, fx * 1.5, -9.4 + fy, r, r, hot ? '#ffd0a0' : '#ff5d4a');
  line(g, [[-9, -16.5], [-9, -24]], '#8d95b4', 1.5); oval(g, -9, -24.6, 2, 2, hot && Math.sin(t * 40) > 0 ? '#fff' : '#ff5d4a'); g.restore();
}
export function guard(g, e) {
  const { t, mode } = e, down = mode === 'broken', friend = mode === 'friend', lift = mode === 'lift' ? Math.sin(Math.min(1, (0.85 - e.wait) / 0.7) * Math.PI * 0.5) * 20 : 0;
  shade(g, 42 - lift * 0.6, 16 - lift * 0.2, 0.5);
  g.save(); g.translate(mode === 'aim' ? (Math.random() - 0.5) * 2.4 : 0, -lift); g.rotate(down ? Math.sin(t * 9) * 0.05 + 0.09 : Math.sin(t * (friend ? 1.4 : 5)) * 0.018);
  for (const s of [-1, 1]) { box(g, s * 25 - 11, -18, 22, 21, 8, '#262a3c', '#4c5270', 1.4); for (let i = 0; i < 4; i++) line(g, [[s * 25 - 8, -14 + i * 5], [s * 25 + 8, -14 + i * 5]], '#59608a', 1.6, 'butt'); }
  const hit = e.flash > 0;
  box(g, -34, -66, 68, 54, 13, hit ? '#fff' : fade(g, -34, -66, 30, -12, '#c9c1ee', '#8a80bd', '#4b4478'), '#2c2849', 1.8); box(g, -33, -25, 66, 6, 2, friend ? '#6df5b8' : '#ffb75e'); for (let x = -30; x < 30; x += 12) if (!friend) poly(g, [[x, -25], [x + 6, -25], [x + 2, -19], [x - 4, -19]], '#332e54');
  for (const s of [-1, 1]) { const y = -38 + Math.sin(t * 3 + s) * 2 - lift * 0.4; line(g, [[s * 33, -46], [s * 45, y]], '#5d5788', 7); oval(g, s * 47, y + 4, 8, 8, '#9189bd', '#332e54', 1.6); }
  const fx = Math.cos(e.face) * 6, fy = Math.sin(e.face) * 3; box(g, -23 + fx, -58 + fy, 46, 25, 9, '#0e1020', '#5d5788', 1.8);
  g.save(); g.translate(fx * 1.2, -45.5 + fy); g.scale(1.75, 1.75);
  face(g, e.mood || (friend ? 'joy' : down ? 'ouch' : mode === 'idle' || mode === 'sleep' ? 'normal' : 'focus'), t, 0, 0, friend ? '#9dffb8' : '#ff9a80'); g.restore();
  line(g, [[16, -66], [20, -80]], '#8a80bd', 2.6); oval(g, 20, -81, 4, 4, friend ? '#6df5b8' : '#ff5d4a'); box(g, -24, -71, 20, 6, 2, '#5d5788'); g.restore();
  if (down) for (let i = 0; i < 4; i++) { const b = t * 4 + (i * TAU) / 4; oval(g, Math.cos(b) * 26, -80 + Math.sin(b) * 6, 2.8, 2.8, '#ffe3a8'); }
}

// ---------- Fundstücke ----------
export function scrap(g, v, z) { oval(g, 0, 0.5, 6, 2.6, 'rgba(4,5,12,.4)'); g.save(); g.translate(0, -5 - z); if (v === 0) { oval(g, 0, 0, 5, 5, '#c9d0e6', '#4a4f68', 1.2); oval(g, 0, 0, 1.9, 1.9, '#3a4060'); } else if (v === 1) { poly(g, [[-5, -3], [1, -5], [5, -1], [3, 4], [-4, 4]], '#ffb75e', '#7a4a34', 1.2); } else { line(g, [[-4, 3], [4, -3]], '#aab2cf', 3.4); oval(g, 4, -3, 3, 3, '#e6ebfa', '#4a4f68', 1); } g.restore(); }
export function cell(g, z) { oval(g, 0, 0.5, 6, 2.6, 'rgba(4,5,12,.4)'); box(g, -4.5, -15 - z, 9, 13, 2.4, '#1c3a34', '#6df5b8', 1.4); box(g, -2, -17.4 - z, 4, 2.6, 1, '#6df5b8'); poly(g, [[0.8, -13 - z], [-2.4, -8 - z], [0, -8 - z], [-0.8, -4 - z], [2.6, -9.6 - z], [0.2, -9.6 - z]], '#d6ffe9'); }
export function orb(g, t) { oval(g, 0, 1, 9, 4, 'rgba(4,5,12,.4)'); const y = -20 + Math.sin(t * 2.2) * 3; oval(g, 0, y, 8, 8, fade(g, -5, y - 6, 5, y + 7, '#fff8e0', '#ffc866', '#ff8a3c')); g.save(); g.translate(0, y); g.rotate(t * 0.9); oval(g, 0, 0, 13, 4.4, null, 'rgba(255,214,140,.9)', 1.3); g.rotate(1.3); oval(g, 0, 0, 13, 4.4, null, 'rgba(255,214,140,.55)', 1.1); g.restore(); }
export function moss(g, t) { oval(g, 0, 1, 9, 3.6, 'rgba(4,5,12,.35)'); for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4 + Math.sin(t * 1.6 + i) * 0.05, l = 10 + (i % 3) * 3, x = Math.sin(a) * l, y = -Math.cos(a) * l; line(g, [[0, 0], [x * 0.6, y * 0.7], [x, y]], '#4fc98a', 1.7); oval(g, x, y, 2, 2, i % 2 ? '#d6ffe9' : '#8ff7b8'); } }
export function mug(g, t) { oval(g, 0, 1, 9, 3.6, 'rgba(4,5,12,.4)'); const y = -2; oval(g, 8, y - 6, 4, 4, null, '#e8ecfa', 2.2); box(g, -7, y - 13, 14, 14, 3, fade(g, -7, 0, 7, 0, '#ffffff', '#b9c2dc')); oval(g, 0, y - 13, 7, 2.4, '#4a2f2a', '#ffffff', 1.4); heart(g, 0, y - 6, 2.8, '#ff6d5a'); g.globalAlpha = 0.5; for (const x of [-2, 3]) line(g, [[x, y - 17], [x + Math.sin(t * 2 + x) * 2, y - 22], [x, y - 27]], '#dfe6ff', 1.3); g.globalAlpha = 1; }
export { heart };
