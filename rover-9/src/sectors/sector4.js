// Sektor 4: Der Orbitale Kern. Kurzer, dichter Weg durch drei Sicherheitskammern bis zum Signal-Hüter.
import { say } from '../story.js';

const done = (g, id) => g.flag(`room${id}`) > 0;
const shut = (g, id) => g.room?.id === id; // Kammer kämpft gerade

const HISTORY = say('hueter',
  'Stationsarchiv, letzter Eintrag. Ich bin der Signal-Hüter. Als die Crew ging, sagte sie: Halt das Licht an, bis wir zurück sind.',
  'Ich habe gerufen. Jahrelang. Es kam nie eine Antwort. Da habe ich die Leuchttürme ausgeschaltet, einen nach dem anderen, damit die Energie länger reicht. Damit ich länger warten kann.',
  'Und jetzt kommst du und zündest alles wieder an. Weißt du, wie weh es tut, noch einmal zu hoffen?');

const def = {
  id: 4, name: 'Der Orbitale Kern', short: 'Kern', w: 2400, h: 3240, level: 2.2, seed: 4404, rough: 0,
  teaser: 'Eine schlafende Station über allem. Jemand dort wartet seit vierzig Jahren.',
  look: { style: 'station', void: '#05070f', wall: ['#26324c', '#6f8fc0', '#141b2c', '#33456a', '#0b101c'], rock: null, weather: 'data', sky: 'stars' },
  zones: {
    dock: { name: 'Andockring', x: 1200, y: 2930, rx: 460, ry: 300, ambient: [113, 137, 150], tint: '#4a566e', accent: '#8feaff' },
    ringA: { name: 'Kammer Alpha', x: 1200, y: 2330, rx: 400, ry: 280, ambient: [99, 123, 150], tint: '#454f68', accent: '#5fe6ff' },
    hall: { name: 'Zentralgang', x: 1200, y: 1790, rx: 420, ry: 260, ambient: [118, 132, 150], tint: '#505a72', accent: '#ffd27a' },
    west: { name: 'Lagerdeck', x: 480, y: 1800, rx: 330, ry: 260, ambient: [113, 113, 142], tint: '#4e5066', accent: '#ffd27a' },
    east: { name: 'Wohndeck', x: 1920, y: 1800, rx: 330, ry: 260, ambient: [139, 123, 132], tint: '#5a5364', accent: '#ffb75e' },
    ringB: { name: 'Kammer Beta', x: 540, y: 1180, rx: 400, ry: 300, ambient: [94, 123, 150], tint: '#445069', accent: '#5fe6ff' },
    ringC: { name: 'Kammer Gamma', x: 1860, y: 1180, rx: 400, ry: 300, ambient: [137, 99, 109], tint: '#594c5c', accent: '#ff9a5c' },
    memory: { name: 'Gedächtnis', x: 1200, y: 1180, rx: 280, ry: 220, ambient: [132, 127, 150], tint: '#575a70', accent: '#ffd27a' },
    core: { name: 'Signalkern', x: 1200, y: 480, rx: 520, ry: 420, ambient: [109, 118, 150], tint: '#4a5276', accent: '#8feaff' },
  },
  blobs: [
    [1200, 2930, 360, 200, 1], [1200, 2330, 330, 230, 1], [1200, 1790, 300, 180, 1], [480, 1800, 250, 200, 1], [1920, 1800, 250, 200, 1],
    [540, 1180, 330, 240, 1], [1860, 1180, 330, 240, 1], [1200, 1180, 220, 170, 1], [1200, 480, 450, 330],
  ],
  lanes: [
    [1200, 2760, 1200, 2530, 74], [1200, 2130, 1200, 1940, 74], [930, 1790, 700, 1800, 70], [1470, 1790, 1700, 1800, 70], [500, 1630, 520, 1390, 70], [1900, 1630, 1880, 1390, 70],
    [840, 1180, 1010, 1180, 70], [1390, 1180, 1560, 1180, 70], [1200, 1640, 1200, 1320, 70], [1200, 1040, 1200, 780, 76],
  ],
  pad: [1200, 2960, 190, 100], spawn: { x: 1200, y: 2985 }, ship: { x: 1430, y: 2880 }, bench: { x: 960, y: 2880 }, tower: { x: 1200, y: 285 },
  people: [],
  boss: { kind: 'hueter', x: 1200, y: 520, wake: 240, leave: 420, rest: { x: 1370, y: 400 } },
  rooms: [
    { id: 'A', x: 1200, y: 2330, rx: 270, ry: 170, pay: 35, waves: [[['zapper', 1040, 2250], ['zapper', 1360, 2250], ['slime', 1200, 2210]], [['cleaner', 1080, 2330], ['zapper', 1330, 2210], ['slime', 1340, 2420], ['slime', 1050, 2210]]] },
    { id: 'B', x: 540, y: 1180, rx: 270, ry: 180, pay: 45, waves: [[['frost', 380, 1090], ['frost', 700, 1090], ['slime', 540, 1060]], [['frost', 400, 1270], ['frost', 540, 1050], ['frost', 690, 1240], ['zapper', 400, 1100]]] },
    { id: 'C', x: 1860, y: 1180, rx: 270, ry: 180, pay: 55, waves: [[['magma', 1720, 1090], ['magma', 2000, 1090], ['turret', 1860, 1040]], [['turret', 1690, 1050], ['turret', 2030, 1050], ['magma', 1860, 1100], ['zapper', 1960, 1270]]] },
  ],
  gates: [
    { id: 'a1', x: 1200, y: 2655, half: 92, lamps: [], open: (g) => !shut(g, 'A') },
    { id: 'a2', x: 1200, y: 2030, half: 92, lamps: ['roomA'], open: (g) => done(g, 'A') },
    { id: 'b1', x: 510, y: 1505, half: 88, lamps: [], open: (g) => !shut(g, 'B') },
    { id: 'c1', x: 1890, y: 1505, half: 88, lamps: [], open: (g) => !shut(g, 'C') },
    { id: 'b2', x: 925, y: 1180, half: 88, vertical: true, lamps: ['roomB'], open: (g) => done(g, 'B') },
    { id: 'c2', x: 1475, y: 1180, half: 88, vertical: true, lamps: ['roomC'], open: (g) => done(g, 'C') },
    { id: 'mitte', x: 1200, y: 1480, half: 88, lamps: ['roomB', 'roomC'], open: (g) => done(g, 'B') && done(g, 'C') },
    { id: 'kern', x: 1200, y: 900, half: 96, lamps: ['roomB', 'roomC', 'archiv'], open: (g) => g.flag('archiv') > 0 },
  ],
  machines: [{ id: 'archiv', kind: 'terminal', x: 1200, y: 1130, r: 22 }],
  items: [],
  caches: [{ id: 'k4kryo', x: 400, y: 1740, scrap: 20, part: 'kryo' }, { id: 'k4wohn', x: 2050, y: 1870, scrap: 30 }, { id: 'k4lager', x: 330, y: 1880, scrap: 25 }],
  logs: [{ id: 'kern1', x: 1990, y: 1710 }, { id: 'kern2', x: 1330, y: 1260 }],
  scans: [
    { id: 'jacken', x: 1830, y: 1690, text: 'Scan: Vier Jacken an vier Haken. Alle gebürstet. Jemand hat das vierzig Jahre lang jeden Morgen gemacht.' },
    { id: 'rovers', x: 560, y: 1930, text: 'Scan: Bauplan ROVER-9. Randnotiz: „Diesmal mit freundlicherem Gesicht. Vielleicht hilft das.“ Oh. Das bin ich.' },
  ],
  spawns: [['zapper', 1090, 1760], ['cleaner', 1320, 1800], ['frost', 520, 1740], ['turret', 1920, 1880], ['slime', 420, 1850]].map(([kind, x, y, tag]) => ({ kind, x, y, tag, color: kind === 'slime' ? 'gold' : undefined })),
  crates: [[930, 3040], [960, 3060], [1460, 3050], [1000, 2440], [1430, 2460], [350, 1680], [640, 1910], [620, 1890], [2080, 1690], [1780, 1910], [330, 1320], [2070, 1320]].map(([x, y]) => ({ x, y })),
  props: [
    ...[[1060, 2800], [1340, 2800], [960, 2180], [1440, 2180], [960, 2480], [1440, 2480], [990, 1690], [1410, 1690], [990, 1890], [1410, 1890], [290, 1690], [1700, 1920], [270, 1010], [810, 1010], [270, 1350], [810, 1350], [1590, 1010], [2130, 1010], [1590, 1350], [2130, 1350], [1050, 1080], [1350, 1080], [880, 640], [1520, 640], [940, 330], [1460, 330]].map((p) => ['lamp', ...p]),
    ['holo', 1060, 1260], ['holo', 1080, 1880], ['cargo', 560, 1700], ['cargo', 600, 1735], ['cargo', 290, 1780], ['server', 1050, 1060], ['server', 1300, 1060], ['server', 1980, 1920], ['server', 1000, 3105], ['cargo', 1390, 3110],
  ],
  scatter: [
    ['west', 'cargo', 4, 60, 70], ['east', 'server', 3, 70, 60], ['dock', 'cargo', 5, 62, 60], ['hall', 'server', 3, 70, 60], ['core', 'server', 7, 70, 60],
    ...['dock', 'ringA', 'hall', 'west', 'east', 'ringB', 'ringC', 'memory', 'core'].map((z) => [z, 'duct', 7, 60]),
  ],

  folk: () => def.people,
  gone: () => false,
  mark: () => '',
  status: (g) => ({ text: 'Sicherheitskammern', on: ['A', 'B', 'C'].map((id) => done(g, id)) }),
  on: (g, m) => g.flag(m.id) > 0,
  label: () => 'Archiv lesen',
  use(g, m) {
    if (!done(g, 'B') || !done(g, 'C')) return g.say(say('rover', 'Archiv gesperrt. Es will erst beide Seitenkammern im Westen und Osten gesichert wissen.'));
    g.say(HISTORY, () => { if (g.flag(m.id)) return; g.set(m.id); g.emit('sound', 'gate'); g.emit('shake', 5); g.note('Der Weg zum Signalkern ist offen.'); g.keep(); });
  },
  talk: { hueter: (g) => g.say(say('hueter', 'Ich habe heute 212 Nachrichten bekommen. In einer steht nur „Hallo“. Das ist meine liebste.')) },
  bossTalk: {
    intro: say('hueter', 'Du trägst ihre Farben. Aber du bist nicht sie.', 'Mond, Eis, Schmiede. Alles, was du dort gelernt hast, habe ich gebaut. Zeig mir, dass sich Hoffen lohnt.'),
    done: say('hueter', 'Genug. Bitte. … Du bist immer wieder aufgestanden. Obwohl niemand geantwortet hat.', 'Vielleicht war das die Antwort. Ich habe dich gebaut, weißt du? Als neunten Versuch. Mit etwas mehr Lampe.', 'Der große Leuchtturm steht hinter mir. Ich habe mich nie getraut. Leuchtest du für uns beide?'),
  },
  bossReward: (g) => g.pay(100, 'Der Hüter öffnet dir seine Reserven.'),
  onRoom(g, room) { g.pay(room.pay, `${def.zones[`ring${room.id}`].name} gesichert.`); },
  onItem() {},
  onFell() {},
  goals(g) {
    const p = g.player, side = [];
    if (g.room) return { main: `${def.zones[`ring${g.room.id}`].name}: Welle ${Math.max(1, g.room.wave + 1)} von ${g.room.waves.length}`, to: null, side };
    if (g.flag('boss4')) return { main: 'Entzünde den Orbitalen Leuchtturm', to: def.tower, side };
    if (g.flag('archiv')) return { main: 'Stell dich dem Signal-Hüter', to: p.y > 980 ? def.gates[7] : g.boss.calm ? def.boss : null, side };
    if (done(g, 'B') && done(g, 'C')) return { main: 'Lies das Archiv im Gedächtnis der Station', to: def.machines[0], side };
    if (!done(g, 'A')) return { main: 'Sichere Kammer Alpha', to: def.rooms[0], side };
    const next = def.rooms.slice(1).filter((r) => !done(g, r.id)).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0], deck = next.id === 'B' ? def.zones.west : def.zones.east;
    // Der Weg führt über das Seitendeck, deshalb zeigt der Pfeil erst dorthin.
    return { main: `Sichere ${def.zones[`ring${next.id}`].name}`, to: p.y > 1700 && Math.abs(p.x - next.x) > 260 ? deck : next, side };
  },
  light: {
    ready: (g) => g.flag('boss4') > 0,
    wait: () => say('rover', 'Der Orbitale Leuchtturm. Größer als alle anderen zusammen. Der Hüter lässt niemanden heran.'),
    after: say('rover', 'Er brennt. Man sieht ihn von überall. Genau dafür war er gedacht.'),
    pay: 0, length: 19, end: true,
    lines: [
      [2.8, 'Mond. Eis. Schmiede. Orbit. Alle vier Lichter stehen in einer Linie.'], [6.8, 'Hier ROVER-9. Falls uns jemand hört: Der Tee ist kalt, aber das Licht ist an.'],
      [10.8, 'Rauschen. Eine Minute. Dann viele Stimmen auf einmal.'], [14.4, '„Station, hier Heimatflotte. Wir haben euch vierzig Jahre gesucht. Wir sehen euch. Wir kommen.“'],
    ],
    places: [[1135, 395], {}, [1330, 400]],
  },
};
export default def;
