// Ränge und Aufträge. Jeder erfüllte Auftrag bringt einen Rang, dazu eine Prämie, die mit dem Rang wächst.
export const RANKS = ['Cadet', 'Ensign', 'Lieutenant', 'Captain', 'Admiral'];

/** `on` ist das Ereignis, das zählt. `lamp` sagt, welche Pfeile auf dem Tisch leuchten, `short` steht auf der Punktmatrix. */
const M = {
  bumper: (n) => ({ on: 'bumper', goal: n, lamp: 'bumper', short: 'Bumper', text: `Triff ${n}× die Bumper` }),
  bank: (n) => ({ on: 'bank', goal: n, lamp: 'drop', short: 'Target-Bank', text: n > 1 ? `Räum ${n} Target-Bänke ab` : 'Räum eine Target-Bank ab' }),
  loop: (n) => ({ on: 'loop', goal: n, lamp: 'loop', short: 'Orbit/Rampe', text: `Flieg ${n}× durch Orbit oder Rampe` }),
  core: (n) => ({ on: 'core', goal: n, lamp: 'core', short: 'Core', text: `Triff ${n}× den Obsidian-Core` }),
  lanes: () => ({ on: 'lanes', goal: 1, lamp: 'roll', short: 'O-M-X', text: 'Sammle O, M und X' }),
  multi: () => ({ on: 'multiball', goal: 1, lamp: 'multi', short: 'Bank/Core', text: 'Aktiviere Multiball' }),
};
const CAREER = [M.bumper(3), M.bank(1), M.loop(2), M.multi()];

/** Nach dem Aufstieg zum Admiral geht es mit Flottenaufträgen weiter, die langsam schwerer werden. */
export function mission(done) {
  if (done < CAREER.length) return CAREER[done];
  const n = done - CAREER.length, level = 1 + Math.floor(n / 6);
  return [M.bumper(15 + 10 * level), M.core(1 + level), M.loop(2 + level), M.lanes(), M.bank(1 + level), M.multi()][n % 6];
}
