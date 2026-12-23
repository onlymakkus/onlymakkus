// Verfolgerkamera: im Lock-On steht sie hinter dem Wächter und hält den Boss im Bild, sonst lenkt die Maus.
import { v3 } from './glass.js';

const POS = v3(), LOOK = v3(), MID = v3();
const wrap = (a) => a - 6.28319 * Math.round(a / 6.28319);

export class FightCamera {
  constructor(camera) {
    this.camera = camera;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reset();
  }
  reset() { this.fresh = true; this.yaw = Math.PI; this.pitch = 0.2; this.shake = 0; this.punch = 0; this.fov = 58; this.back = 8; this.weight = 0.45; }
  jolt(v) { if (!this.calm) this.shake = Math.min(1.2, this.shake + v); }
  kick(v) { this.punch = Math.min(1, this.punch + v); }
  /** Maus oder Finger bei freier Kamera */
  turn(dx, dy) { this.yaw = wrap(this.yaw - dx * 0.0032); this.pitch = Math.max(-0.12, Math.min(0.9, this.pitch + dy * 0.0024)); }

  follow(fight, dt, time) {
    const p = fight.player, b = fight.boss, def = b.def, soft = (r) => (this.fresh ? 1 : 1 - Math.exp(-r * dt));
    const dx = b.x - p.x, dz = b.z - p.z, dist = Math.hypot(dx, dz), tall = this.camera.aspect < 1;
    if (fight.lock) {
      // Ganz nah am Boss dreht sich die Richtung sprunghaft, dort folgt die Kamera träger
      this.yaw += wrap(Math.atan2(dx, dz) - this.yaw) * soft(Math.min(6, 0.8 + dist * 0.75));
      this.pitch += (0.23 - this.pitch) * soft(3);
    }
    const near = Math.max(0, 1 - dist / 10);
    const back = (tall ? 9.6 : 6.4) + def.height * 0.16 + near * def.height * 0.2 - this.punch * 0.7;
    this.back += (back - this.back) * soft(3);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), cp = Math.cos(this.pitch);
    // Leicht über die Schulter: der Wächter verdeckt den Boss nicht
    const side = tall ? 0 : 1.15;
    POS.set(p.x - s * this.back * cp - c * side, 1.7 + Math.sin(this.pitch) * this.back, p.z - c * this.back * cp + s * side);
    if (fight.lock) {
      const w = fight.state === 'won' ? 0.7 : 0.5; this.weight += (w - this.weight) * soft(2);
      const reach = Math.min(1, 9 / Math.max(dist, 1));
      LOOK.set(p.x + dx * this.weight * reach, 1.4 + (def.focus - 1.4) * this.weight * (tall ? 0.8 : 0.72), p.z + dz * this.weight * reach);
    } else LOOK.set(p.x + s * 6, 1.7 - Math.sin(this.pitch - 0.2) * 6, p.z + c * 6);
    this.#place(dt, time, soft(fight.lock ? 9 : 16));
  }

  /** Startbildschirm: langsam um den Boss. Er steht rechts, links ist Platz für das Menü. */
  showcase(def, time, dt) {
    const a = Math.sin(time * 0.17) * 0.55 + 0.35, tall = this.camera.aspect < 1, r = def.height * (tall ? 1.95 : 1.12) + 4.5, h = def.height * 0.34;
    POS.set(Math.sin(a) * r, h, Math.cos(a) * r);
    const off = tall ? 0 : r * 0.36;
    LOOK.set(-Math.cos(a) * off, def.height * (tall ? 0.2 : 0.47), Math.sin(a) * off);
    this.#place(dt, time, this.fresh ? 1 : 1 - Math.exp(-3 * dt));
  }
  /** Auftritt: von nah am Boss zurück hinter den Wächter */
  entrance(fight, left, dt, time) {
    const { def } = fight.boss, b = fight.boss, a = -0.5 + left * 0.25, r = def.height * 0.95 + 2;
    POS.set(b.x + Math.sin(a) * r, def.height * 0.3, b.z + Math.cos(a) * r); LOOK.set(b.x, def.focus * 1.1, b.z);
    this.#place(dt, time, 1); this.yaw = Math.PI;
  }

  #place(dt, time, k) {
    if (this.fresh) { this.at = POS.clone(); this.look = LOOK.clone(); this.fresh = false; }
    this.at.lerp(POS, k); this.look.lerp(LOOK, k);
    this.shake *= Math.exp(-5.5 * dt); this.punch *= Math.exp(-6 * dt);
    const j = this.shake ** 1.4 * 0.42;
    MID.set(Math.sin(time * 71) + Math.sin(time * 113 + 2), Math.sin(time * 83 + 1) + Math.sin(time * 127), Math.sin(time * 97)).multiplyScalar(j * 0.5);
    this.camera.position.copy(this.at).add(MID);
    this.camera.lookAt(LOOKED.copy(this.look).addScaledVector(MID, 0.4));
    const fov = (this.camera.aspect < 1 ? 66 : 56) - this.punch * 5;
    this.fov += (fov - this.fov) * Math.min(1, dt * 14);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
}
const LOOKED = v3();
