// Die vier Sektoren in Reihenfolge. Jede Datei beschreibt Karte, Figuren, Aufgaben und Texte ihres Sektors.
//
// Felder: Maße w/h, zones, blobs und lanes (Gelände), pad/spawn/ship/bench/tower (Basis), people, props und scatter
// (Deko), spawns, crates, caches, logs, scans, items (Einsammeln), machines (Bedienen), gates, boss.
// Abläufe: folk, mark, talk, use, label, on, status, onItem, onFell, goals und light (Leuchtturm-Szene).
import mond from './sector1.js';
import kryo from './sector2.js';
import schmiede from './sector3.js';
import kern from './sector4.js';

export const SECTORS = [mond, kryo, schmiede, kern];
export const sector = (id) => SECTORS[id - 1];
