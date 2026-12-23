// Verfolgerkamera. Sie dreht sich mit Maus, Q/E oder Finger und schwenkt sonst von selbst in Laufrichtung des Kurses.
import * as THREE from 'three';

const TARGET = new THREE.Vector3(), LOOK = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera; this.follow = true;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reset({ x: 0, y: 0, z: 0, yaw: 0 });
  }
  reset({ x, y, z, yaw }) {
    this.yaw = yaw; this.pitch = 0.36; this.rest = 9; // rest: Sekunden seit der letzten Drehung von Hand
    this.x = x; this.y = y; this.z = z; this.punch = 0; this.shake = 0; this.fov = 66; this.back = 7.4; this.lift = 0; this.ground = y;
  }
  /** Nach dem Absturz: Blick bleibt, nur der Ort springt */
  jump({ x, y, z, yaw }) { this.x = x; this.y = y; this.z = z; if (this.follow) this.yaw = yaw; this.rest = 9; }
  turn(dx, dy) {
    this.yaw = wrap(this.yaw - dx); this.pitch = Math.max(-0.15, Math.min(1.15, this.pitch + dy));
    if (dx || dy) this.rest = 0;
  }
  kick(amount) { this.punch = Math.min(1.2, this.punch + amount * (this.calm ? 0.25 : 1)); }
  jolt(amount) { if (!this.calm) this.shake = Math.min(1, this.shake + amount); }

  /** Richtung des Kurses rund um den Runner: Mischung aus dem nächsten und dem übernächsten Ziel */
  heading(route, at, p) {
    const a = route[Math.min(at + 1, route.length - 1)], b = route[Math.min(at + 2, route.length - 1)];
    const da = Math.hypot(a.x - p.x, a.z - p.z), w = Math.max(0, 1 - da / 14);
    const x = a.x + (b.x - a.x) * w - p.x, z = a.z + (b.z - a.z) * w - p.z;
    return Math.hypot(x, z) < 2.5 ? null : Math.atan2(-x, -z);
  }

  chase(dt, p, { grounded, vy, speed, keys, goal, clock, blocks }) {
    const soft = (rate) => 1 - Math.exp(-rate * dt);
    if (keys) { this.yaw = wrap(this.yaw + keys * 2.5 * dt); this.rest = 0; }
    this.rest += dt;
    if (this.follow && goal !== null && this.rest > 1.6 && speed > 1) {
      const d = wrap(goal - this.yaw), rate = Math.min(1, (this.rest - 1.6) * 1.5);
      this.yaw = wrap(this.yaw + Math.max(-1.9 * dt, Math.min(1.9 * dt, d * 2.6 * dt)) * rate);
      this.pitch += (0.36 - this.pitch) * soft(1.2) * rate;
    }
    this.x += (p.x - this.x) * soft(22); this.z += (p.z - this.z) * soft(22);
    // Beim Hüpfen bleibt die Höhe ruhig, beim Fallen kommt sie schnell nach
    this.y += (p.y - this.y) * soft(grounded ? 9 : p.y < this.y ? 11 : 5.5);
    this.punch *= Math.exp(-5.5 * dt); this.shake *= Math.exp(-8 * dt);
    const portrait = this.camera.aspect < 1, want = (portrait ? 9.2 : 7.4) + Math.min(1.6, Math.max(0, speed - 11) * 0.12);
    this.back += (want - this.back) * soft(4);
    // Im Fallen etwas steiler von oben, damit man die Landung sieht
    const steep = this.pitch + (grounded ? 0 : Math.max(0, Math.min(0.16, -vy * 0.012)));
    this.lean = (this.lean ?? steep) + (steep - (this.lean ?? steep)) * soft(7);
    const cp = Math.cos(this.lean), sp = Math.sin(this.lean), sx = Math.sin(this.yaw), sz = Math.cos(this.yaw);
    TARGET.set(this.x, this.y + 1.45, this.z);
    const cam = this.camera;
    cam.position.set(TARGET.x + sx * cp * this.back, TARGET.y + sp * this.back + 0.35, TARGET.z + sz * cp * this.back);
    // Wer von einer Kante fällt, hätte die Kamera sonst mitten in der Plattform: dann hebt sie sich darüber
    if (grounded) this.ground = p.y;
    let need = 0;
    for (const b of blocks) {
      if (b.gone || b.y > this.ground + 0.6 || cam.position.y > b.y + 0.9 || cam.position.y < b.y - 14) continue;
      const px = cam.position.x - b.x, pz = cam.position.z - b.z;
      if (Math.abs(px * b.cos - pz * b.sin) < b.hx + 0.7 && Math.abs(px * b.sin + pz * b.cos) < b.hz + 0.7) need = Math.max(need, b.y + 0.9 - cam.position.y);
    }
    this.lift = need > this.lift ? need : this.lift + (need - this.lift) * soft(7);
    cam.position.y += this.lift;
    LOOK.copy(TARGET).add({ x: -sx * 2.2, y: 0.35, z: -sz * 2.2 });
    if (this.shake > 0.005) { cam.position.x += Math.sin(clock * 71) * this.shake * 0.16; cam.position.y += Math.sin(clock * 83 + 1) * this.shake * 0.16; }
    cam.up.set(0, 1, 0); cam.lookAt(LOOK);
    this.#lens((portrait ? 72 : 64) + Math.max(0, speed - 11) * 0.45 + this.punch * 17);
  }

  /** Startbildschirm: der ganze Kurs von schräg oben, langsam kreisend. shift schiebt ihn neben das Menü. */
  overview(world, course, clock, shift) {
    const tops = course.route.map((p) => p.y), mid = (Math.min(...tops) + Math.max(...tops)) / 2;
    const a = 0.5 + clock * 0.06, r = world.size * (this.camera.aspect < 1 ? 1.9 : 1.15) + 18, c = world.center;
    this.camera.position.set(c.x + Math.sin(a) * r, mid + r * 0.42, c.z + Math.cos(a) * r);
    this.camera.up.set(0, 1, 0); this.camera.lookAt(c.x, mid - 3, c.z);
    this.#lens(50, shift);
  }
  /** Nach dem Ziel: langsamer Bogen um den Runner */
  circle(dt, p, time, shift) {
    const a = this.yaw + 2.5 + time * 0.25, r = this.camera.aspect < 1 ? 7.5 : 5.6;
    this.camera.position.set(p.x + Math.sin(a) * r, p.y + 1.7, p.z + Math.cos(a) * r);
    this.camera.up.set(0, 1, 0); this.camera.lookAt(p.x, p.y + 1.1, p.z);
    this.#lens(50, shift);
  }
  #lens(fov, [sx, sy] = [0, 0]) {
    const cam = this.camera, w = innerWidth, h = innerHeight, id = `${fov.toFixed(2)} ${sx} ${sy} ${w} ${h}`;
    if (id === this.id) return;
    this.id = id; cam.fov = fov;
    if (sx || sy) cam.setViewOffset(w, h, -w * sx, h * sy, w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }
}
