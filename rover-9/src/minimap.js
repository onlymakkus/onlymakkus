// Kleine Übersichtskarte. Der Umriss wird je Sektor einmal gemalt, darüber kommen nur ein paar Punkte.
import { TAU } from './world.js';

const DOT = { you: '#ffffff', goal: '#ffbe6e', ship: '#8fe6ff', log: '#6df5b8', boss: '#ff5d4a' };

export class Minimap {
  constructor(canvas) { this.canvas = canvas; this.g = canvas.getContext('2d'); this.world = null; }

  /** Grundriss passend zur Kartengröße des Sektors */
  base(world, size) {
    const k = (size * 0.9) / Math.max(world.w, world.h), c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    this.k = k;
    this.ox = (size - world.w * k) / 2;
    this.oy = (size - world.h * k) / 2;
    g.setTransform(k, 0, 0, k, this.ox, this.oy);
    g.beginPath();
    for (const loop of world.outline) { loop.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
    g.fillStyle = 'rgba(170, 195, 255, .26)';
    g.fill();
    g.strokeStyle = 'rgba(205, 220, 255, .55)';
    g.lineWidth = 1.3 / k;
    g.stroke();
    this.image = c;
    this.world = world;
    this.size = size;
  }

  draw(game) {
    const size = this.canvas.clientWidth * Math.min(devicePixelRatio || 1, 2) | 0;
    if (!size) return;
    if (this.world !== game.world || this.size !== size) { this.canvas.width = this.canvas.height = size; this.base(game.world, size); }
    const { g, k, ox, oy } = this, { def, save } = game, u = size / 150, p = game.player, { to } = game.goals();
    const at = (o) => [ox + o.x * k, oy + o.y * k];
    g.clearRect(0, 0, size, size);
    g.drawImage(this.image, 0, 0);
    const dot = (o, r, color) => { const [x, y] = at(o); g.beginPath(); g.arc(x, y, r * u, 0, TAU); g.fillStyle = color; g.fill(); };
    for (const l of def.logs) if (!save.logs.includes(l.id)) { const [x, y] = at(l); g.fillStyle = DOT.log; g.fillRect(x - 2 * u, y - 2 * u, 4 * u, 4 * u); }
    if (game.boss.mode !== 'friend') { const [x, y] = at(def.boss); g.beginPath(); g.moveTo(x, y - 5 * u); g.lineTo(x + 5 * u, y); g.lineTo(x, y + 5 * u); g.lineTo(x - 5 * u, y); g.closePath(); g.fillStyle = DOT.boss; g.fill(); }
    { const [x, y] = at(def.ship); g.beginPath(); g.moveTo(x, y - 5 * u); g.lineTo(x + 3.6 * u, y + 3.6 * u); g.lineTo(x - 3.6 * u, y + 3.6 * u); g.closePath(); g.fillStyle = DOT.ship; g.fill(); }
    // Leuchtturm als Ring, gefüllt sobald er brennt
    { const [x, y] = at(def.tower); g.beginPath(); g.arc(x, y, 4 * u, 0, TAU); g.lineWidth = 1.7 * u; g.strokeStyle = DOT.goal; g.stroke(); if (game.lit) { g.fillStyle = DOT.goal; g.fill(); } }
    if (to) { const pulse = 1 + 0.3 * Math.sin(game.t * 5); dot(to, 3 * pulse, DOT.goal); }
    const [x, y] = at(p);
    g.save(); g.translate(x, y); g.rotate(p.look); g.beginPath(); g.moveTo(6 * u, 0); g.lineTo(-4 * u, -4 * u); g.lineTo(-2 * u, 0); g.lineTo(-4 * u, 4 * u); g.closePath(); g.fillStyle = DOT.you; g.strokeStyle = 'rgba(8, 10, 18, .9)'; g.lineWidth = 1.2 * u; g.stroke(); g.fill(); g.restore();
  }
}
