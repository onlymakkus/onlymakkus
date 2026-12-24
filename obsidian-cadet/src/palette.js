// Farben und kleine Zeichenhelfer, die Artwork und Renderer teilen.
export const CYAN = '#4fe3ff', MAGENTA = '#ff3fa8', AMBER = '#ffb43c', WHITE = '#eef6ff', RED = '#ff4a45';
/** Slingshots und Flipper in den Farben des Covers */
export const VIOLET = '#a46bff', FLIPPER_RED = '#ff3d3d';
export const BUMPER_COLORS = [CYAN, AMBER, RED];
/** Farben im Overdrive: aus Cyan wird Amber, aus Magenta Rot */
export const heat = (color) => ({ [CYAN]: AMBER, [MAGENTA]: RED, [VIOLET]: RED, '#7f9dff': '#ff7a4d' })[color] || color;
export const LIFT = 8, TAU = Math.PI * 2;
export const DISPLAY = "'Big Shoulders Display', 'Arial Narrow', sans-serif";

export const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
/** Fester Zufall, damit das Artwork nach jedem Größenwechsel gleich aussieht */
export const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
export const trace = (g, pts, close) => { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
