// Sektor 3: Rost-Schmiede. Glut, Dampf und Bodenplatten, die im Takt glühen.
import { dist } from '../world.js';
import { say } from '../story.js';

const open = (g) => def.machines.filter((m) => g.flag(m.id)).length;
const coal = (g) => def.items.filter((o) => o.kind === 'coal' && g.has(o.id)).length;

const T = {
  hello: say('esse',
    'Vorsicht, heiß! Alles hier. Auch ich. Esse, Schmiede-Unit, Schicht 14.602.',
    'Das Drucktor nach Osten klemmt. Dreh die drei Ventile auf: eins oben am Schlackebecken, eins unten im Kesselhof, eins hier in der Halle. Die Bodenplatten pulsieren: Erst glimmen sie gelb, dann wird es ernst. Dashen hilft.',
    'Und meine Glut geht aus. Drei Glutkohlen, mehr will ich nicht. Dafür schmiede ich dir einen Überladungs-Hammer. Der macht aus Schilden Konfetti.'),
  wait: (n) => say('esse', `${n} von 3 Glutkohlen. Sie liegen am Schlackebecken und in den beiden Lagern im Osten der Halle. Einfach dem Leuchten nach.`),
  done: say('esse',
    'Oh, das ist gute Glut. Riecht nach früher. Moment … PENG! Fertig.',
    'Dein Überladungs-Hammer. Und nimm die Legierung, die ist vom letzten großen Auftrag übrig. Eine Lampe. Hat nie jemand abgeholt.'),
  after: say('esse', 'Zu tun gibt es genug. Ich schmiede jetzt Teelichter. Für den Anfang.'),
};
const plate = (x, y, hw, hh, shift) => ({ x, y, hw, hh, shift });

const def = {
  id: 3, name: 'Rost-Schmiede', short: 'Schmiede', w: 3200, h: 2200, level: 1.8, seed: 3313,
  teaser: 'Ein Werk, das nie Feierabend macht. Der Boden glüht im Takt.',
  look: { style: 'rust', void: '#160c0b', wall: ['#5a3427', '#c07a52', '#2c1712', '#6e3f2c', '#180c0a'], rock: ['#120909', '#4c2a20'], weather: 'embers', sky: null },
  zones: {
    dock: { name: 'Frachtrampe', x: 420, y: 1180, rx: 420, ry: 420, ambient: [139, 107, 107], tint: '#7d6a62', accent: '#ffb75e' },
    pipes: { name: 'Rohrhalle', x: 1070, y: 1180, rx: 340, ry: 330, ambient: [130, 88, 84], tint: '#6e5650', accent: '#ff9a5c' },
    slag: { name: 'Schlackebecken', x: 1150, y: 520, rx: 520, ry: 320, ambient: [135, 70, 63], tint: '#724a40', accent: '#ff6a3a' },
    yard: { name: 'Kesselhof', x: 1150, y: 1840, rx: 520, ry: 320, ambient: [116, 90, 93], tint: '#67544e', accent: '#ffc46b' },
    hall: { name: 'Ofenhalle', x: 1850, y: 1180, rx: 430, ry: 800, ambient: [142, 84, 70], tint: '#7a5346', accent: '#ff8a4a' },
    forge: { name: 'Herz der Schmiede', x: 2720, y: 1110, rx: 480, ry: 440, ambient: [139, 67, 60], tint: '#6d4238', accent: '#ff5d3a' },
  },
  blobs: [
    [420, 1180, 310, 270], [1060, 1180, 300, 250], [1080, 520, 360, 230], [1080, 1830, 360, 220], [1820, 1180, 380, 300], [1880, 480, 220, 160], [1880, 1870, 230, 150], [2720, 1110, 390, 330],
  ],
  lanes: [
    [690, 1180, 800, 1180, 80], [1070, 950, 1080, 730, 74], [1070, 1410, 1080, 1630, 74], [1340, 1180, 1470, 1180, 74], [1420, 500, 1680, 480, 62], [1420, 1840, 1670, 1870, 62],
    [1870, 620, 1840, 900, 66], [1870, 1740, 1840, 1460, 66], [2180, 1180, 2360, 1150, 78],
  ],
  pad: [430, 1210, 180, 108], spawn: { x: 430, y: 1240 }, ship: { x: 300, y: 1090 }, bench: { x: 560, y: 1080 }, tower: { x: 2840, y: 930 },
  people: [{ id: 'esse', x: 1720, y: 1120, r: 18 }],
  boss: { kind: 'koloss', x: 2720, y: 1150, wake: 250, leave: 375, rest: { x: 2590, y: 960 } },
  gates: [{ id: 'drucktor', x: 2270, y: 1165, half: 96, vertical: true, lamps: ['ventil0', 'ventil1', 'ventil2'], open: (g) => open(g) === 3 }],
  machines: [{ id: 'ventil0', kind: 'valve', x: 960, y: 410, r: 17 }, { id: 'ventil1', kind: 'valve', x: 960, y: 1920, r: 17 }, { id: 'ventil2', kind: 'valve', x: 2000, y: 1010, r: 17 }],
  items: [{ id: 'coal0', kind: 'coal', x: 1290, y: 620 }, { id: 'coal1', kind: 'coal', x: 1960, y: 530 }, { id: 'coal2', kind: 'coal', x: 1980, y: 1900 }],
  hazards: [
    plate(1075, 860, 86, 40, 0), plate(1075, 1500, 86, 40, 1.2), plate(1405, 1180, 40, 86, 0.6), plate(1858, 760, 82, 40, 0.4), plate(1858, 1600, 82, 40, 1.8),
    plate(1840, 1300, 70, 46, 0), plate(1980, 1220, 60, 46, 1.6), plate(1230, 480, 64, 46, 0.9), plate(1200, 1820, 64, 46, 2.2),
  ],
  caches: [{ id: 'k3nord', x: 1830, y: 400, scrap: 25 }, { id: 'k3sued', x: 1800, y: 1930, scrap: 25 }, { id: 'k3becken', x: 820, y: 560, scrap: 22 }, { id: 'k3hof', x: 1280, y: 1950, scrap: 22 }],
  logs: [{ id: 'rost1', x: 960, y: 1050 }, { id: 'rost2', x: 820, y: 1800 }, { id: 'rost3', x: 1980, y: 420 }],
  scans: [
    { id: 'schild', x: 640, y: 1310, text: 'Warnschild: „Tage ohne Zwischenfall: 0“. Darunter in anderer Schrift: „Aber sehr schöne Zwischenfälle.“' },
    { id: 'lampe', x: 1600, y: 1010, text: 'Scan: Riesige Lampe, nie abgeholt. Lieferadresse: Orbitaler Kern. Vermerk: „Eilt nicht. Eilt doch. Eilt nicht.“' },
    { id: 'kessel', x: 1130, y: 1690, text: 'Scan: Kessel 4. Pfeift das Geburtstagslied aus dem Eisarchiv. Leicht schief.' },
  ],
  spawns: [
    ['magma', 1010, 1260], ['magma', 1170, 1110], ['magma', 980, 600], ['magma', 1330, 500], ['magma', 1000, 1760], ['magma', 1230, 1880], ['magma', 1880, 1390], ['magma', 1920, 1820], ['magma', 1800, 520],
    ['turret', 1180, 390], ['turret', 1100, 1960], ['turret', 1650, 1320], ['turret', 2030, 1290], ['turret', 1960, 380],
    ['zapper', 1150, 1280], ['zapper', 900, 500], ['zapper', 1330, 1780], ['cleaner', 1640, 1230], ['cleaner', 1080, 700],
  ].map(([kind, x, y, tag]) => ({ kind, x, y, tag })),
  crates: [[280, 1330], [320, 1350], [590, 1330], [900, 1290], [930, 1310], [1220, 1050], [1350, 640], [820, 440], [780, 1910], [1330, 1990], [2080, 1130], [1600, 1300], [2050, 1880], [2030, 540]].map(([x, y]) => ({ x, y })),
  props: [
    ['furnace', 1720, 985], ['anvil', 1770, 1150], ...[[2470, 900], [2990, 1130], [2470, 1340], [2900, 1340]].map((p) => ['furnace', ...p]),
    ...[[330, 1290], [540, 1290], [700, 1100], [810, 1265], [1150, 990], [1155, 730], [1000, 1420], [1000, 1610], [1480, 1090], [1470, 1270], [1570, 440], [1560, 1930], [1770, 700], [1770, 1660], [2200, 1085], [2360, 1240]].map((p) => ['lantern', ...p]),
  ],
  scatter: [
    ['pipes', 'pipe', 9, 56, 70], ['pipes', 'vent', 5, 60], ['slag', 'pipe', 8, 56, 60], ['slag', 'slag', 16, 40], ['slag', 'plates', 5, 60, 70], ['yard', 'barrel', 14, 36], ['yard', 'pipe', 8, 56, 60], ['yard', 'gear', 6, 60, 90],
    ['hall', 'pipe', 9, 58, 60], ['hall', 'gear', 6, 62, 80], ['hall', 'vent', 5, 64], ['hall', 'slag', 8, 40], ['forge', 'pipe', 8, 60, 50], ['forge', 'slag', 14, 44, 90], ['dock', 'barrel', 7, 40, 80], ['dock', 'plates', 4, 56, 70],
    ...['dock', 'pipes', 'slag', 'yard', 'hall', 'forge'].map((z) => [z, 'pebble', 22, 16]),
  ],

  folk: () => def.people,
  gone: () => false,
  mark: (g) => (!g.flag('esse') ? '!' : g.flag('esse') === 1 && coal(g) === 3 ? '?' : ''),
  status: (g) => ({ text: 'Druckventile', on: def.machines.map((m) => g.flag(m.id) > 0) }),
  on: (g, m) => g.flag(m.id) > 0,
  label: (g, m) => (g.flag(m.id) ? null : 'Aufdrehen'),
  use(g, m) {
    g.set(m.id);
    g.emit('sound', 'valve');
    g.emit('shake', 3);
    g.emit('burst', { x: m.x, y: m.y - 30, color: 'white', n: 36, speed: 190 });
    g.pay(10, `Ventil ${open(g)} von 3 offen.`);
    if (open(g) === 3) { g.note('Das Drucktor im Osten ist offen.'); g.emit('sound', 'gate'); }
  },
  talk: {
    esse(g) {
      if (!g.flag('esse')) return g.say(T.hello, () => { g.set('esse', 1); g.note('Neue Aufgabe: drei Glutkohlen für Esse'); g.keep(); });
      if (g.flag('esse') === 2) return g.say(T.after);
      if (coal(g) < 3) return g.say(T.wait(coal(g)));
      g.say(T.done, () => { g.set('esse', 2); g.reward(35); g.give('alloy'); g.unlock('hammer'); });
    },
    koloss: (g) => g.say(say('koloss', 'PAUSE IST SCHÖN. WARUM HAT MIR DAS NIEMAND GESAGT.')),
  },
  bossTalk: {
    intro: say('koloss', 'UNBEFUGTER IN HALLE EINS. SCHICHT LÄUFT. PAUSE: NIE.', 'KOLONNE! ANTRETEN!'),
    done: say('koloss', 'SCHICHT … ENDE? Das gab es noch nie. Es ist so still. Ich höre meine eigenen Schrauben.', 'Der Hüter hat die Lampe bestellt, damit die Crew zurückfindet. Dann hat er sich nicht getraut, sie anzuschalten. Mach du es. Und sag ihm, die Rechnung ist noch offen.'),
  },
  bossReward(g) { g.give('alloy'); g.pay(80, 'Der Koloss räumt sein Lager auf.'); if (!g.save.tools.hammer) g.unlock('hammer'); },
  onItem(g) { g.note(coal(g) < 3 ? `Glutkohle ${coal(g)} von 3` : 'Alle Glutkohlen. Ab zu Esse!'); },
  onFell() {},
  goals(g) {
    const p = g.player, side = [];
    if (g.flag('esse') === 1) side.push(coal(g) < 3 ? `Glutkohlen ${coal(g)}/3` : 'Glutkohlen zu Esse bringen');
    if (g.flag('boss3')) return { main: 'Zünde das Leuchtfeuer der Schmiede', to: def.tower, side };
    if (open(g) === 3) return { main: 'Durch das Drucktor ins Herz der Schmiede', to: p.x < 2210 ? def.gates[0] : g.boss.calm ? def.boss : null, side };
    return { main: `Öffne die Druckventile ${open(g)}/3`, to: def.machines.filter((m) => !g.flag(m.id)).sort((a, b) => dist(a, p) - dist(b, p))[0], side };
  },
  light: {
    ready: (g) => g.flag('boss3') > 0,
    wait: () => say('rover', 'Der Schalter glüht. Erst muss der Koloss Feierabend machen.'),
    after: say('rover', 'Das Leuchtfeuer der Schmiede brennt. Fühlt sich an wie Feierabend.'),
    pay: 40, length: 9,
    lines: [[2.6, 'Hier Leuchtfeuer Rost-Schmiede. Schicht beendet. Licht bleibt an.'], [5.8, 'Hoch über allen dreien erwacht der Orbitale Kern. Er sagt nur ein Wort: „Aus.“']],
    places: [[2760, 1040], { esse: [2900, 1030] }, [2650, 1000]],
  },
};
export default def;
