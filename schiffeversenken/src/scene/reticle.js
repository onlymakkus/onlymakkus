import * as THREE from 'three';

const TEAL = new THREE.Color(0.25, 1, 0.85);

function flat(w, h, x, z, mat) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat);
  m.position.set(x, 0, z);
  return m;
}

/** Schwebendes Hologramm-Fadenkreuz über dem anvisierten Feld. */
export function createReticle() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: TEAL, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const frame = new THREE.Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    frame.add(flat(0.3, 0.05, sx * 0.4, sz * 0.525, mat), flat(0.05, 0.3, sx * 0.525, sz * 0.4, mat));
  }
  const cross = new THREE.Group();
  for (const [w, h, x, z] of [[0.17, 0.028, 0.2, 0], [0.17, 0.028, -0.2, 0], [0.028, 0.17, 0, 0.2], [0.028, 0.17, 0, -0.2]])
    cross.add(flat(w, h, x, z, mat));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.33, 0.355, 40, 1, 0, Math.PI * 1.55).rotateX(-Math.PI / 2), mat);

  // Lichtsäule bis zur Wasseroberfläche, nach oben ausgeblendet
  const beamGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.5, 4, 1, true).rotateY(Math.PI / 4).scale(1.35, 1, 1.35);
  const col = [];
  for (let i = 0; i < beamGeo.attributes.position.count; i++) {
    const v = beamGeo.attributes.position.getY(i) < 0 ? 0.32 : 0;
    col.push(v * TEAL.r, v * TEAL.g, v * TEAL.b);
  }
  beamGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  beam.position.y = 0.55;
  group.add(frame, cross, ring, beam);
  group.visible = false;

  const goal = new THREE.Vector3();
  let shown = 0, on = false, locked = false;
  return {
    group,
    show(x, z, lock = false) {
      goal.set(x, 0, z);
      if (!on && shown < 0.05) group.position.copy(goal);
      on = true;
      locked = lock;
    },
    hide() { on = false; },
    update(dt, t) {
      shown += ((on ? 1 : 0) - shown) * (1 - Math.exp(-dt * 12));
      group.visible = shown > 0.02;
      if (!group.visible) return;
      group.position.lerp(goal, 1 - Math.exp(-dt * 18));
      const hover = 0.5 + Math.sin(t * 2.6) * 0.05;
      frame.position.y = hover;
      cross.position.y = ring.position.y = hover + 0.14;
      frame.scale.setScalar((locked ? 0.86 : 1 + Math.sin(t * 4) * 0.03) * (0.6 + 0.4 * shown));
      ring.rotation.y = t * (locked ? 5 : 1.4);
      mat.opacity = shown * (locked ? 1 : 0.85);
      beam.material.opacity = shown;
    },
  };
}
