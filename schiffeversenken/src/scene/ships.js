// Prozedurale Low-Poly-Kriegsschiffe. 1 Einheit = 1 Spielfeld, Bug zeigt nach +x,
// die Wasserlinie liegt bei y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shipType } from '../game/board.js';

const C = {
  hull: 0x66727f, hullDark: 0x4a5561, boot: 0x14181d, red: 0x7a2520,
  deck: 0x3b444d, wood: 0x6a5c4a, tower: 0x7d8995, light: 0x95a1ac,
  dark: 0x272e36, black: 0x15191e, white: 0xd5dbe0, yellow: 0xc9a13a,
};

const paintMat = new THREE.MeshStandardMaterial({
  vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0.25, side: THREE.DoubleSide,
});
const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });

/** Sammelt Teile und verschmilzt sie zu einem einzigen Mesh (1 Draw Call). */
class Kit {
  constructor() { this.parts = []; this.lamps = []; }

  add(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], lamp = 1 } = {}, list = this.parts) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    g = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone());
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale)));
    const c = new THREE.Color(color).multiplyScalar(lamp);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    list.push(g);
    return this;
  }

  box(w, h, d, x, y, z, color, rot) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { at: [x, y, z], rot });
  }

  /** Aufbau mit eingezogenen Schrägwänden */
  block(w, h, d, x, y, z, color, taper = 0.82) {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * taper, p.getY(i), p.getZ(i) * taper);
    return this.add(g, color, { at: [x, y + h / 2, z] });
  }

  cyl(r1, r2, h, x, y, z, color, { rot, seg = 10 } = {}) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, { at: [x, y, z], rot });
  }

  lamp(x, y, z, color, size = 0.028, power = 3) {
    return this.add(new THREE.OctahedronGeometry(size), color, { at: [x, y, z], lamp: power }, this.lamps);
  }

  /** Beleuchtete Fensterreihe */
  windows(w, d, x, y, z) {
    return this.add(new THREE.BoxGeometry(w, 0.022, d), 0xffc477, { at: [x, y, z], lamp: 1.3 }, this.lamps);
  }

  /** Rumpf aus Querschnitten: spitzer Bug, Spiegelheck, hochgezogenes Vorschiff. */
  hull(len, beam, deckY, { sheer = 0.1, stern = 0.72, draft = 0.22, color = C.hull, deck = C.deck, full = 2.6 } = {}) {
    const N = 14;
    const rows = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const bow = Math.max(0, (u - 0.5) / 0.5);
      const aft = Math.max(0, (0.22 - u) / 0.22);
      const w = (beam / 2) * (1 - bow ** full) * (1 - (1 - stern) * aft * aft) + 0.004;
      const wl = w * (0.9 - 0.32 * bow);
      const y = deckY + sheer * bow ** 2;
      const xTop = -len / 2 + u * len;
      const x = (k) => xTop - k * bow ** 3 * len * 0.055;
      rows.push([
        [x(0), y, w], [x(0.7), 0.045, wl], [x(1), -0.03, wl * 0.97], [x(2), -draft, w * 0.35],
        [x(2), -draft, -w * 0.35], [x(1), -0.03, -wl * 0.97], [x(0.7), 0.045, -wl], [x(0), y, -w],
      ]);
    }
    const colors = [color, C.boot, C.red, C.red, C.red, C.boot, color, deck];
    for (let k = 0; k < 8; k++) {
      const tri = [];
      for (let i = 0; i < N; i++) {
        const a = rows[i][k], b = rows[i + 1][k], c = rows[i + 1][(k + 1) % 8], d = rows[i][(k + 1) % 8];
        tri.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
      this.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)), colors[k]);
    }
    const [e] = rows;
    const cap = [];
    for (let k = 1; k < 7; k++) cap.push(...e[0], ...e[k], ...e[k + 1]);
    return this.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cap, 3)), C.hullDark);
  }

  turret(x, y, z, s, barrels, dir = 1) {
    this.cyl(0.13 * s, 0.14 * s, 0.05 * s, x, y + 0.025 * s, z, C.hullDark, { seg: 12 });
    this.block(0.27 * s, 0.1 * s, 0.24 * s, x, y + 0.05 * s, z, C.light, 0.78);
    for (let i = 0; i < barrels; i++) {
      const dz = (i - (barrels - 1) / 2) * 0.07 * s;
      this.cyl(0.014 * s, 0.019 * s, 0.34 * s, x + dir * 0.26 * s, y + 0.125 * s, z + dz, C.dark, { rot: [0, 0, dir * -1.45], seg: 6 });
    }
    return this;
  }

  funnel(x, y, r, h, lean = 0.12) {
    this.add(new THREE.CylinderGeometry(r * 0.86, r, h, 10), C.tower, { at: [x, y + h / 2, 0], rot: [0, 0, lean], scale: [1.35, 1, 1] });
    return this.add(new THREE.CylinderGeometry(r * 0.9, r * 0.88, h * 0.2, 10), C.black, { at: [x - lean * h * 0.5, y + h * 1.02, 0], rot: [0, 0, lean], scale: [1.35, 1, 1] });
  }

  mast(x, y, h) {
    this.cyl(0.008, 0.02, h, x, y + h / 2, 0, C.dark, { seg: 5 });
    this.box(0.012, 0.012, 0.26, x, y + h * 0.68, 0, C.dark);
    this.box(0.012, 0.012, 0.16, x, y + h * 0.84, 0, C.dark);
    return this.lamp(x, y + h + 0.015, 0, 0xff4433, 0.02);
  }

  /** Positionslichter: Backbord rot, Steuerbord grün */
  nav(x, y, w) {
    return this.lamp(x, y, -w, 0xff2a1e, 0.022).lamp(x, y, w, 0x25ff7a, 0.022);
  }
}

const BUILD = {
  carrier(k) {
    k.hull(4.72, 0.62, 0.3, { sheer: 0.03, stern: 0.85, full: 3.4 });
    // Flugdeck mit Winkeldeck
    const s = new THREE.Shape([
      [-2.38, -0.33], [-1.5, -0.47], [0.5, -0.47], [1.15, -0.3], [2.36, -0.2],
      [2.4, 0.16], [1.6, 0.34], [-0.9, 0.42], [-2.38, 0.36],
    ].map(([x, y]) => new THREE.Vector2(x, y)));
    const deck = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
    k.add(deck, C.dark, { at: [0, 0.4, 0], rot: [Math.PI / 2, 0, 0] });
    k.box(3.6, 0.1, 0.56, -0.3, 0.29, 0, C.hullDark);
    const top = 0.404;
    for (let i = 0; i < 9; i++) k.box(0.2, 0.006, 0.02, -1.95 + i * 0.46, top, -0.18 + i * 0.012, C.white, [0, 0.03, 0]);
    k.box(3.1, 0.006, 0.014, -0.75, top, -0.4, C.white).box(2.5, 0.006, 0.014, 1.05, top, 0.1, C.yellow);
    k.box(0.025, 0.006, 0.5, -2.2, top, -0.03, C.white).box(0.5, 0.006, 0.3, 0.55, top, 0.17, C.deck);
    // Insel
    k.block(0.62, 0.16, 0.17, -0.25, 0.4, 0.31, C.tower, 0.92).block(0.4, 0.13, 0.15, -0.2, 0.56, 0.31, C.light, 0.85);
    k.windows(0.36, 0.142, -0.2, 0.64, 0.31).windows(0.54, 0.166, -0.25, 0.48, 0.31);
    k.cyl(0.05, 0.06, 0.12, -0.42, 0.62, 0.31, C.black);
    k.cyl(0.008, 0.018, 0.4, -0.14, 0.85, 0.31, C.dark, { seg: 5 }).box(0.01, 0.01, 0.18, -0.14, 0.9, 0.31, C.dark);
    k.lamp(-0.14, 1.07, 0.31, 0xff4433, 0.02);
    // Flugzeuge
    const jet = new THREE.Shape([[0.15, 0], [0.04, 0.025], [-0.05, 0.12], [-0.08, 0.12], [-0.06, 0.03], [-0.12, 0.06], [-0.14, 0.06], [-0.12, 0],
      [-0.14, -0.06], [-0.12, -0.06], [-0.06, -0.03], [-0.08, -0.12], [-0.05, -0.12], [0.04, -0.025]].map(([x, y]) => new THREE.Vector2(x, y)));
    const jg = new THREE.ExtrudeGeometry(jet, { depth: 0.022, bevelEnabled: false });
    for (const [x, z, r] of [[1.35, 0.16, 0.15], [1.0, 0.2, 0.15], [-0.95, 0.27, 0.7], [-1.25, 0.25, 0.7], [-1.55, 0.23, 0.7], [1.7, -0.06, 0], [-1.1, -0.28, 0.05]]) {
      k.add(jg, C.light, { at: [x, 0.445, z], rot: [Math.PI / 2, 0, r] });
      k.box(0.05, 0.05, 0.008, x - 0.1 * Math.cos(r), 0.46, z - 0.1 * Math.sin(r), C.tower, [0, -r, 0.4]);
    }
    for (let i = 0; i < 10; i++) k.lamp(-2.25 + i * 0.46, 0.41, i < 7 ? -0.44 + (i === 0 ? 0.09 : 0) : -0.4 + (i - 6) * 0.055, 0xffc477, 0.013, 2.4);
    k.nav(2.3, 0.42, 0.17);
    return { radar: [-0.3, 0.76, 0.31, 0.2], h: 0.55 };
  },

  battleship(k) {
    k.hull(3.76, 0.66, 0.24, { sheer: 0.13, stern: 0.6, deck: C.wood });
    k.block(1.55, 0.1, 0.5, -0.12, 0.23, 0, C.hullDark, 0.95);
    k.turret(1.13, 0.26, 0, 1.05, 3).turret(0.72, 0.35, 0, 1.05, 3).turret(-1.2, 0.24, 0, 1.05, 3, -1);
    k.cyl(0.15, 0.16, 0.12, 0.72, 0.29, 0, C.hullDark);
    // Brückenturm
    k.block(0.46, 0.18, 0.36, 0.28, 0.33, 0, C.tower).block(0.32, 0.18, 0.28, 0.28, 0.51, 0, C.light).block(0.22, 0.14, 0.22, 0.27, 0.69, 0, C.tower);
    k.windows(0.31, 0.27, 0.28, 0.61, 0).windows(0.2, 0.205, 0.27, 0.77, 0);
    k.box(0.07, 0.05, 0.36, 0.27, 0.86, 0, C.dark);
    k.funnel(-0.13, 0.33, 0.1, 0.32).funnel(-0.5, 0.33, 0.09, 0.28);
    k.block(0.26, 0.2, 0.28, -0.82, 0.33, 0, C.tower);
    k.mast(-0.8, 0.5, 0.42).mast(0.2, 0.83, 0.3);
    for (const z of [-0.25, 0.25]) for (const x of [0.12, -0.18, -0.48]) {
      k.block(0.13, 0.07, 0.09, x, 0.33, z, C.light);
      k.cyl(0.008, 0.008, 0.13, x + 0.08, 0.38, z * 1.18, C.dark, { rot: [0, 0, -1.35], seg: 5 });
    }
    k.nav(0.28, 0.6, 0.17);
    return { radar: [0.27, 0.9, 0, 0.15], h: 0.4 };
  },

  cruiser(k) {
    k.hull(2.8, 0.5, 0.22, { sheer: 0.13 });
    k.turret(0.86, 0.26, 0, 0.8, 2).turret(-0.98, 0.21, 0, 0.8, 2, -1);
    for (let i = 0; i < 8; i++) k.box(0.05, 0.02, 0.05, 0.52 + (i % 4) * 0.065 - 0.05, 0.245, i < 4 ? -0.04 : 0.04, C.white);
    k.block(1.05, 0.12, 0.4, -0.18, 0.21, 0, C.hullDark, 0.94);
    k.block(0.42, 0.24, 0.36, 0.17, 0.32, 0, C.tower, 0.78).block(0.24, 0.12, 0.25, 0.15, 0.56, 0, C.light);
    k.windows(0.235, 0.24, 0.15, 0.62, 0).windows(0.39, 0.325, 0.17, 0.42, 0);
    k.funnel(-0.2, 0.33, 0.09, 0.26, 0.16);
    k.block(0.28, 0.16, 0.28, -0.52, 0.32, 0, C.tower);
    k.add(new THREE.IcosahedronGeometry(0.075, 1), C.white, { at: [-0.52, 0.53, 0] });
    k.mast(0.08, 0.67, 0.38);
    k.nav(0.17, 0.5, 0.17);
    return { radar: [0.2, 0.71, 0, 0.13], h: 0.4 };
  },

  submarine(k) {
    const pts = [[0, -1.42], [0.07, -1.3], [0.15, -0.95], [0.2, -0.5], [0.21, 0.6], [0.195, 1.0], [0.14, 1.25], [0.07, 1.36], [0, 1.4]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    k.add(new THREE.LatheGeometry(pts, 14), C.hullDark, { at: [0, 0.015, 0], rot: [0, 0, -Math.PI / 2] });
    k.box(1.9, 0.02, 0.13, 0.05, 0.222, 0, C.dark);
    k.block(0.46, 0.24, 0.13, 0.3, 0.2, 0, C.hull, 0.86);
    k.box(0.12, 0.018, 0.44, 0.36, 0.34, 0, C.hull);
    k.windows(0.06, 0.124, 0.46, 0.39, 0);
    k.cyl(0.011, 0.011, 0.26, 0.36, 0.54, 0, C.light, { seg: 6 }).cyl(0.009, 0.009, 0.18, 0.28, 0.5, 0.02, C.light, { seg: 6 });
    k.cyl(0.013, 0.013, 0.12, 0.18, 0.48, -0.02, C.dark, { seg: 6 });
    k.box(0.2, 0.3, 0.02, -1.22, 0.13, 0, C.hull, [0, 0, 0.18]).box(0.18, 0.02, 0.52, -1.2, 0.03, 0, C.hull);
    k.box(0.14, 0.012, 0.09, -0.35, 0.235, 0, C.hull).box(0.14, 0.012, 0.09, 0.85, 0.232, 0, C.hull);
    k.lamp(0.36, 0.68, 0, 0xff4433, 0.018).lamp(-1.25, 0.3, 0, 0xffe6bb, 0.018);
    k.nav(0.4, 0.36, 0.22);
    return { h: 0.25, low: true };
  },

  destroyer(k) {
    k.hull(1.82, 0.42, 0.2, { sheer: 0.12 });
    k.turret(0.52, 0.225, 0, 0.7, 1);
    k.block(0.62, 0.09, 0.32, 0, 0.19, 0, C.hullDark, 0.93);
    k.block(0.26, 0.2, 0.28, 0.18, 0.27, 0, C.tower, 0.76).windows(0.235, 0.25, 0.18, 0.37, 0);
    k.funnel(-0.07, 0.27, 0.065, 0.2, 0.18);
    for (const z of [-0.05, 0, 0.05]) k.cyl(0.02, 0.02, 0.22, -0.26, 0.31, z, C.dark, { rot: [0, 0, Math.PI / 2], seg: 6 });
    // Hubschrauberdeck
    k.cyl(0.135, 0.135, 0.008, -0.63, 0.206, 0, C.white, { seg: 20 }).cyl(0.118, 0.118, 0.01, -0.63, 0.207, 0, C.deck, { seg: 20 });
    k.box(0.02, 0.012, 0.12, -0.67, 0.209, 0, C.white).box(0.02, 0.012, 0.12, -0.59, 0.209, 0, C.white).box(0.08, 0.012, 0.02, -0.63, 0.209, 0, C.white);
    k.mast(0.1, 0.46, 0.32);
    k.nav(0.2, 0.38, 0.13);
    return { radar: [0.2, 0.49, 0, 0.1], h: 0.32 };
  },
};

const cache = new Map();

export function buildShip(id) {
  if (!cache.has(id)) {
    const kit = new Kit();
    const info = BUILD[id](kit);
    cache.set(id, { info, paint: mergeGeometries(kit.parts), lamps: mergeGeometries(kit.lamps) });
  }
  const { info, paint, lamps } = cache.get(id);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(paint, paintMat), new THREE.Mesh(lamps, lampMat));
  let radar = null;
  if (info.radar) {
    const [x, y, z, w] = info.radar;
    const kit = new Kit();
    kit.box(0.02, w * 0.45, w * 1.7, 0, w * 0.35, 0, C.light, [0, 0, 0.2]).cyl(0.012, 0.012, w * 0.4, 0, 0, 0, C.dark, { seg: 5 });
    radar = new THREE.Mesh(mergeGeometries(kit.parts), paintMat);
    radar.position.set(x, y, z);
    group.add(radar);
  }
  const { size } = shipType(id);
  return { group, radar, size, deckY: info.h, halfWidth: info.low ? 0.2 : { carrier: 0.3, battleship: 0.32, cruiser: 0.25, destroyer: 0.21 }[id] };
}
