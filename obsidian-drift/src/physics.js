// Fahrphysik in Streckenkoordinaten: dist = Weg entlang der Mittellinie, x = Abstand nach rechts.
// Die Leitplanke ist damit eine einzige Grenze für x. Der Gleiter kann nicht durchrutschen und
// nirgends hängen bleiben, egal wie schnell er ist oder wie lange ein Bild dauert.
import { newFrame } from './tracks.js';

export const LAPS = 3;
export const KMH = 6; // Anzeige: Meter pro Sekunde auf Tacho-Werte
export const START = -24; // Startplatz vor der Linie

export const TUNING = {
  topSpeed: 92, boostSpeed: 128, maxSpeed: 138,
  accel: 40, boostAccel: 95, brake: 75, coast: 0.3,
  turn: 1.02, driftTurn: 1.72,
  grip: 7.5, driftGrip: 2.6,
  assist: 0.34, // Anteil der Kurve, den der Gleiter von selbst mitfährt
  halfWidth: 2.3,
  padKick: 24, padTime: 1.15,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export class Racer {
  constructor(track) {
    this.track = track;
    this.frame = newFrame();
    this.reset();
  }

  reset() {
    this.dist = START;
    this.x = 0;
    this.speed = 0;
    this.nose = 0; // Blickrichtung relativ zur Strecke, rechts positiv
    this.move = 0; // Bewegungsrichtung relativ zur Strecke
    this.steer = 0;
    this.drifting = false;
    this.energy = 0;
    this.boost = 0;
    this.scrape = 0; // 0 bis 1, klingt nach dem Kontakt ab
    this.wall = 0; // Seite des letzten Kontakts
    this.height = 1.2;
    this.lift = 0;
    this.time = 0;
    this.lap = 0;
    this.gate = 1; // nächstes Tor, fortlaufend über alle Runden
    this.splits = [];
    this.laps = [];
    this.done = false;
    this.events = [];
    this.padLap = this.track.pads.map(() => -1);
  }

  get slip() { return this.nose - this.move; }

  /** input: { steer: -1..1, gas, brake, drift } */
  step(dt, input) {
    const T = TUNING, f = this.track.sample(this.dist, this.frame);
    if (!this.done) this.time += dt;
    this.steer += (input.steer - this.steer) * ease(input.steer ? 9 : 13, dt);

    const wasDrifting = this.drifting;
    this.drifting = input.drift && this.speed > 26;
    if (this.drifting && Math.abs(this.slip) > 0.05 && Math.abs(this.steer) > 0.3) {
      this.energy = Math.min(1, this.energy + dt * 0.72 * Math.min(1, Math.abs(this.slip) / 0.28));
    }
    if (wasDrifting && !this.drifting) this.#releaseDrift();

    // Lenken: die Nase dreht, die Bewegung folgt je nach Haftung
    const along = (this.speed * Math.cos(this.move)) / Math.max(0.35, 1 - f.k * this.x);
    const bend = f.k * along * (1 - T.assist);
    const turn = (this.drifting ? T.driftTurn : T.turn) * Math.min(1, this.speed / 22);
    this.nose += (this.steer * turn - bend) * dt;
    this.move -= bend * dt;
    this.nose -= this.nose * ease(2.2 * (1 - Math.min(1, Math.abs(this.steer) * 1.4)), dt);
    this.move += (this.nose - this.move) * ease(this.drifting ? T.driftGrip : T.grip, dt);
    this.nose = clamp(this.nose, -1, 1);
    this.move = clamp(this.move, -1, 1);

    // Tempo
    const top = this.boost > 0 ? T.boostSpeed : T.topSpeed;
    if (this.boost > 0) this.speed += T.boostAccel * Math.max(0, 1 - this.speed / T.boostSpeed) * dt;
    if (input.gas) this.speed += T.accel * Math.max(0, 1 - (this.speed / T.topSpeed) ** 2) * dt;
    else if (this.boost <= 0) this.speed -= this.speed * T.coast * dt;
    if (this.speed > top) this.speed -= (this.speed - top) * ease(1.1, dt);
    if (input.brake) this.speed -= T.brake * dt;
    this.speed -= f.t.y * 11 * dt + Math.abs(this.slip) * this.speed * 0.16 * dt;
    this.speed = clamp(this.speed, 0, T.maxSpeed);
    this.boost = Math.max(0, this.boost - dt);

    // Weiter
    const before = this.dist;
    this.dist += along * dt;
    this.x += this.speed * Math.sin(this.move) * dt;
    this.#wall(dt, f.w / 2 - T.halfWidth);
    this.#pads();
    this.#gates(before);

    // Federung: Kuppen heben den Gleiter an, Senken drücken ihn runter
    this.lift += ((1.2 - this.height) * 70 - this.lift * 9 - f.kv * this.speed ** 2 * 0.5) * dt;
    this.height = clamp(this.height + this.lift * dt, 0.6, 2.4);
  }

  #releaseDrift() {
    if (this.energy > 0.15) {
      this.boost = Math.max(this.boost, 0.3 + this.energy);
      this.speed = Math.min(TUNING.maxSpeed, this.speed + 5 + this.energy * 11);
      this.events.push({ type: 'turbo', power: this.energy });
    }
    this.energy = 0;
  }

  #wall(dt, limit) {
    this.scrape = Math.max(0, this.scrape - dt * 5);
    if (Math.abs(this.x) < limit) return;
    const side = Math.sign(this.x);
    const push = this.speed * Math.sin(this.move) * side;
    this.x = limit * side;
    if (push <= 0) return;
    if (push > 4) {
      this.speed *= 1 - Math.min(0.2, push * 0.006);
      this.energy *= 0.6;
      this.events.push({ type: 'hit', power: Math.min(1, push / 35), side });
    }
    this.move *= push > 4 ? -0.25 : 0;
    if (this.nose * side > 0) this.nose -= this.nose * ease(8, dt);
    this.speed -= this.speed * 0.3 * dt;
    this.scrape = this.speed > 8 ? 1 : 0;
    this.wall = side;
  }

  #pads() {
    const L = this.track.length, lap = Math.floor(this.dist / L), at = this.dist - lap * L;
    this.track.pads.forEach((pad, i) => {
      if (this.padLap[i] === lap || Math.abs(at - pad.s) > pad.halfLength) return;
      if (Math.abs(this.x - pad.x) > pad.halfWidth + 1.2) return;
      this.padLap[i] = lap;
      this.speed = Math.min(TUNING.maxSpeed, this.speed + TUNING.padKick);
      this.boost = Math.max(this.boost, TUNING.padTime);
      this.events.push({ type: 'pad' });
    });
  }

  /** Tore zählen nur der Reihe nach. Die Zeit wird auf den Moment der Linie zurückgerechnet. */
  #gates(before) {
    const { length, gates } = this.track, n = gates.length;
    while (!this.done) {
      const line = Math.floor(this.gate / n) * length + gates[this.gate % n];
      if (this.dist < line) return;
      const late = this.dist > before ? (this.dist - line) / Math.max(1, this.speed) : 0;
      const time = Math.max(0, this.time - late);
      this.splits.push(time);
      const event = { type: 'gate', index: this.gate, gate: this.gate % n, time };
      if (this.gate % n === 0) {
        this.laps.push(time - this.laps.reduce((a, b) => a + b, 0));
        this.lap++;
        event.type = 'lap';
        if (this.lap === LAPS) {
          this.done = true;
          this.time = time;
          event.type = 'finish';
        }
      }
      this.gate++;
      this.events.push(event);
    }
  }
}

/** Autopilot: fährt nach dem Ziel weiter und testet die Strecken. Fährt gut, aber nicht perfekt. */
export function createPilot(track, { drift = true } = {}) {
  const ahead = newFrame();
  const input = { steer: 0, gas: true, brake: false, drift: false };
  return (racer) => {
    const v = racer.speed, L = track.length;
    track.sample(racer.dist + v * 0.28, ahead);
    const at = wrapDist(racer.dist, L);
    let target = clamp(ahead.k * 520, -1, 1) * (ahead.w / 2 - 7);
    for (const pad of track.pads) {
      const gap = wrapDist(pad.s - at, L);
      if (gap < v * 1.1) target = pad.x;
    }
    const need = (ahead.k * v * (1 - TUNING.assist)) / TUNING.turn;
    const want = Math.atan2(target - racer.x, 26 + v * 0.35);
    input.steer = clamp(need + (want - racer.nose) * 3.4, -1, 1);
    input.drift = drift && (input.drift ? Math.abs(need) > 0.45 && racer.energy < 0.97 : Math.abs(need) > 0.72);
    return input;
  };
}
const wrapDist = (d, L) => ((d % L) + L) % L;
