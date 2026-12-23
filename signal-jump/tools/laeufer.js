// Ein einfacher Läufer ohne Vorausplanung: läuft zur Mitte der nächsten Plattform, springt an der Kante,
// springt doppelt, wenn er fällt, und dasht nur, wenn es sonst nicht reicht. Zeigt, ob ein Kurs auch ohne
// perfekte Eingaben zu schaffen ist, und liefert einen Anhaltspunkt für die Medaillenzeiten.
import { Sim, TUNING as T } from '../src/physics.js';

export function runner(course, { sloppy = 0, seed = 1, limit = 180 } = {}) {
  const sim = new Sim(course), { route } = course;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let at = 0, edge = 0.3, wait = 0;
  while (!sim.done && sim.t < limit) {
    if (sim.block) { const i = route.findIndex((p) => p.block === sim.block.id); if (i >= 0) at = i; }
    let goal = route[Math.min(at + 1, route.length - 1)];
    const live = goal.block !== undefined ? sim.blocks[goal.block] : goal, here = sim.block;
    const dx = live.x - sim.x, dz = live.z - sim.z, d = Math.hypot(dx, dz);
    const reach = goal.block !== undefined ? Math.min(live.hx, live.hz) : 0.5;
    const i = { mx: 0, mz: 0, jump: true, hop: false, dash: false };
    if (at === route.length - 1) { i.mx = course.finish.x - 9 * Math.sin(course.finish.yaw) - sim.x; i.mz = course.finish.z - 9 * Math.cos(course.finish.yaw) - sim.z; }
    else if (d > 0.3 || sim.grounded) { i.mx = dx / d; i.mz = dz / d; }
    if (sim.grounded && here && at < route.length - 1) {
      // Kante erreicht? Steht die nächste Plattform gerade zu hoch, kurz warten
      const nx = sim.x + i.mx * edge - here.x, nz = sim.z + i.mz * edge - here.z;
      const lx = nx * here.cos - nz * here.sin, lz = nx * here.sin + nz * here.cos;
      const pad = course.pads.find((p) => p.block === here.id);
      if (pad) { const px = here.x + pad.ox - sim.x, pz = here.z + pad.oz - sim.z, l = Math.hypot(px, pz) || 1; i.mx = px / l; i.mz = pz / l; }
      else if (Math.abs(lx) > here.hx || Math.abs(lz) > here.hz) {
        if (live.y - sim.y > 4 && live.move && wait < 480) { i.mx = i.mz = 0; wait++; }
        else { i.hop = true; edge = 0.3 + rnd() * sloppy; wait = 0; }
      }
    }
    if (!sim.grounded && !sim.dead) {
      const left = d - reach, v = Math.max(1, Math.hypot(sim.vx, sim.vz)), need = left / v;
      const h = sim.y - live.y, fall = h > 0 ? (sim.vy + Math.sqrt(sim.vy ** 2 + 2 * T.gravityDown * h)) / T.gravityDown : 0;
      if (sim.vy < 1 && need > fall) { if (sim.jumps) i.hop = sim.want > 1; else if (sim.dashes && sim.vy < -1) i.dash = true; }
    }
    sim.step(i);
    for (const e of sim.events.splice(0)) {
      if (e.type === 'ring') at = Math.max(at, route.findIndex((p) => p.ring === e.index));
      if (e.type === 'pad') at = Math.max(at, route.findIndex((p) => p.block === e.pad.block));
      if (e.type === 'die') wait = 0;
    }
  }
  return sim;
}
