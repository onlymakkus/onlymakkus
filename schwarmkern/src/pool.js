/** Fester Vorrat an Objekten. Im Spiel wird nichts neu angelegt, die Müllabfuhr bleibt ruhig. */
export class Pool {
  constructor(make, size) {
    this.items = Array.from({ length: size }, make);
    this.n = 0; // items[0..n) sind in Benutzung
  }
  spawn() { return this.n < this.items.length ? this.items[this.n++] : null; }
  /** Beim Durchlaufen und Freigeben rückwärts gehen. */
  free(i) {
    const { items } = this, last = --this.n, gone = items[i];
    items[i] = items[last];
    items[last] = gone;
  }
  clear() { this.n = 0; }
}

/** Raster um den Spieler: findet Nachbarn, ohne alle Gegner zu vergleichen. */
export class Grid {
  constructor(cell, side, capacity) {
    this.cell = cell;
    this.side = side;
    this.start = new Int32Array(side * side + 1);
    this.list = new Int32Array(capacity);
    this.where = new Int32Array(capacity);
    this.bosses = [];
    this.found = [];
    this.items = [];
    this.maxR = 30;
  }
  build(pool, cx, cy) {
    const { cell, side, start, list, where, bosses } = this, { items, n } = pool;
    this.items = items;
    this.x0 = cx - (cell * side) / 2;
    this.y0 = cy - (cell * side) / 2;
    start.fill(0);
    bosses.length = 0;
    for (let i = 0; i < n; i++) {
      const e = items[i];
      where[i] = -1;
      if (!e.alive) continue;
      if (e.t.boss) { bosses.push(e); continue; }
      const gx = Math.floor((e.x - this.x0) / cell), gy = Math.floor((e.y - this.y0) / cell);
      if (gx < 0 || gy < 0 || gx >= side || gy >= side) continue;
      start[(where[i] = gy * side + gx) + 1]++;
    }
    for (let c = 0; c < side * side; c++) start[c + 1] += start[c];
    for (let i = n - 1; i >= 0; i--) if (where[i] >= 0) list[--start[where[i] + 1]] = i;
    // start[c+1] zeigt jetzt auf den Anfang von c, also um eins verschoben
    this.count = 0;
    for (let i = 0; i < n; i++) if (where[i] >= 0) this.count++;
  }
  from(c) { return this.start[c + 1]; }
  to(c) { return c + 2 <= this.side * this.side ? this.start[c + 2] : this.count; }

  query(x, y, r) {
    const { cell, side, list, items, found, maxR } = this;
    found.length = 0;
    const x0 = Math.max(0, Math.floor((x - r - maxR - this.x0) / cell)), x1 = Math.min(side - 1, Math.floor((x + r + maxR - this.x0) / cell));
    const y0 = Math.max(0, Math.floor((y - r - maxR - this.y0) / cell)), y1 = Math.min(side - 1, Math.floor((y + r + maxR - this.y0) / cell));
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const c = gy * side + gx, end = this.to(c);
      for (let k = this.from(c); k < end; k++) {
        const e = items[list[k]], reach = r + e.r;
        if (e.alive && (e.x - x) ** 2 + (e.y - y) ** 2 < reach * reach) found.push(e);
      }
    }
    for (const e of this.bosses) if (e.alive && Math.hypot(e.x - x, e.y - y) < r + e.r) found.push(e);
    return found;
  }

  /** Drückt Gegner auseinander, damit der Schwarm nicht zu einem Punkt wird. */
  separate(dt) {
    const { side, list, items } = this, push = Math.min(0.5, dt * 11);
    for (let gy = 0; gy < side - 1; gy++) for (let gx = 1; gx < side - 1; gx++) {
      const c = gy * side + gx, a = this.from(c), end = this.to(c);
      for (let i = a; i < end; i++) {
        const e = items[list[i]];
        this.apart(e, i + 1, end, push);
        this.apart(e, this.from(c + 1), this.to(c + 1), push);
        // die drei Zellen darunter liegen in der Liste direkt hintereinander
        this.apart(e, this.from(c + side - 1), this.to(c + side + 1), push);
      }
    }
  }
  apart(e, from, to, push) {
    const { list, items } = this;
    for (let k = from; k < to; k++) {
      const o = items[list[k]], dx = o.x - e.x, dy = o.y - e.y, want = (e.r + o.r) * 0.92, d2 = dx * dx + dy * dy;
      if (d2 >= want * want || d2 === 0) continue;
      const d = Math.sqrt(d2), f = ((want - d) / d) * push, share = o.r / (e.r + o.r); // Große weichen weniger
      e.x -= dx * f * share; e.y -= dy * f * share;
      o.x += dx * f * (1 - share); o.y += dy * f * (1 - share);
    }
  }
}
