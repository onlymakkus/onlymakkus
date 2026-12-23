import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeGhost, encodeGhost, ghostAt, ghostTimeAt, Recorder } from '../src/ghost.js';
import { createPilot, LAPS, Racer, TUNING } from '../src/physics.js';
import { COURSES, newFrame, Track } from '../src/tracks.js';

const tracks = COURSES.map((c) => new Track(c));

function race(track, { dt = 1 / 120, pilot = createPilot(track), limit = 400, each } = {}) {
  const racer = new Racer(track);
  const events = [];
  while (!racer.done && racer.time < limit) {
    racer.step(dt, pilot(racer));
    events.push(...racer.events.splice(0));
    each?.(racer);
  }
  return { racer, events };
}

for (const track of tracks) {
  const name = track.course.name;

  test(`${name}: Bahn faltet sich nicht und schließt sauber`, () => {
    for (let i = 0; i < track.count; i++) {
      const j = (i + 1) % track.count;
      const radius = 1 / Math.abs(track.k[i]);
      assert.ok(radius > track.w[i] / 2 + 14, `Radius ${radius.toFixed(0)} m bei ${(i / track.count).toFixed(3)}`);
      assert.ok(track.t[i].dot(track.t[j]) > 0.99);
      assert.ok(track.u[i].y > 0.8);
      assert.ok(Math.abs(track.t[i].y) < 0.22, `zu steil bei ${(i / track.count).toFixed(3)}`);
    }
  });

  test(`${name}: Kreuzungen haben genug Luft`, () => {
    for (let i = 0; i < track.count; i += 3) {
      for (let j = i + 60; j < track.count; j += 3) {
        if (track.count - j + i < 60) continue;
        const a = track.p[i], b = track.p[j];
        const side = Math.hypot(a.x - b.x, a.z - b.z);
        if (side < (track.w[i] + track.w[j]) / 2 + 6) assert.ok(Math.abs(a.y - b.y) > 16, `${i} und ${j}: ${Math.abs(a.y - b.y).toFixed(1)} m`);
      }
    }
  });

  test(`${name}: Autopilot kommt an, Tore zählen der Reihe nach`, () => {
    const { racer, events } = race(track);
    assert.ok(racer.done);
    assert.equal(racer.laps.length, LAPS);
    assert.equal(racer.splits.length, LAPS * track.gates.length);
    assert.ok(racer.splits.every((t, i) => i === 0 || t > racer.splits[i - 1]));
    assert.ok(Math.abs(racer.laps.reduce((a, b) => a + b) - racer.time) < 1e-9);
    assert.ok(events.some((e) => e.type === 'turbo'), 'kein Drift-Turbo');
    assert.ok(new Set(racer.padLap).size, 'keine Boost-Pads');
    if (process.env.ZEITEN) {
      const plain = race(track, { pilot: createPilot(track, { drift: false }) }).racer;
      const n = (t) => events.filter((e) => e.type === t).length;
      console.log(name, `${track.length.toFixed(0)} m, ${racer.time.toFixed(2)} s, ohne Drift ${plain.time.toFixed(2)} s, pads ${n('pad')}, turbos ${n('turbo')}, hits ${n('hit')}, minR ${(1 / Math.max(...track.k.map(Math.abs))).toFixed(0)}`);
    }
  });

  test(`${name}: wer nur in die Wand lenkt, bleibt nicht hängen`, () => {
    for (const steer of [-1, 1]) for (const drift of [false, true]) {
      let slowest = Infinity;
      const { racer } = race(track, {
        pilot: () => ({ steer, drift, gas: true, brake: false }),
        each: (r) => {
          assert.ok(Math.abs(r.x) <= r.frame.w / 2 - TUNING.halfWidth + 0.6);
          assert.ok(Number.isFinite(r.dist) && Number.isFinite(r.speed));
          if (r.time > 6) slowest = Math.min(slowest, r.speed);
        },
      });
      assert.ok(racer.done, 'nicht angekommen');
      assert.ok(slowest > 20, `steht fast: ${slowest.toFixed(1)}`);
    }
  });
}

test('Bildrate ändert die Zeit kaum', () => {
  const [a, b] = [1 / 120, 1 / 240].map((dt) => race(tracks[0], { dt }).racer.time);
  assert.ok(Math.abs(a - b) / a < 0.02, `${a} gegen ${b}`);
});

test('Ghost übersteht Speichern und Laden', () => {
  const track = tracks[0], rec = new Recorder();
  const poses = [];
  const { racer } = race(track, { each: (r) => { rec.add(r, 0.1); poses.push([r.time, r.dist, r.x]); } });
  const data = decodeGhost(JSON.parse(JSON.stringify(encodeGhost(rec))));
  for (const [time, dist, x] of poses.filter((_, i) => i % 97 === 0)) {
    const pose = ghostAt(data, time);
    assert.ok(Math.abs(pose.dist - dist) < 0.5 && Math.abs(pose.x - x) < 0.3, `${time}: ${pose.dist} ${dist}`);
    if (dist > 0) assert.ok(Math.abs(ghostTimeAt(data, dist) - time) < 0.05);
  }
  assert.ok(JSON.stringify(encodeGhost(rec)).length < 80_000);
  assert.ok(racer.done);
});

test('sample() ist an der Ziellinie stetig', () => {
  for (const track of tracks) {
    const a = track.sample(-0.01, newFrame()), b = track.sample(track.length + 0.01, newFrame());
    assert.ok(a.p.distanceTo(b.p) < 0.05);
  }
});
