// Die drei Bosse: Werte, Phasen und Angriffe. Gebaut und bewegt werden sie in figures.js.
//
// Ein Angriff ist ein Generator: `yield 0.5` wartet eine halbe Sekunde (bei Tempo 1). Die Befehle
// play, zone, wave, beam, shoot, moveTo stehen in combat.js. Bernstein (parry) kann man parieren.

const pickPoint = (b, r) => { const a = b.rand() * 6.2832; return [Math.sin(a) * r, Math.cos(a) * r]; };

/** Wählt den nächsten Angriff nach Gewicht, nie zweimal denselben hintereinander. */
function choose(b) {
  const d = b.dist, list = b.phaseData.moves.map(([w, move]) => [move === b.last ? 0 : typeof w === 'function' ? w(d) : w, move]);
  let r = b.rand() * list.reduce((s, [w]) => s + w, 0);
  for (const [w, move] of list) { r -= w; if (w > 0 && r <= 0) return (b.last = move); }
  return (b.last = b.phaseData.moves[0][1]);
}
function* wait(until, max) { for (let t = 0; t < max && !until(); t += 0.04) yield 0.04; }

// ───────────── WARDEN-01 ─────────────
function* swing(b, side, warn, { r = 7.2, half = 1.25, dmg = 15, rest = 0.5 } = {}) {
  b.turn = 4.2;
  b.play(side > 0 ? 'sweepR' : 'sweepL', warn, 0.13, rest);
  b.zone({ follow: true, r, half, warn, dmg, parry: true });
  if (b.dist > 5) { const p = b.at(Math.min(5, b.dist - 3.4)); b.moveTo(p.x, p.z, warn * 0.75); }
  yield warn * 0.78; b.turn = 0;
  yield warn * 0.22 + 0.16;
}
function* smash(b, warn = 0.95, waves = 1) {
  b.turn = 3.4;
  b.play('smash', warn, 0.12, 0.9);
  b.zone({ follow: true, shape: 'line', len: 10.5, w: 2.8, warn, dmg: 21, parry: true });
  yield warn * 0.76; b.turn = 0;
  yield warn * 0.24;
  const p = b.at(6);
  for (let i = 0; i < waves; i++) { b.wave({ ...p, v: 9.5 }); yield 0.55; }
}
function* wardenSweep(b) { yield* swing(b, 1, 0.82); yield 0.95; }
function* wardenDouble(b) { yield* swing(b, 1, 0.82, { rest: 0.2 }); yield* swing(b, -1, 0.6); yield 1.15; }
function* wardenChain(b) { yield* swing(b, 1, 0.8, { rest: 0.2 }); yield* swing(b, -1, 0.56, { rest: 0.2 }); yield* smash(b, 0.82); yield 1.1; }
function* wardenSmash(b) { yield* smash(b); yield 0.75; }
function* wardenLeap(b) {
  b.turn = 6; b.play('leap', 0.95, 0.12, 0.8); b.sound('crouch');
  yield 0.22;
  const p = b.player, x = p.x + p.vx * 0.25, z = p.z + p.vz * 0.25;
  b.zone({ x, z, r: 4.6, warn: 0.78, dmg: 20 });
  b.moveTo(x, z, 0.78, 7);
  yield 0.78; b.turn = 0; b.wave({ x, z }); b.sound('slam');
  yield 1.35;
}
function* wardenThrust(b) {
  b.turn = 5; b.play('thrust', 0.78, 0.13, 0.7);
  b.zone({ follow: true, shape: 'line', len: 13, w: 2.3, warn: 0.78, dmg: 17, parry: true });
  yield 0.6; b.turn = 0; yield 0.18;
  const p = b.at(Math.max(2, Math.min(9, b.dist - 3))); b.moveTo(p.x, p.z, 0.16);
  yield 1.25;
}
function* wardenWaves(b) {
  b.turn = 2; b.play('plant', 0.9, 0.12, 2.6); b.sound('charge');
  b.zone({ follow: true, r: 4.2, warn: 0.9, dmg: 16 });
  yield 0.9; b.turn = 0;
  for (let i = 0; i < 4; i++) { b.wave({ v: 10 }); b.sound('slam', 0.7); yield i === 1 ? 0.95 : 0.62; }
  yield 1;
}
function* wardenVolley(b) {
  for (let i = 0; i < 3; i++) {
    b.turn = 5; b.play(i % 2 ? 'sweepL' : 'sweepR', 0.5, 0.12, 0.3); b.sound('charge', 0.6);
    yield 0.5;
    const p = b.at(3.2);
    for (let k = -2; k <= 2; k++) b.shoot(p.x, p.z, b.dir + k * 0.2, { speed: 12.5, r: 0.55, dmg: 12, parry: true, y: 1.6 });
    b.sound('shot'); yield 0.22;
  }
  b.turn = 0; yield 1;
}
const warden = {
  id: 'warden', name: 'WARDEN-01', title: 'Der Wächter', radius: 1.7, focus: 4.2, height: 8.2, roam: 17,
  accent: '#ffab2e', heat: '#ff7a1c', sky: ['#3a1c10', '#0d1524'],
  text: 'Obsidian-Ritter mit Laser-Großschwert. Seine Hiebe kannst du parieren, die Schockwellen nicht.',
  phases: [
    { hp: 640, tempo: 1, moves: [[(d) => (d < 9 ? 3 : 1), wardenSweep], [(d) => (d < 9 ? 3 : 1), wardenDouble], [2, wardenSmash], [(d) => (d > 7 ? 4 : 0.6), wardenLeap], [(d) => (d > 7 ? 3 : 0.4), wardenThrust]] },
    { hp: 820, tempo: 1.14, moves: [[(d) => (d < 9 ? 4 : 1), wardenChain], [2, wardenDouble], [2.4, wardenWaves], [(d) => (d > 6 ? 4 : 1), wardenVolley], [(d) => (d > 7 ? 3 : 1), wardenLeap], [(d) => (d > 7 ? 3 : 0.5), wardenThrust]] },
  ],
  *next(b) {
    b.turn = 2.8; b.walk = 3.6; b.near = 4.6;
    yield* wait(() => b.dist < 5.5, 1.2);
    b.walk = 0; yield 0.3;
    yield* choose(b)(b);
  },
};

// ───────────── PRISMA-CORE ─────────────
const ring = (b, n, turn, o, amber) => { for (let i = 0; i < n; i++) b.shoot(b.x, b.z, turn + (i / n) * 6.2832, { y: 3, speed: 7.5, ...o, parry: amber(i) }); b.sound('ring'); };
function* prismaRings(b, count = 4, n = 22) {
  b.turn = 1.5; b.play('charge', 0.85, 0.2, count * 0.62); b.sound('charge');
  yield 0.85;
  const from = b.rand() * 6;
  for (let k = 0; k < count; k++) { ring(b, n, from + k * (3.1416 / n), {}, (i) => i % 4 === k % 4); yield 0.62; }
  yield 1.5;
}
const prismaRings2 = (b) => prismaRings(b, 6, 24);
function* prismaAim(b, rounds = 3) {
  b.turn = 4; b.play('aim', 0.7, 0.1, rounds * 0.75); b.sound('charge', 0.7);
  yield 0.7;
  for (let k = 0; k < rounds; k++) {
    for (const l of b.limbs) {
      const p = b.player, lead = 0.12 * k;
      b.shoot(l.x, l.z, Math.atan2(p.x + p.vx * lead - l.x, p.z + p.vz * lead - l.z), { speed: 15, y: l.y, parry: true, dmg: 10 });
      b.sound('shot', 0.6); yield 0.13;
    }
    yield 0.28;
  }
  yield 1.3;
}
const prismaAim2 = (b) => prismaAim(b, 5);
function* prismaCross(b, guns = false) {
  b.moveTo(0, 0, 0.9); b.play('cross', 1.7, 0.2, 4.6); b.turn = 0;
  yield 0.8; b.sound('charge');
  const spin = b.rand() < 0.5 ? 0.62 : -0.62, a = b.toPlayer + 0.7854;
  for (let i = 0; i < 4; i++) b.beam({ dir: a + i * 1.5708, spin, dur: 4.3, warn: 0.95, w: 0.8 });
  yield 1.6;
  for (let i = 0; i < 4; i++) {
    yield 0.75;
    if (guns) for (const s of [-0.16, 0, 0.16]) b.shoot(b.x, b.z, b.toPlayer + s, { speed: 9, y: 3, parry: true });
    if (guns) b.sound('shot');
  }
  yield 0.9;
  b.sound('down'); yield 2;
}
const prismaCross2 = (b) => prismaCross(b, true);
function* prismaBlades(b, rounds = 1) {
  b.turn = 3; b.play('charge', 0.5, 0.2, 2.2);
  for (let k = 0; k < rounds; k++) {
    for (const l of b.limbs) {
      const p = b.player, x = p.x + p.vx * 0.2, z = p.z + p.vz * 0.2;
      b.zone({ x, z, r: 2.7, warn: 0.75, dmg: 14, parry: true });
      Object.assign(l, { tx: x, tz: z, ty: 7, rate: 9, busy: 9, down: false });
      yield 0.4; // die vorherige Klinge ist jetzt dran
      const prev = b.limbs[(b.limbs.indexOf(l) + 3) % 4]; if (prev.busy > 0 && prev !== l) drop(b, prev);
    }
    yield 0.32; drop(b, b.limbs[3]); yield 0.3;
  }
  yield 1.2;
}
const prismaBlades2 = (b) => prismaBlades(b, 2);
const drop = (b, l) => { if (!l.down) Object.assign(l, { ty: 1.4, rate: 26, busy: 0.7, down: true }); };
function* prismaSpiral(b) {
  b.moveTo(0, 0, 0.8); b.play('cross', 0.95, 0.2, 3.2); b.turn = 0; b.sound('charge');
  yield 0.95;
  const s = b.rand() < 0.5 ? 1 : -1, arms = b.phase > 1 ? 4 : 3;
  for (let k = 0; k < 30; k++) {
    for (let i = 0; i < arms; i++) b.shoot(b.x, b.z, (k * 0.19 + (i / arms) * 6.2832) * s, { y: 3, speed: 7.2, parry: k % 5 === 0 });
    if (k % 3 === 0) b.sound('ring', 0.45);
    yield 0.1;
  }
  b.sound('down'); yield 2;
}
function* prismaPulse(b) {
  b.play('charge', 0.75, 0.15, 0.7); b.turn = 0;
  b.zone({ follow: true, r: 5.4, warn: 0.75, dmg: 14 });
  yield 0.75; b.wave({ v: 11, dmg: 10 }); yield 1.2;
}
const prisma = {
  id: 'prisma', name: 'PRISMA-CORE', title: 'Der Kristall-Archon', radius: 2.1, focus: 3.2, height: 6.4, roam: 12, limbs: 4,
  accent: '#ff4d6d', heat: '#ff3158', sky: ['#33101f', '#101a30'],
  text: 'Schwebender Oktaeder mit vier Klingen. Bernsteinfarbene Geschosse kannst du zurückschlagen.',
  phases: [
    { hp: 480, tempo: 1, moves: [[3, prismaRings], [3, prismaAim], [2.4, prismaBlades], [(d) => (d < 4.5 ? 3 : 0), prismaPulse]] },
    { hp: 560, tempo: 1.06, moves: [[2.4, prismaRings2], [3, prismaCross], [2, prismaAim2], [2, prismaBlades], [(d) => (d < 4.5 ? 3 : 0), prismaPulse]] },
    { hp: 600, tempo: 1.14, moves: [[3, prismaSpiral], [3, prismaCross2], [2, prismaRings2], [2, prismaBlades2], [(d) => (d < 4.5 ? 2.5 : 0), prismaPulse]] },
  ],
  limbHome(b, i, l) {
    const a = b.fight.clock * 0.9 + i * 1.5708, k = b.state === 'stagger' ? 0.4 : 1;
    l.tx = b.x + Math.sin(a) * 4 * k; l.tz = b.z + Math.cos(a) * 4 * k; l.ty = b.state === 'stagger' ? 0.8 : 3.2 + Math.sin(b.fight.clock * 1.7 + i) * 0.5;
  },
  *next(b) {
    b.turn = 1.4;
    const [x, z] = pickPoint(b, 3 + b.rand() * 7);
    b.moveTo(x, z, 0.95); yield 1.05;
    yield* choose(b)(b);
  },
};

// ───────────── TITAN-IX ─────────────
const SHIN = 190, FOOT = 3;
const foot = (b, s) => b.at(0.6, s * FOOT);
function* stomp(b, s, warn = 0.9, rest = 0.4) {
  b.turn = 0.5; b.play(s > 0 ? 'stompL' : 'stompR', warn, 0.12, rest);
  const p = foot(b, s);
  b.zone({ x: p.x, z: p.z, r: 4.3, warn, dmg: 18 });
  yield warn; b.turn = 0; b.wave({ x: p.x, z: p.z, r: 1.5, v: 9.5 }); b.sound('slam', 1.3);
}
function* titanStomp(b) { yield* stomp(b, b.rand() < 0.5 ? 1 : -1, 0.95); yield 1.35; }
function* titanStomp3(b) { for (let i = 0; i < 3; i++) { yield* stomp(b, i % 2 ? -1 : 1, i ? 0.72 : 0.9, 0.12); yield 0.2; } yield 1.4; }
function* slam(b, i, warn = 0.95, stay = 1.3) {
  const l = b.limbs[i], p = b.player, x = p.x + p.vx * 0.2, z = p.z + p.vz * 0.2;
  b.play(i ? 'slamR' : 'slamL', warn, 0.12, stay);
  b.zone({ x, z, r: 3.3, warn, dmg: 19, parry: true });
  Object.assign(l, { tx: x, tz: z, ty: 9.5, rate: 6, busy: 9, down: false });
  yield warn - 0.1; Object.assign(l, { ty: 1.3, rate: 30, busy: (stay + 0.1) / b.tempo, down: true });
  yield 0.1; b.sound('slam');
}
function* titanSlam(b) { b.turn = 0.9; const p = b.player, side = Math.cos(b.dir) * (p.x - b.x) - Math.sin(b.dir) * (p.z - b.z);
  yield* slam(b, side > 0 ? 0 : 1); yield 1.5; }
function* titanSlams(b) {
  b.turn = 0.9;
  for (let i = 0; i < 4; i++) { yield* slam(b, i % 2, 0.72, 0.62); const l = b.limbs[i % 2]; if (i === 3) b.wave({ x: l.tx, z: l.tz }); yield 0.1; }
  b.limbs[1].busy = 1.4; yield 1.6;
}
function* titanLaser(b, both = false) {
  b.turn = 1.2; b.play('laser', 1.05, 0.2, 2.5); b.sound('charge', 1.2);
  yield 0.1; b.turn = 0;
  const s = b.rand() < 0.5 ? 1 : -1, a = b.toPlayer;
  b.beam({ dir: a - s * 1.5, spin: s * 1.42, dur: 2.35, warn: 1, w: 1.2, dmg: 18, top: 9 });
  if (both) b.beam({ dir: a + s * 1.5 + 3.1416, spin: s * 1.42, dur: 2.35, warn: 1, w: 1.2, dmg: 18, top: 9 });
  yield 3.4;
  if (both) { b.beam({ dir: a + s * 1.5, spin: -s * 1.7, dur: 2, warn: 0.6, w: 1.2, dmg: 18, top: 9 }); yield 2.7; }
  yield 1.2;
}
const titanLaser2 = (b) => titanLaser(b, true);
function* titanRain(b) {
  b.turn = 0.6; b.play('roar', 0.6, 0.2, 2); b.sound('charge');
  for (let i = 0; i < 11; i++) {
    const p = b.player, own = i % 3 === 0, a = b.rand() * 6.2832, r = own ? 0 : 3 + b.rand() * 8;
    const x = p.x + Math.sin(a) * r + p.vx * 0.3, z = p.z + Math.cos(a) * r + p.vz * 0.3;
    b.zone({ x, z, r: 2.7, warn: 1, dmg: 14, rain: true });
    yield 0.2;
  }
  yield 1.7;
}
function* titanFan(b) {
  b.turn = 1.4; b.play('laser', 0.8, 0.15, 1.6); b.sound('charge'); yield 0.8;
  for (let k = 0; k < 4; k++) {
    const p = b.at(1.5), n = k % 2 ? 6 : 7;
    for (let i = 0; i < n; i++) b.shoot(p.x, p.z, b.toPlayer + (i - (n - 1) / 2) * 0.2, { speed: 9.5, y: 8, r: 0.45, dmg: 11, parry: i % 2 === k % 2 });
    b.sound('ring'); yield 0.48;
  }
  yield 1.1;
}
/** Raserei: Stampfen, Laser und Faust ohne Atempause, danach eine lange Lücke */
function* titanFury(b) {
  for (let i = 0; i < 4; i++) { yield* stomp(b, i % 2 ? -1 : 1, i ? 0.6 : 0.85, 0.1); yield 0.12; }
  const s = b.rand() < 0.5 ? 1 : -1;
  b.play('laser', 0.8, 0.2, 2);
  b.beam({ dir: b.toPlayer - s * 1.5, spin: s * 1.7, dur: 2, warn: 0.8, w: 1.2, dmg: 18, top: 9 });
  yield 2.5;
  yield* slam(b, 0, 0.7, 0.5); yield* slam(b, 1, 0.7, 2.2);
  b.wave({ x: b.limbs[1].tx, z: b.limbs[1].tz });
  yield 2.6;
}
const titan = {
  id: 'titan', name: 'TITAN-IX', title: 'Der Koloss', radius: 2, focus: 7.5, height: 17, roam: 7, limbs: 2,
  accent: '#ff3b28', heat: '#ff2410', sky: ['#3b0d0a', '#141016'],
  text: 'Zerschlag die leuchtenden Schienbeine, dann kniet er und sein Kern liegt frei.',
  phases: [
    { hp: 680, tempo: 1, moves: [[(d) => (d < 8 ? 3 : 1), titanStomp], [3, titanSlam], [2.2, titanLaser], [1.6, titanFan]] },
    { hp: 760, tempo: 1.08, moves: [[2.6, titanStomp3], [2.4, titanSlams], [2.4, titanLaser2], [2.2, titanRain], [1.4, titanFan]] },
    { hp: 800, tempo: 1.26, moves: [[3.4, titanFury], [2, titanSlams], [2, titanRain], [1.6, titanLaser2], [1.6, titanStomp3]] },
  ],
  setup(b) { b.parts = { left: { hp: SHIN, max: SHIN }, right: { hp: SHIN, max: SHIN } }; },
  onPhase(b) { this.setup(b); },
  limbHome(b, i, l) {
    const s = i ? -1 : 1, kneel = b.state === 'stagger', p = b.at(kneel ? 3.4 : 1.6, s * (kneel ? 5 : 6.2));
    l.tx = p.x; l.tz = p.z; l.ty = kneel ? 1.2 : 5.4 + Math.sin(b.fight.clock * 1.3 + i * 2) * 0.35;
  },
  targets(b) {
    if (b.state === 'stagger') { const p = b.at(2.2); return [{ ...p, y: 3, r: 2.1, mult: 1.35, core: true }]; }
    const list = [['left', 1], ['right', -1]].map(([part, s]) => { const p = b.at(0.6, s * FOOT); return { ...p, y: 2.2, r: 1.55, mult: b.parts[part].hp > 0 ? 1 : 0.5, part }; });
    for (const l of b.limbs) if (l.down) list.push({ x: l.x, z: l.z, y: 1.5, r: 1.6, mult: 1.2 });
    return list;
  },
  solids(b) {
    const list = [1, -1].map((s) => ({ ...b.at(0.2, s * FOOT), r: 1.5 }));
    if (b.state === 'stagger') list.push({ ...b.at(1.6), r: 2 });
    for (const l of b.limbs) if (l.down) list.push({ x: l.x, z: l.z, r: 1.3 });
    return list;
  },
  *next(b) {
    b.turn = 1.1; b.walk = 1.8; b.near = 6;
    yield* wait(() => b.dist < 7, 1);
    b.walk = 0; yield 0.3;
    yield* choose(b)(b);
  },
};

export const BOSSES = [warden, prisma, titan];
