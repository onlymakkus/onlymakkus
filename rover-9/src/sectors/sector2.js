// Sektor 2: Kryo-Spalte. Spiegel, Eis und ein Archiv, das niemand mehr besucht.
import { dist } from '../world.js';
import { say } from '../story.js';

const ORDER = ['mond', 'stern', 'sonne'];
const step = (g) => g.flag('nodes'); // so viele Knoten stimmen schon
const lens = (g) => def.items.filter((o) => o.kind === 'lens' && g.has(o.id)).length;
const cores = (g) => def.items.filter((o) => o.kind === 'core' && g.has(o.id)).length;

const T = {
  hello: say('index',
    'Pssst. Archiv. Bitte leise frieren. Ich bin Index und sortiere hier alles, was die Crew zurückgelassen hat.',
    'Das große Tor zum Leuchtfeuer öffnet nur mit Licht: drei Spiegelknoten, in der richtigen Reihenfolge. Erst der Mond, dann der Stern, zuletzt die Sonne. Wie ein Tag, nur rückwärts und mit mehr Schnee.',
    'Zwei der Spiegel fehlen. Einer rutschte in den Gletscher, einer liegt bei meinen oberen Regalen.',
    'Und dann ist da noch etwas Persönliches. Drei meiner Datenkerne sind eingefroren: Gedichte, Rezepte und ein Geburtstagslied. Klopf das Eis ab, dann bekommst du meine Frost-Granate. Ich kühle damit nur Limonade.'),
  wait: (n) => say('index', n ? `${n} von 3 Datenkernen sind wieder da. Ich habe schon mal Platz im Regal gemacht. Alphabetisch. Und nach Gefühl.` : 'Die Datenkerne stecken in Eisblöcken: einer hier im Archiv, einer in der Höhle südlich davon, einer drüben im Gletscher. Der Licht-Puls knackt sie.'),
  done: say('index',
    'Gedichte, Rezepte, Geburtstagslied. Alles da! Das Rezept ist für Eiscreme. Natürlich ist es für Eiscreme.',
    'Versprochen ist versprochen: die Frost-Granate. Wer sie abbekommt, bewegt sich wie ich an einem Montag.'),
  after: say('index', 'Ich lese gerade die Gedichte. In einem kommt ein kleiner Roboter vor. Er hat eine Lampe. Komisch, oder?'),
  empty: say('rover', 'Halterung leer. Hier fehlt ein Spiegel. In den Seitenspalten blitzt etwas.'),
  wrong: say('rover', 'Die Spiegel klappen zurück. Falsche Reihenfolge. Auf dem Tor steht: „Erst geht der Mond auf, dann der Stern. Zuletzt kommt die Sonne.“'),
};
const def = {
  id: 2, name: 'Kryo-Spalte', short: 'Eis', w: 3000, h: 2400, level: 1.4, seed: 2207,
  teaser: 'Gletscher aus schwarzem Glas unter tanzendem Polarlicht. Vorsicht, glatt.',
  look: { style: 'ice', void: '#081321', wall: ['#2c5a7c', '#a6e4ff', '#143049', '#3f7fa6', '#0a1a2b'], rock: ['#071020', '#2d5c80'], weather: 'snow', sky: 'aurora' },
  zones: {
    dock: { name: 'Eishafen', x: 1500, y: 2050, rx: 620, ry: 340, ambient: [82, 108, 150], tint: '#6f8fa8', accent: '#9fe4ff' },
    mirror: { name: 'Spiegelhalle', x: 1500, y: 1330, rx: 460, ry: 420, ambient: [64, 104, 156], tint: '#5c8fb4', accent: '#7fd8ff' },
    glacier: { name: 'Schwarzer Gletscher', x: 560, y: 1200, rx: 540, ry: 720, ambient: [48, 82, 138], tint: '#476d92', accent: '#6fb8ff' },
    archive: { name: 'Eisarchiv', x: 2440, y: 1200, rx: 540, ry: 720, ambient: [62, 100, 128], tint: '#5a8892', accent: '#5df2d0' },
    heart: { name: 'Kryo-Herz', x: 1500, y: 430, rx: 560, ry: 400, ambient: [74, 88, 160], tint: '#6078aa', accent: '#b0c4ff' },
  },
  blobs: [
    [1500, 2060, 380, 210], [1500, 1350, 380, 280], [600, 1350, 400, 360], [470, 800, 250, 190], [2420, 1350, 400, 340], [2560, 810, 250, 190], [1500, 430, 430, 290],
    [640, 2010, 210, 140], [2390, 2010, 210, 140], [830, 400, 130, 110], [2170, 400, 130, 110],
  ],
  lanes: [
    [1500, 1890, 1500, 1600, 80], [1150, 1350, 960, 1350, 74], [1850, 1350, 2060, 1350, 74], [560, 1030, 500, 940, 90], [2460, 1040, 2530, 950, 90],
    [620, 1680, 640, 1890, 62], [2410, 1660, 2390, 1890, 62], [1150, 2060, 830, 2010, 62], [1850, 2060, 2200, 2010, 62], [1500, 1090, 1500, 690, 78],
    [600, 660, 770, 480, 56], [2430, 660, 2230, 480, 56],
  ],
  ice: [[1500, 1370, 330, 235], [600, 1400, 250, 200], [470, 790, 170, 120], [1500, 470, 330, 200]],
  pad: [1500, 2080, 190, 112], spawn: { x: 1500, y: 2110 }, ship: { x: 1720, y: 1985 }, bench: { x: 1270, y: 1985 }, tower: { x: 1500, y: 240 },
  people: [{ id: 'index', x: 2420, y: 1290, r: 16 }],
  boss: { kind: 'kryo', x: 1500, y: 470, wake: 230, leave: 345, rest: { x: 1690, y: 330 } },
  gates: [{ id: 'eistor', x: 1500, y: 900, half: 98, lamps: ['nodes'], open: (g) => step(g) >= 3 }],
  machines: [
    { id: 'mond', kind: 'node', v: 0, x: 1270, y: 1420, r: 17 }, { id: 'sonne', kind: 'node', v: 2, x: 1590, y: 1185, r: 17 }, { id: 'stern', kind: 'node', v: 1, x: 1730, y: 1420, r: 17 },
  ],
  items: [
    { id: 'lens0', kind: 'lens', x: 420, y: 740 }, { id: 'lens1', kind: 'lens', x: 2620, y: 750 },
    { id: 'core0', kind: 'core', x: 2640, y: 1480, shell: 2 }, { id: 'core1', kind: 'core', x: 2450, y: 2050, shell: 2 }, { id: 'core2', kind: 'core', x: 380, y: 1480, shell: 2 },
    { id: 'module', kind: 'module', x: 800, y: 375 },
  ],
  caches: [{ id: 'k2kryo', x: 2140, y: 370, scrap: 15, part: 'kryo' }, { id: 'k2west', x: 570, y: 2030, scrap: 22 }, { id: 'k2ost', x: 2330, y: 1960, scrap: 20 }, { id: 'k2gletscher', x: 300, y: 1230, scrap: 18 }],
  logs: [{ id: 'eis1', x: 720, y: 1960 }, { id: 'eis2', x: 2700, y: 880 }, { id: 'eis3', x: 330, y: 880 }],
  scans: [
    { id: 'tor', x: 1380, y: 1130, text: 'Torinschrift: „Erst geht der Mond auf, dann der Stern. Zuletzt kommt die Sonne.“ Darunter klein: „Bitte Füße abtreten.“' },
    { id: 'schneemann', x: 1220, y: 2130, text: 'Scan: Schneemann. Nase: Sicherungsbolzen. Hut: Radkappe. Stimmung: ausgezeichnet, seit 40 Jahren.' },
    { id: 'regal', x: 2230, y: 1480, text: 'Scan: Regal 7, Abteilung „Dinge, die wir vermissen“. Inhalt: Regen, Pfannkuchen, Hundebellen.' },
  ],
  spawns: [
    ['frost', 1380, 1300], ['frost', 1640, 1480], ['frost', 480, 1240], ['frost', 760, 1480], ['frost', 560, 760], ['frost', 2560, 1240], ['frost', 2300, 1430], ['frost', 2480, 860], ['frost', 1500, 1000],
    ['slime', 420, 1560], ['slime', 700, 1220], ['slime', 640, 1960], ['slime', 860, 1360], ['slime', 1100, 2060], ['slime', 2430, 1960], ['slime', 1930, 2050], ['slime', 2650, 1330],
    ['zapper', 2580, 1560], ['zapper', 540, 880], ['zapper', 2540, 720],
  ].map(([kind, x, y, tag]) => ({ kind, x, y, tag, color: kind === 'slime' ? 'ice' : undefined })),
  crates: [[1330, 2170], [1360, 2190], [1790, 2130], [930, 1450], [260, 1360], [560, 700], [2760, 1390], [2740, 1420], [2650, 680], [2250, 1200], [2480, 2090], [560, 1950]].map(([x, y]) => ({ x, y })),
  props: [
    ['snowman', 1190, 2090], ...[[2290, 1210], [2360, 1180], [2500, 1180], [2570, 1210]].map((p) => ['shelf', ...p]),
    ...[[1360, 2020], [1640, 2170], [1420, 1890], [1585, 1700], [1410, 1590], [1400, 1040], [1600, 980], [1405, 760], [1050, 1270], [1960, 1270], [1000, 2100], [2020, 1970], [560, 1760], [2470, 1780], [2330, 1330], [2520, 1330]].map((p) => ['lantern', ...p]),
  ],
  scatter: [
    ['glacier', 'glacier', 17, 54, 130], ['glacier', 'icicle', 20, 44], ['archive', 'shelf', 9, 60, 120], ['archive', 'icicle', 14, 46], ['archive', 'glacier', 8, 54, 80],
    ['dock', 'glacier', 9, 54, 70], ['dock', 'icicle', 8, 44, 90], ['mirror', 'icicle', 10, 50, 70], ['heart', 'glacier', 9, 54, 60], ['heart', 'icicle', 8, 44, 60],
    ...['dock', 'mirror', 'glacier', 'archive', 'heart'].flatMap((z) => [[z, 'snow', 20, 40], [z, 'pebble', 18, 18]]),
  ],

  folk: () => def.people,
  gone: () => false,
  mark: (g) => (!g.flag('index') ? '!' : g.flag('index') === 1 && cores(g) === 3 ? '?' : ''),
  status: (g) => ({ text: 'Spiegelknoten', on: ORDER.map((_, i) => i < step(g)) }),
  on: (g, m) => ORDER.indexOf(m.id) < step(g),
  label: (g, m) => (def.on(g, m) ? null : 'Ausrichten'),
  use(g, m) {
    // Die Sonne hat ihren Spiegel noch, Mond und Stern bekommen die gefundenen.
    if (m.id !== 'sonne' && lens(g) < 2) return g.say(T.empty);
    if (ORDER[step(g)] !== m.id) { g.set('nodes', 0); g.emit('sound', 'shield'); g.keep(); return g.say(T.wrong); }
    g.set('nodes', step(g) + 1);
    g.emit('sound', 'node');
    g.emit('ring', { x: m.x, y: m.y - 30, color: 'ice', r: 120 });
    if (step(g) < 3) { g.note(`Knoten ${step(g)} von 3 leuchtet`); g.keep(); return; }
    g.emit('shake', 6);
    g.emit('sound', 'gate');
    g.pay(25, 'Das Eistor öffnet sich.');
  },
  talk: {
    index(g) {
      if (!g.flag('index')) return g.say(T.hello, () => { g.set('index', 1); g.note('Neue Aufgabe: drei gefrorene Datenkerne'); g.keep(); });
      if (g.flag('index') === 2) return g.say(T.after);
      if (cores(g) < 3) return g.say(T.wait(cores(g)));
      g.say(T.done, () => { g.set('index', 2); g.reward(35); g.unlock('frost'); });
    },
    kryo: (g) => g.say(say('kryo', 'Ich dachte, Schweigen wäre Sicherheit. Dabei war mir nur kalt.')),
  },
  bossTalk: {
    intro: say('kryo', 'HALT. NIEMAND WECKT DAS LICHT. DER HÜTER HAT ES VERBOTEN.', 'WER WARTET, SPART STROM. WER LEUCHTET, WIRD … KALT GESTELLT.'),
    done: say('kryo', 'Warm … warum ist mir warm? Ach. Du hast mich angestupst. Sehr oft. Mit viel Nachdruck.', 'Der Signal-Hüter hat uns alle schlafen gelegt. Er hat Angst, dass die Energie nicht reicht. Zünde das Leuchtfeuer an. Vielleicht irrt er sich ja.'),
  },
  bossReward(g) { g.give('kryo'); g.pay(60, 'Der Wächter überlässt dir seinen Kern.'); if (!g.save.tools.frost) g.unlock('frost'); },
  onItem(g, o) {
    if (o.kind === 'lens') g.note(lens(g) < 2 ? 'Spiegel 1 von 2' : 'Beide Spiegel gefunden. Zurück in die Spiegelhalle!');
    else if (o.kind === 'core') g.note(`Datenkern ${cores(g)} von 3`);
    else { g.note('Zielmodul gefunden'); g.arm(); }
  },
  onFell() {},
  goals(g) {
    const p = g.player, side = [];
    if (g.flag('index') === 1) side.push(cores(g) < 3 ? `Gefrorene Datenkerne ${cores(g)}/3` : 'Datenkerne zu Index bringen');
    if (g.has('module') && !g.save.tools.gun) side.push('Piep braucht das Zielmodul');
    if (g.flag('boss2')) return { main: 'Zünde das Leuchtfeuer im Kryo-Herz', to: def.tower, side };
    if (step(g) >= 3) return { main: 'Durch das Eistor zum Leuchtfeuer', to: p.y > 960 ? def.gates[0] : g.boss.calm ? def.boss : null, side };
    if (lens(g) === 2) return { main: `Spiegelknoten in der richtigen Reihenfolge ${step(g)}/3`, to: def.machines.find((m) => m.id === ORDER[step(g)]), side };
    if (!g.flag('index')) return { main: 'Sprich mit dem Archiv-Bot im Eisarchiv', to: def.people[0], side };
    return { main: `Finde die fehlenden Spiegel ${lens(g)}/2`, to: def.items.filter((o) => o.kind === 'lens' && !g.has(o.id)).sort((a, b) => dist(a, p) - dist(b, p))[0], side };
  },
  light: {
    ready: (g) => g.flag('boss2') > 0,
    wait: () => say('rover', 'Das Leuchtfeuer ist zugefroren. Solange der Wächter kämpft, komme ich nicht an den Schalter.'),
    after: say('rover', 'Das Eis-Leuchtfeuer brennt. Es knistert wie ein Kamin.'),
    pay: 40, length: 9,
    lines: [[2.6, 'Hier Leuchtfeuer Kryo-Spalte. Es wird heller. Und ein bisschen wärmer.'], [5.8, 'Weit draußen antwortet ein rotes Glimmen: die Rost-Schmiede.']],
    places: [[1430, 345], { index: [1580, 340] }, [1690, 340]],
  },
};
export default def;
