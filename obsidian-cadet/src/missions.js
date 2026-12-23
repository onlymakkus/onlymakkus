// Ränge und Aufträge. Jeder erfüllte Auftrag bringt einen Rang, der Rang ist zugleich der Punktefaktor.
export const RANKS = ['Cadet', 'Ensign', 'Lieutenant', 'Captain', 'Admiral'];

/** `on` ist das Ereignis, das zählt. `lamp` sagt, welche Pfeile auf dem Tisch leuchten, `short` steht auf der Punktmatrix. */
const M = {
  bumper: (n) => ({ on: 'bumper', goal: n, lamp: 'bumper', short: 'Bumper', text: `Triff ${n}× die Bumper` }),
  bank: (n) => ({ on: 'bank', goal: n, lamp: 'drop', short: 'Target-Bank', text: n > 1 ? `Zerstöre ${n}× die Target-Bank` : 'Zerstöre die Target-Bank' }),
  loop: (n) => ({ on: 'loop', goal: n, lamp: 'loop', short: 'Orbit/Rampe', text: `Flieg ${n}× durch Orbit oder Rampe` }),
  multi: () => ({ on: 'multiball', goal: 1, lamp: 'targets', short: 'Alle Ziele', text: 'Aktiviere Multiball' }),
};
const CAREER = [M.bumper(3), M.bank(1), M.loop(2), M.multi()];

/** Nach dem Aufstieg zum Admiral geht es mit Flottenaufträgen weiter, die langsam schwerer werden. */
export function mission(done) {
  if (done < CAREER.length) return CAREER[done];
  const n = done - CAREER.length, level = 1 + Math.floor(n / 4);
  return [M.bumper(15 + 10 * level), M.loop(2 + level), M.bank(1 + level), M.multi()][n % 4];
}
