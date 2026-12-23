// Ein Bot erkundet alles: Nebenaufgaben, Truhen, Logs und alle vier Leuchttürme.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOGS } from '../src/story.js';
import { play } from './bot.js';

test('Alles erkunden: vier Leuchttürme, alle Logs, alle Werkzeuge', () => {
  const { save, log } = play({ thorough: true });
  assert.ok(save.flags.lit4, `Hängt nach: ${log.slice(-3).map((l) => l[1]).join(' | ')}`);
  assert.equal(save.logs.length, Object.keys(LOGS).length);
  assert.deepEqual(save.tools, { emp: true, frost: true, hammer: true, gun: true });
  assert.deepEqual(['garden', 'piep', 'index', 'esse'].map((k) => save.flags[k]), [2, 2, 2, 2]);
});
