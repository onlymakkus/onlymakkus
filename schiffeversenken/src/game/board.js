// Reine Spielregeln, ohne DOM und ohne Three.js (läuft auch in Node-Tests).
export const SIZE = 10;

export const FLEET = [
  { id: 'carrier', name: 'Flugzeugträger', size: 5 },
  { id: 'battleship', name: 'Schlachtschiff', size: 4 },
  { id: 'cruiser', name: 'Kreuzer', size: 3 },
  { id: 'submarine', name: 'U-Boot', size: 3 },
  { id: 'destroyer', name: 'Zerstörer', size: 2 },
];
export const shipType = (id) => FLEET.find((s) => s.id === id);

export const CELL = { UNKNOWN: 0, MISS: 1, HIT: 2, SUNK: 3 };

export const idx = (x, y) => y * SIZE + x;
export const inside = (x, y) =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < SIZE && y < SIZE;
export const coord = (x, y) => 'ABCDEFGHIJ'[x] + (y + 1);

/** Felder eines Schiffs. dir 0 = waagerecht (x), dir 1 = senkrecht (y). */
export function cellsOf(ship) {
  const { size } = shipType(ship.id);
  return Array.from({ length: size }, (_, i) => ({
    x: ship.x + (ship.dir ? 0 : i),
    y: ship.y + (ship.dir ? i : 0),
  }));
}

/** Passt das Schiff aufs Feld, ohne ein anderes zu überdecken? */
export function fits(ship, others) {
  const taken = new Set(others.flatMap(cellsOf).map((c) => idx(c.x, c.y)));
  return cellsOf(ship).every((c) => inside(c.x, c.y) && !taken.has(idx(c.x, c.y)));
}

export function validFleet(fleet) {
  if (!Array.isArray(fleet) || fleet.length !== FLEET.length) return false;
  if (!FLEET.every((t) => fleet.filter((s) => s?.id === t.id).length === 1)) return false;
  if (!fleet.every((s) => s.dir === 0 || s.dir === 1)) return false;
  return fleet.every((s, i) => fits(s, fleet.slice(0, i)));
}

export function randomFleet(rnd = Math.random) {
  const fleet = [];
  for (const t of FLEET) {
    let ship;
    do {
      const dir = rnd() < 0.5 ? 0 : 1;
      const span = SIZE - t.size + 1;
      ship = {
        id: t.id,
        dir,
        x: Math.floor(rnd() * (dir ? SIZE : span)),
        y: Math.floor(rnd() * (dir ? span : SIZE)),
      };
    } while (!fits(ship, fleet));
    fleet.push(ship);
  }
  return fleet;
}

/**
 * Dreht ein Schiff um das angefasste Feld. Ist dort kein Platz, wird die
 * nächstgelegene freie Position genommen. null, wenn gar nichts passt.
 */
export function rotated(ship, grab, others) {
  const dir = ship.dir ? 0 : 1;
  const base = { id: ship.id, dir, x: ship.x, y: ship.y };
  if (dir) { base.x += grab; base.y -= grab; } else { base.y += grab; base.x -= grab; }
  const options = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      options.push({ ...base, x, y, d: (x - base.x) ** 2 + (y - base.y) ** 2 });
  options.sort((a, b) => a.d - b.d);
  const hit = options.find((o) => fits(o, others));
  return hit ? { id: hit.id, dir, x: hit.x, y: hit.y } : null;
}
