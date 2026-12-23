// Ein zweiter Bot nimmt nur den Hauptweg. Auch ohne Nebenaufgaben darf niemand stecken bleiben.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from './bot.js';

test('Nur der Hauptweg führt auch ans Ziel', () => {
  const { save, log } = play({ thorough: false });
  assert.ok(save.flags.lit4, `Hängt nach: ${log.slice(-3).map((l) => l[1]).join(' | ')}`);
  assert.deepEqual([1, 2, 3, 4].map((i) => save.flags[`boss${i}`]), [1, 1, 1, 1]);
  assert.equal(save.unlockedSectors, 4);
  assert.ok(save.tools.emp && save.tools.frost && save.tools.hammer);
});
