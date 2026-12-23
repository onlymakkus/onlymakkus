// Spielstand in localStorage. Ohne Server, ohne Anmeldung.
import { cleanLab } from './meta.js';

const KEY = 'schwarmkern:labor';

export function createSave() {
  let raw = null, blocked = false;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* unlesbar oder gesperrt: neu anfangen */ }
  const save = {
    lab: cleanLab(raw),
    get blocked() { return blocked; },
    store() { try { localStorage.setItem(KEY, JSON.stringify(save.lab)); blocked = false; } catch { blocked = true; } },
  };
  return save;
}
