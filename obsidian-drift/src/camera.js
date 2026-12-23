// Verfolgerkamera. Nachgezogen werden Winkel und Abstände, nicht die Position selbst:
// so hängt der Gleiter fest im Bild und nichts zittert, wenn die Bildrate schwankt.
import * as THREE from 'three';
import { newFrame } from './tracks.js';

const v = () => new THREE.Vector3();
const F = newFrame(), DIR = v(), POS = v(), LOOK = v(), RIGHT = v(), WISH = v();

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.dir = v(); this.up = v();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reset();
  }
  reset() { this.fresh = true; this.punch = 0; this.shake = 0; this.gap = 0; this.fov = 66; }

  /** Boost-Pad oder Turbo: Sichtfeld springt kurz auf */
  kick(amount) { this.punch = Math.min(1.2, this.punch + amount); if (!this.calm) this.shake = Math.min(1, this.shake + amount * 0.45); }
  jolt(amount) { if (!this.calm) this.shake = Math.min(1, this.shake + amount); }

  chase(track, racer, pose, dt, time) {
    const soft = (rate) => (this.fresh ? 1 : 1 - Math.exp(-rate * dt));
    track.sample(racer.dist, F);
    const yaw = racer.move * 0.6 + racer.nose * 0.4;
    WISH.copy(F.t).multiplyScalar(Math.cos(yaw)).addScaledVector(F.r, Math.sin(yaw));
    this.dir.lerp(WISH, soft(6.5)).normalize();
    this.up.lerp(F.u, soft(5)).normalize();

    const fast = Math.min(1.3, racer.speed / 100);
    this.punch *= Math.exp(-2.6 * dt);
    this.shake *= Math.exp(-5 * dt);
    this.gap += (fast * 1.5 + this.punch * 2.2 - this.gap) * soft(4);
    const portrait = this.camera.aspect < 1;
    const back = (portrait ? 10.5 : 8.2) + this.gap, high = portrait ? 4.3 : 3.1;

    POS.copy(F.p).addScaledVector(F.r, pose.x).addScaledVector(F.u, 1.2 + (pose.height - 1.2) * 0.45);
    RIGHT.crossVectors(this.dir, this.up).normalize();
    LOOK.copy(POS).addScaledVector(this.dir, 16).addScaledVector(this.up, 1.6);
    POS.addScaledVector(this.dir, -back).addScaledVector(this.up, high);
    const rumble = this.shake * 0.34 + (this.calm ? 0 : Math.max(0, fast - 0.92) * 0.07 + racer.scrape * 0.05);
    if (rumble > 0.001) {
      const x = (Math.sin(time * 61) + Math.sin(time * 97 + 2)) * 0.5 * rumble, y = (Math.sin(time * 73 + 1) + Math.sin(time * 109)) * 0.5 * rumble;
      POS.addScaledVector(RIGHT, x).addScaledVector(this.up, y);
      LOOK.addScaledVector(RIGHT, x * 0.5).addScaledVector(this.up, y * 0.5);
    }
    this.camera.position.copy(POS);
    this.camera.up.copy(this.up).addScaledVector(RIGHT, pose.visRoll * 0.1);
    this.camera.lookAt(LOOK);
    this.#lens((portrait ? 74 : 64) + fast ** 2 * 15 + this.punch * 13, soft(7));
    this.fresh = false;
  }

  /** Langsamer Bogen um den Gleiter nach dem Ziel */
  circle(track, racer, pose, dt, time) {
    track.sample(racer.dist, F);
    const a = 2.6 + time * 0.22, r = this.camera.aspect < 1 ? 17 : 12;
    POS.copy(F.p).addScaledVector(F.r, pose.x).addScaledVector(F.u, 1);
    LOOK.copy(POS);
    POS.addScaledVector(F.t, -Math.cos(a) * r).addScaledVector(F.r, Math.sin(a) * Math.min(r, F.w * 0.42)).addScaledVector(F.u, 3.1);
    const soft = 1 - Math.exp(-3 * dt);
    // Relativ zum Gleiter überblenden, sonst fährt er der Kamera davon
    if (this.orbit) DIR.copy(this.orbit).lerp(WISH.subVectors(POS, LOOK), soft); else DIR.subVectors(this.camera.position, LOOK);
    (this.orbit ??= v()).copy(DIR);
    this.camera.position.copy(LOOK).add(DIR);
    this.camera.up.copy(F.u);
    // Das Ergebnis steht links oder unten, der Gleiter rückt in die freie Fläche
    RIGHT.crossVectors(DIR, F.u).normalize();
    if (this.camera.aspect > 1) LOOK.addScaledVector(RIGHT, 2.8); else LOOK.addScaledVector(F.u, -3.6);
    this.camera.lookAt(LOOK);
    this.#lens(52, 1 - Math.exp(-2 * dt));
  }

  /** Startbildschirm: Strecke von oben, langsam kreisend */
  overview(track, city, time) {
    const box = (track.box ??= new THREE.Box3().setFromPoints(track.p));
    const size = Math.max(box.max.x - box.min.x, box.max.z - box.min.z), portrait = this.camera.aspect < 1;
    const a = time * 0.045 + 0.5, r = size * (portrait ? 0.95 : 0.66);
    LOOK.copy(city.center); LOOK.y = box.min.y;
    this.camera.position.set(LOOK.x + Math.sin(a) * r, box.max.y + size * (portrait ? 0.5 : 0.3), LOOK.z + Math.cos(a) * r);
    this.camera.up.set(0, 1, 0);
    // Titel links, Karten unten: die Strecke rückt in die freie Ecke
    DIR.set(Math.cos(a), 0, -Math.sin(a)); // rechts im Bild
    LOOK.addScaledVector(DIR, portrait ? 0 : -size * 0.2); LOOK.y -= size * (portrait ? 0.16 : 0.2);
    this.camera.lookAt(LOOK);
    this.#lens(46, 1);
  }

  #lens(fov, k) {
    this.fov += (fov - this.fov) * k;
    if (Math.abs(this.camera.fov - this.fov) > 0.005) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
}
