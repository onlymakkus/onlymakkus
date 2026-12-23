// Die sechs Kurse. Jeder wird wie mit einer Schildkröte gelegt: Der Baukasten merkt sich,
// wo die letzte Plattform aufhört, und die nächste wird mit Lücke, Höhe und Drehung angehängt.
const RAD = Math.PI / 180;

class Kit {
  constructor() {
    Object.assign(this, { blocks: [], pads: [], rings: [], lasers: [], gates: [], hints: [], route: [], yaw: 0, at: { x: 0, y: 0, z: 0 } });
  }
  get fwd() { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  get right() { return [Math.cos(this.yaw), -Math.sin(this.yaw)]; }
  get last() { return this.blocks[this.lastId]; }

  /**
   * Plattform: long in Laufrichtung, wide quer dazu. gap = Lücke ab Kante, up = Höhe zur letzten,
   * side = Versatz nach rechts, turn = Drehung in Grad (rechts herum), move = [Achse, Weg, Dauer, Startphase].
   */
  p(long, wide, { gap = 0, up = 0, side = 0, turn = 0, th = 1.1, move, crumble = false } = {}) {
    if (turn) {
      // Von der Mitte der letzten Plattform aus neu ansetzen, dort wo ihr Rand in der neuen Richtung liegt
      const b = this.last;
      this.yaw -= turn * RAD;
      const a = this.yaw - b.yaw, s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a));
      const edge = Math.min(s > 1e-6 ? b.hx / s : 1e9, c > 1e-6 ? b.hz / c : 1e9);
      this.at = { x: b.x + this.fwd[0] * edge, y: b.y, z: b.z + this.fwd[1] * edge };
    }
    const [fx, fz] = this.fwd, [rx, rz] = this.right, d = gap + long / 2;
    const x = this.at.x + fx * d + rx * side, y = this.at.y + up, z = this.at.z + fz * d + rz * side;
    const block = { id: this.blocks.length, x, y, z, yaw: this.yaw, hx: wide / 2, hz: long / 2, th, crumble, kind: crumble ? 'crumble' : move ? 'mover' : 'glass' };
    if (move) {
      const [axis, amp, period, phase = 0] = move;
      block.move = { amp, period, phase, dir: axis === 'quer' ? [rx, 0, rz] : axis === 'längs' ? [fx, 0, fz] : [0, 1, 0] };
    }
    this.lastId = block.id;
    this.blocks.push(block);
    this.route.push({ x, y, z, block: block.id });
    this.at = { x: x + (fx * long) / 2, y, z: z + (fz * long) / 2 };
    return this;
  }
  /** Punkt auf der letzten Plattform: along ab Mitte nach vorn, side nach rechts */
  #on(along = 0, side = 0) {
    const [fx, fz] = this.fwd, [rx, rz] = this.right;
    return { ox: fx * along + rx * side, oz: fz * along + rz * side };
  }
  pad({ along = 0, side = 0, r = 1.25, power } = {}) { this.pads.push({ block: this.last.id, r, power, ...this.#on(along, side) }); return this; }
  /** Energie-Ring in der Luft, gemessen ab der letzten Kante */
  ring(ahead, up = 1.6, side = 0) {
    const [fx, fz] = this.fwd, [rx, rz] = this.right;
    const r = { x: this.at.x + fx * ahead + rx * side, y: this.at.y + up, z: this.at.z + fz * ahead + rz * side, yaw: this.yaw };
    this.rings.push(r);
    this.route.push({ x: r.x, y: r.y - 0.9, z: r.z, ring: this.rings.length - 1 });
    return this;
  }
  /** Kreisender Laser über der letzten Plattform */
  sweep({ along = 0, side = 0, high = 0.7, arms = 2, length = 5, speed = 1.6, phase = 0 } = {}) {
    const b = this.last, o = this.#on(along, side);
    this.lasers.push({ x: b.x + o.ox, y: b.y + high, z: b.z + o.oz, arms, length, speed, phase, yaw: this.yaw, base: b.y });
    return this;
  }
  /** Laser-Propeller quer zum Weg, ahead ab der letzten Kante */
  fan(ahead, { up = 1.6, side = 0, arms = 2, length = 4, speed = 1.8, phase = 0 } = {}) {
    const [fx, fz] = this.fwd, [rx, rz] = this.right;
    this.lasers.push({ fan: true, x: this.at.x + fx * ahead + rx * side, y: this.at.y + up, z: this.at.z + fz * ahead + rz * side, arms, length, speed, phase, yaw: this.yaw });
    return this;
  }
  /** Hindernis auf der letzten Plattform */
  wall(along, side, long, wide, high) {
    const b = this.last, o = this.#on(along, side);
    this.blocks.push({ id: this.blocks.length, x: b.x + o.ox, y: b.y + high, z: b.z + o.oz, yaw: this.yaw, hx: wide / 2, hz: long / 2, th: high, crumble: false, kind: 'wall' });
    return this;
  }
  gate(along = 0) {
    const b = this.last, o = this.#on(along), x = b.x + o.ox, z = b.z + o.oz;
    this.gates.push({ index: this.gates.length, block: b.id, x, y: b.y, z, yaw: this.yaw, wide: Math.max(3, b.hx + 1), spawn: { x, y: b.y, z, yaw: this.yaw } });
    return this;
  }
  hint(keys, touch = keys) { this.hints.push({ block: this.last.id, keys, touch }); return this; }

  finish() {
    const b = this.last, s = this.route[0];
    const finish = { x: b.x, y: b.y, z: b.z, yaw: this.yaw, wide: 3.2, block: b.id };
    const start = { x: s.x, y: s.y, z: s.z, yaw: this.blocks[0].yaw };
    // Absturzhöhe je Abschnitt: knapp unter der tiefsten Plattform bis zum nächsten Tor
    const stops = [0, ...this.gates.map((g) => g.block), this.blocks.length - 1];
    [start, ...this.gates.map((g) => g.spawn)].forEach((spawn, i) => {
      const part = this.blocks.slice(stops[i], stops[i + 1] + 1);
      spawn.abyss = Math.min(...part.map((p) => p.y - (p.move?.dir[1] ? p.move.amp : 0))) - 7;
    });
    // Weg entlang der Route, für Kamera, Höhenprofil und Fortschritt
    let sum = 0;
    this.route.forEach((p, i) => { if (i) { const q = this.route[i - 1]; sum += Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); } p.sum = sum; });
    const { blocks, pads, rings, lasers, gates, hints, route } = this;
    return { blocks, pads, rings, lasers, gates, hints, route, start, finish, length: sum };
  }
}

const COURSES = [
  {
    id: 'erstkontakt', name: 'Erstkontakt', text: 'Springen, doppelt springen, dashen. Hier lernst du alles, was du brauchst.',
    sky: { glow: '#1f6f7d', high: '#161b21', wave: '#4fe3ff' }, medals: [38, 25, 18, 14],
    build: (k) => k
      .p(9, 6).hint('<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen, <kbd>Leertaste</kbd> springen', 'Links laufen, rechts springen')
      .p(8, 5, { gap: 4 }).p(6, 5, { gap: 5, up: 1 }).p(6, 4.5, { gap: 5, up: 1.2, side: 2 })
      .p(8, 8, { gap: 5 }).gate()
      .hint('In der Luft nochmal <kbd>Leertaste</kbd>: Doppelsprung', 'In der Luft nochmal springen: Doppelsprung')
      .p(7, 4.5, { turn: 40, gap: 8.5 }).p(5, 4.5, { gap: 6, up: 3 }).p(5, 4.5, { gap: 6, up: 3.2 })
      .p(6, 4.5, { gap: 9, up: -2 })
      .p(9, 9, { gap: 6, up: -1 }).gate()
      .hint('In der Luft <kbd>Shift</kbd> oder Mausklick: Dash', 'In der Luft Dash drücken')
      .p(8, 5, { turn: -65, gap: 12.5 }).p(5, 4.5, { gap: 6, up: 1.5 }).p(5, 4.5, { gap: 7, up: 1.5, side: -2 })
      .p(8, 5, { gap: 14, up: -2 }).p(5, 4.5, { gap: 7, up: 1 }).p(12, 7, { gap: 7 }),
  },
  {
    id: 'auftrieb', name: 'Auftrieb', text: 'Jump-Pads schießen dich nach oben. Bestimm in der Luft, wo du landest.',
    sky: { glow: '#2a5a94', high: '#161a22', wave: '#7fc4ff' }, medals: [45, 29, 21, 16.5],
    build: (k) => k
      .p(9, 6).p(9, 5, { gap: 5 }).pad({ along: 2.5 }).hint('Lauf auf das Pad. Danach hast du wieder Doppelsprung und Dash')
      .p(7, 6, { gap: 6, up: 6.5 }).p(5, 4.5, { gap: 7, up: 1 })
      .p(5, 5, { gap: 6 }).pad().p(8, 8, { gap: 7, up: 7 }).gate()
      .p(4.5, 4.5, { turn: 90, gap: 6 }).pad().p(4.5, 4.5, { gap: 8, up: 4 }).pad().p(4.5, 4.5, { gap: 8, up: 4 }).pad()
      .p(6, 5, { gap: 7, up: 6.5 }).p(8, 8, { gap: 9, up: -1 }).gate()
      .p(6, 6, { turn: 70, gap: 17, up: -9 }).pad().hint('Blaue Ringe laden Dash und Doppelsprung sofort wieder auf')
      .ring(9, 8.5).p(6, 5, { gap: 24, up: 3 })
      .p(5, 5, { gap: 7, up: -2 }).pad().p(4.5, 4.5, { gap: 15, up: 2, side: 3 }).pad().p(12, 7, { gap: 9, up: 6 }),
  },
  {
    id: 'gegentakt', name: 'Gegentakt', text: 'Nichts bleibt stehen. Wer im richtigen Moment abspringt, nimmt den Schwung mit.',
    sky: { glow: '#3d4a9a', high: '#181a26', wave: '#a9b8ff' }, medals: [50, 32, 23.5, 18.5],
    build: (k) => k
      .p(9, 6).p(5, 5, { gap: 6, move: ['quer', 3.5, 3.6] }).p(5, 5, { gap: 6, move: ['quer', 3.5, 3.6, 0.5] })
      .p(6, 5, { gap: 6, up: 1 }).p(5.5, 5, { gap: 9, move: ['längs', 4.5, 4.2, 0.25] }).p(8, 8, { gap: 9 }).gate()
      .p(5, 5, { turn: -90, gap: 5, up: 2, move: ['hoch', 3, 3.8, -0.25] }).p(5, 5, { gap: 5, up: 4 })
      .p(5, 5, { gap: 5, up: 2, move: ['hoch', 3, 3.8, 0.25] }).p(6, 5, { gap: 6, up: 4 })
      .p(4, 4, { gap: 7, up: -1, move: ['quer', 5, 3.4] }).p(4, 4, { gap: 7, move: ['quer', 5, 3.4, 0.5] })
      .p(8, 8, { gap: 7 }).gate()
      .p(4.5, 4.5, { turn: -70, gap: 6, move: ['quer', 4, 3.2] }).pad().p(5, 5, { gap: 9, up: 6, move: ['längs', 4, 3.8] })
      .p(4, 4, { gap: 11, up: 1, move: ['hoch', 2.5, 2.8] }).p(4, 4, { gap: 12, move: ['quer', 4.5, 3, 0.25] })
      .p(12, 7, { gap: 8 }),
  },
  {
    id: 'bruchlinie', name: 'Bruchlinie', text: 'Amber heißt: gleich weg. Eine halbe Sekunde, dann bricht die Kachel.',
    sky: { glow: '#8a5423', high: '#1f1b18', wave: '#ffb347' }, medals: [44, 28, 20, 15.5],
    build: (k) => {
      const c = (s = 3) => [s, s];
      k.p(9, 6).hint('Amber-Kacheln brechen kurz nach der ersten Berührung weg');
      for (const side of [0, 1.5, -1.5, 0]) k.p(...c(3.2), { gap: 3.5, side, crumble: true });
      k.p(6, 5, { gap: 5, up: 1 });
      for (let i = 0; i < 4; i++) k.p(...c(), { gap: 3.8, up: 1.8, side: i % 2 ? 2 : -1, crumble: true });
      k.p(8, 8, { gap: 5, up: 1 }).gate();
      k.p(...c(), { turn: 90, gap: 7, crumble: true }).p(...c(), { gap: 9, up: -1, crumble: true }).p(...c(), { gap: 9, up: 1, crumble: true });
      k.p(14, 3, { gap: 6, crumble: true }).p(...c(3.5), { gap: 7, up: 1, crumble: true }).pad();
      k.p(8, 8, { gap: 7, up: 7 }).gate();
      k.p(...c(), { turn: 60, gap: 11, up: -1, crumble: true }).p(...c(), { gap: 5, up: 2, crumble: true }).p(...c(), { gap: 5, up: 2, side: 2, crumble: true });
      k.p(...c(3.4), { gap: 11.5, up: -2, crumble: true }).p(...c(3), { gap: 6, side: -2.5, crumble: true }).p(...c(3.4), { gap: 11.5, crumble: true });
      return k.p(12, 7, { gap: 7, up: 1 });
    },
  },
  {
    id: 'sperrfeuer', name: 'Sperrfeuer', text: 'Rotierende Laser versperren den Weg. Drüber, drunter oder mitten durch.',
    sky: { glow: '#8a2a36', high: '#20181c', wave: '#ff6a70' }, medals: [44, 28, 20, 15],
    build: (k) => k
      .p(9, 6).p(16, 7, { gap: 5 }).hint('Rote Strahlen werfen dich zum letzten Tor zurück')
      .sweep({ along: 1, length: 5.5, speed: 1.7 })
      .fan(3, { length: 4.2, speed: 1.6 }).p(7, 5, { gap: 6 }).fan(3, { length: 4.2, speed: -1.8, phase: 0.25 }).p(7, 5, { gap: 6, up: 1 })
      .p(15, 11, { gap: 6 }).sweep({ along: 1.8, arms: 3, length: 5.2, speed: 1.5 }).gate(-5.7)
      .p(4.5, 4.5, { turn: 90, gap: 7, up: 2 }).fan(4.5, { length: 5, up: 2, arms: 2, speed: 2 }).p(4.5, 4.5, { gap: 9 })
      .p(18, 5, { gap: 6, up: 1 }).fan(-13, { arms: 1, length: 4, up: 0.4, speed: 2.4 }).fan(-8, { arms: 1, length: 4, up: 0.4, speed: -2.4, phase: 0.3 }).fan(-3, { arms: 1, length: 4, up: 0.4, speed: 2.4, phase: 0.6 })
      .p(8, 8, { gap: 7 }).gate()
      .p(5, 5, { turn: -80, gap: 6 }).pad().fan(4, { up: 7, length: 3.6, arms: 2, speed: 1.7 }).p(6, 6, { gap: 8, up: 6 })
      .p(5, 5, { gap: 7, move: ['quer', 3.5, 3.4] }).fan(5.5, { length: 5, up: 1.6, arms: 2, speed: 1.9 }).p(6, 5, { gap: 11 })
      .p(16, 8, { gap: 7, up: -1 }).sweep({ along: -3, length: 5, speed: 2.1 }).sweep({ along: 4, length: 5, speed: -2.1, phase: 0.25 })
      .p(10, 7, { gap: 6 }),
  },
  {
    id: 'letztes-signal', name: 'Letztes Signal', text: 'Dash-Ketten über dem Nichts. Alles aus den fünf Kursen, ohne Pause dazwischen.',
    sky: { glow: '#2a7f8c', high: '#1b1a20', wave: '#ffb347' }, medals: [60, 38, 27, 20.5],
    build: (k) => k
      .p(9, 6).hint('Ring treffen, dashen, nächster Ring').ring(8, 2.4).ring(18, 2.2).p(6, 5, { gap: 26 })
      .p(3, 3, { gap: 6, up: 2, crumble: true }).p(3, 3, { gap: 6, up: 2, crumble: true })
      .ring(9, 2).ring(18, 2.5, 4).ring(27, 2.5, 0).p(8, 8, { gap: 35 }).gate()
      .p(4.5, 4.5, { turn: 90, gap: 6 }).pad().fan(4.5, { up: 6, length: 4.5, speed: 1.8 }).ring(10, 8.5).p(5, 5, { gap: 19, up: 7, move: ['quer', 4, 3.6] })
      .p(3, 3, { gap: 8, up: 1, crumble: true }).p(3, 3, { gap: 9, up: 1, side: 3, crumble: true }).pad({ r: 1.1 })
      .ring(9, 9).ring(19, 9).p(8, 8, { gap: 28, up: 6 }).gate()
      .p(4, 4, { turn: 80, gap: 15, up: -4 }).pad().ring(9, 6).fan(14, { up: 5.5, length: 5, speed: 1.6 }).ring(19, 5.5).p(3.5, 3.5, { gap: 28, up: 2, crumble: true })
      .p(14, 7, { gap: 7 }).sweep({ along: 1, length: 5, arms: 3, speed: 1.6 })
      .ring(9, 2.4).ring(18.5, 3.4).ring(28, 4.4).p(12, 7, { gap: 36, up: 2 }),
  },
].map(({ build, ...meta }) => ({ ...meta, ...build(new Kit()).finish() }));

export { COURSES };
export const MEDALS = ['Bronze', 'Silber', 'Gold', 'Obsidian'];
/** 0 = keine, 1 Bronze … 4 Obsidian */
export const medalFor = (course, time) => course.medals.filter((limit) => time <= limit).length;
