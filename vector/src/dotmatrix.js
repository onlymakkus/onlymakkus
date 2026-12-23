// Ziffern als 5×7-Punktmatrix in einem SVG
const GLYPHS = {
  0: '01110 10001 10011 10101 11001 10001 01110',
  1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00010 00100 01000 11111',
  3: '11110 00001 00001 01110 00001 00001 11110',
  4: '00010 00110 01010 10010 11111 00010 00010',
  5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110',
  7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110',
  9: '01110 10001 10001 01111 00001 00010 01100',
  '-': '00000 00000 00000 11111 00000 00000 00000',
};
const NS = 'http://www.w3.org/2000/svg';

export function createMatrix(svg, cells = 3) {
  svg.setAttribute('viewBox', `0 0 ${cells * 60 + 14} 70`);
  const dots = [];
  const add = (cx, cy, r) => {
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', cx);
    dot.setAttribute('cy', cy);
    dot.setAttribute('r', r);
    svg.append(dot);
    return dot;
  };
  for (let c = 0; c < cells; c++) {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 5; x++) dots.push(add(c * 60 + 9 + x * 10, 5 + y * 10, 3.6));
    }
  }
  // Gradzeichen
  for (const [x, y] of [[1, 0], [0, 1], [2, 1], [1, 2]]) add(cells * 60 + x * 5, 6 + y * 5, 2.2).classList.add('on');

  return (value) => {
    const chars = value === '' ? '-'.repeat(cells) : String(value).padStart(cells, ' ');
    dots.forEach((dot, i) => {
      const c = Math.floor(i / 35);
      const x = (i % 35) % 5;
      const y = Math.floor((i % 35) / 5);
      dot.classList.toggle('on', GLYPHS[chars[c]]?.split(' ')[y][x] === '1');
    });
  };
}
