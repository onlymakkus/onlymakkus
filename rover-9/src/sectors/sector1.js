// Sektor 1: Der stille Mond. Drei Relais, eine geborstene Kuppel und der erste Leuchtturm.
import { dist } from '../world.js';
import { say } from '../story.js';

const NEED = 3, MOSS_NEEDED = 5; // Orbs je Relais, Moos für das Beet
const relay = (game, i) => game.flag(`relay${i}`) > 0;
const orbs = (game, i) => def.items.filter((o) => o.relay === i && game.has(o.id)).length;
const moss = (game) => def.items.filter((o) => o.kind === 'moss' && game.has(o.id)).length;
const power = (game) => [0, 1, 2].filter((i) => relay(game, i)).length;
const ready = (game, i) => (i === 2 ? game.flag('boss1') > 0 : orbs(game, i) >= NEED);
const at = (kind, list, more) => list.map(([x, y, extra], i) => ({ id: `${kind}${i}`, kind, x, y, ...more, ...extra }));

const T = {
  intro: say('nimbus',
    'Oh! Räder! Du bist wach! Willkommen auf dem Mond, ROVER-9. Heute: dunkel. Morgen: vermutlich auch dunkel.',
    'Unser Leuchtturm ist ausgefallen. Ohne ihn findet kein Schiff mehr her, und die Erde hört nur Rauschen.',
    'Drei Energie-Relais müssen wieder laufen: eins im Kristallwald im Westen, eins auf dem Schrottplatz im Osten, eins in der Alten Kuppel im Norden.',
    'Die ersten beiden brauchen je drei Energie-Orbs. Die schweben dort in der Gegend herum. Zur Kuppel kommst du erst, wenn beide Relais laufen.',
    'Ach, und falls du einen Kaffeebecher siehst: Das ist meiner. Ich trinke nichts, aber er hört mir so gut zu. Zuletzt war ich südlich vom Schrottplatz.'),
  nimbusWait: [
    say('nimbus', 'Aktuelle Vorhersage: Sternenstaub mit Aussicht auf Schleim. Zieh dich warm an.'),
    say('nimbus', 'Auf der Landeplattform lädt dein Akku von allein. Das ist kein Trick, das ist Gastfreundschaft.'),
    say('nimbus', 'Gegner tragen kaum Schrott bei sich. In den Ecken stehen aber alte Truhen. Ich habe gezählt. Ich habe viel Zeit.'),
    say('nimbus', 'Moosbert im Kristallwald hütet einen alten Blaster. Er benutzt ihn als Rankhilfe.'),
  ],
  mug: say('rover', 'Ein Becher mit der Aufschrift „Bester Wetterfrosch der Galaxis“. Leicht angestaubt, innerlich stabil. Nimbus wird sich freuen.'),
  mugBack: say('nimbus',
    'MEIN BECHER! Du hast ihn gefunden! Er hat bestimmt viel erlebt. Er erzählt es mir später.',
    'Hier, meine Schrottsammlung. Ich habe sie für einen besonderen Moment aufgehoben, und das ist er.'),
  gate: say('nimbus', 'Zwei Relais laufen! Die Barriere im Norden ist aus. In der Kuppel wohnt noch der alte Wächter. Er ist groß. Und schusselig. Aber vor allem groß.'),
  nimbusLate: say('nimbus', 'Alle drei Relais! Ich habe Gänsehaut, und ich habe nicht mal Haut. Geh zum Leuchtturm und leg den Schalter um!'),
  nimbusDone: say('nimbus', 'Wetterbericht: hell. Ich habe das noch nie sagen dürfen. Hell!', 'Und da oben blinkt noch etwas zurück. Nimm das Schiff, ich passe hier auf. Mein Becher winkt dir.'),
  nimbusEnd: say('nimbus', 'Vier Lichter am Himmel. Vorhersage für die nächsten hundert Jahre: Besuch.'),

  garden: (bed) => say('moosbert',
    'Psst. Nicht so laut rollen, die Pilze schlafen. Ich bin Moosbert. Ich gärtnere hier seit 212 Jahren.',
    `${bed ? 'Du hast die Schleime aus meinem Beet geworfen, das habe ich gesehen. Danke! Nur mein' : 'Leider sitzen drei Schleime in meinem Beet, und mein'} Sternenmoos ist im ganzen Wald verstreut. ${MOSS_NEEDED} Büschel würden reichen.`,
    `${bed ? 'Bringst du mir' : 'Machst du das Beet frei und bringst mir'} das Moos? Dann bekommst du meinen alten EMP-Blaster. Den brauche ich nicht mehr, die Bohnen klettern inzwischen von allein.`),
  gardenWait: (bed, n) => say('moosbert', [
    bed ? 'Das Beet ist frei, herrlich! Es atmet wieder.' : 'Die Schleime hüpfen immer noch auf meinen Setzlingen herum.',
    n >= MOSS_NEEDED ? 'Und Moos hast du genug.' : `Sternenmoos: ${n} von ${MOSS_NEEDED}. Es leuchtet grünlich, kaum zu übersehen.`,
  ].join(' ')),
  gardenDone: say('moosbert',
    'Schau nur, wie es leuchtet. Das Moos summt sogar ein bisschen. Hörst du das? Nein? Du musst langsamer hinhören.',
    'Danke, kleiner Roller. Hier, der EMP-Blaster. Er knackt Schilde doppelt so schnell. Und bitte nicht auf Pilze zielen.'),
  gardenAfter: say('moosbert', 'Heute ist ein Pilz zwei Millimeter gewachsen. Ich bin noch ganz aufgeregt.'),

  piep: say('piep',
    'Piep, piep, oh Schreck! Ich will hier weg!',
    'Zwei Käfer mit Blitz, das ist kein Witz! Sie blinken erst rot, dann wird es verdammt flott.',
    'Vertreibst du die zwei, dann bin ich frei!'),
  piepWait: say('piep', 'Die Käfer sind da, mir viel zu nah! Weich seitlich aus, dann geht ihnen die Puste aus!'),
  piepFree: say('piep',
    'Hurra, hurra, die Luft ist klar! Ich komme mit, auf Schritt und Tritt!',
    'Mein kleines Geschütz ist noch zu nichts nütz. Mir fehlt das Zielmodul, sonst wär das ziemlich cool!'),

  bossDone: say('bollo',
    'AUA. Oh. Oh, hallo. Du bist ja vom Wartungsteam. Das steht auf deinem Rücken. In sehr großer Schrift.',
    'Ich bewache das Relais seit dem Stromausfall. Mir hat niemand gesagt, dass ich aufhören darf.',
    'Darf ich aufhören? … Danke. Das Relais gehört dir. Ich setze mich kurz hin.'),

  relayNeed: (n) => say('rover', `Relais ohne Energie. Es fehlen noch ${n} ${n === 1 ? 'Energie-Orb' : 'Energie-Orbs'} aus dieser Gegend.`),
  relayGuard: say('rover', 'Das Relais ist verriegelt. Der Wächter hält die Leitung besetzt.'),
};

const def = {
  id: 1, name: 'Der stille Mond', short: 'Mond', w: 3200, h: 2200, level: 1, seed: 909,
  teaser: 'Obsidian, Pilzlicht und ein Leuchtturm, der seit Jahren schweigt.',
  look: { style: 'moon', void: '#12131f', wall: ['#3b4060', '#8088b4', '#23263c', '#41476a', '#141624'], rock: ['#10111c', '#3d4262'], weather: 'dust', sky: null },
  zones: {
    pad: { name: 'Landeplattform', x: 1590, y: 1420, rx: 560, ry: 460, ambient: [104, 104, 146], tint: '#7a7488', accent: '#ffb454' },
    forest: { name: 'Kristallwald', x: 600, y: 1150, rx: 600, ry: 720, ambient: [54, 88, 128], tint: '#4a7284', accent: '#72e0ff' },
    scrap: { name: 'Schrottplatz', x: 2620, y: 1150, rx: 600, ry: 720, ambient: [108, 88, 110], tint: '#86705f', accent: '#ff8a5c' },
    dome: { name: 'Alte Kuppel', x: 1620, y: 430, rx: 520, ry: 420, ambient: [98, 84, 146], tint: '#66608c', accent: '#b89bff' },
  },
  blobs: [
    [1600, 1560, 430, 290], [1580, 1130, 300, 200], // Landeplattform, Leuchtturm
    [620, 1250, 470, 400], [480, 790, 310, 230], [700, 1810, 250, 160], // Kristallwald
    [2600, 1250, 460, 390], [2760, 790, 300, 230], [2480, 1820, 260, 160], // Schrottplatz
    [1600, 420, 410, 290], // Alte Kuppel
    [1600, 2040, 200, 90], [950, 480, 130, 100], [2320, 480, 130, 100], [2990, 1690, 120, 100], // Verstecke
  ],
  lanes: [
    [1250, 1580, 980, 1400, 74], [1950, 1580, 2240, 1420, 74], [1720, 1040, 1660, 620, 74],
    [630, 1560, 690, 1760, 62], [2560, 1560, 2500, 1760, 62], [560, 1000, 500, 880, 90], [2690, 1000, 2740, 880, 90],
    [1590, 1820, 1600, 1980, 58], [700, 700, 900, 520, 56], [2580, 700, 2370, 530, 56], [2840, 1500, 2960, 1640, 56],
  ],
  pad: [1600, 1610, 214, 136], spawn: { x: 1600, y: 1650 }, ship: { x: 1810, y: 1500 }, bench: { x: 1360, y: 1500 }, tower: { x: 1450, y: 1090 },
  people: [{ id: 'nimbus', x: 1490, y: 1560, r: 15 }, { id: 'moosbert', x: 560, y: 1190, r: 16 }, { id: 'piep', x: 2700, y: 1290, r: 9 }],
  boss: { kind: 'bollo', x: 1600, y: 420, wake: 250, leave: 345, rest: { x: 1730, y: 330 } },
  gates: [{ id: 'kuppel', x: 1689, y: 820, half: 92, lamps: ['relay0', 'relay1'], open: (g) => relay(g, 0) && relay(g, 1) }],
  machines: [
    { id: 'relay0', kind: 'relay', i: 0, x: 440, y: 735, r: 22, zone: 'forest' }, { id: 'relay1', kind: 'relay', i: 1, x: 2800, y: 735, r: 22, zone: 'scrap' },
    { id: 'relay2', kind: 'relay', i: 2, x: 1600, y: 262, r: 22, zone: 'dome' },
  ],
  items: [
    ...at('orb', [[250, 1330, { relay: 0 }], [780, 1820, { relay: 0 }], [950, 1090, { relay: 0 }], [2960, 1340, { relay: 1 }], [2360, 1030, { relay: 1 }], [2600, 1840, { relay: 1 }]]),
    ...at('moss', [[380, 1130], [830, 1430], [510, 1500], [300, 880], [585, 735], [600, 1810], [880, 1260]]),
    { id: 'mug', kind: 'mug', x: 2380, y: 1830 },
  ],
  caches: [{ id: 'k1sued', x: 1690, y: 2035, scrap: 20 }, { id: 'k1west', x: 915, y: 455, scrap: 18 }, { id: 'k1nord', x: 2300, y: 455, scrap: 18 }, { id: 'k1ost', x: 3020, y: 1700, scrap: 22 }],
  logs: [{ id: 'mond1', x: 1500, y: 2045 }, { id: 'mond2', x: 2660, y: 640 }, { id: 'mond3', x: 1420, y: 300 }],
  scans: [
    { id: 'kristall', x: 290, y: 1190, text: 'Scan: Kristall, 40.000 Jahre alt. Summt in a-Moll. Jemand hat „Moosbert war hier“ danebengeschrieben, in sehr ordentlicher Schrift.' },
    { id: 'rover8', t: 'rover8', x: 690, y: 1880, text: 'Scan: ROVER-8. Status: Ruhestand. Letzter Eintrag: „Schöner Platz. Gute Pilze. Sagt dem Neuen, er soll das Licht anlassen.“' },
    { id: 'satellit', x: 2930, y: 1010, text: 'Scan: Wettersatellit Cumulus 3. Abgestürzt wegen schlechten Wetters. Nimbus spricht nicht gern darüber.' },
    { id: 'kiste', x: 2690, y: 1870, text: 'Scan: Frachtkiste, Inhalt: 1 Discokugel, 400 Ersatzschrauben, 0 Anleitungen. Klassische Lieferung.' },
    { id: 'kuppel', x: 1310, y: 470, text: 'Scan: Kuppelplan. „Bitte nicht rennen, bitte nicht dashen, Bollo hat gewischt.“' },
    { id: 'tafel', x: 1770, y: 1190, text: 'Scan: Gedenktafel. „Leuchtturm Mond-Süd. Wer unser Licht sieht, ist nie zu weit weg.“' },
  ],
  spawns: [
    ['slime', 1070, 1450], ['slime', 420, 1370], ['slime', 830, 1080], ['slime', 330, 1010], ['slime', 560, 850], ['slime', 700, 1780], ['slime', 480, 1420],
    ['slime', 650, 1290, 'bed'], ['slime', 770, 1230, 'bed'], ['slime', 710, 1170, 'bed'], ['zapper', 640, 780],
    ['zapper', 2440, 1230], ['zapper', 2870, 1120], ['zapper', 2650, 830], ['zapper', 2620, 1360, 'piep'], ['zapper', 2790, 1230, 'piep'],
    ['cleaner', 2560, 1080], ['cleaner', 2890, 1420], ['cleaner', 2860, 880], ['cleaner', 2490, 1810], ['slime', 2330, 1380], ['slime', 1700, 700],
  ].map(([kind, x, y, tag]) => ({ kind, x, y, tag })),
  crates: [
    [2430, 1420], [2470, 1450], [2740, 1480], [2990, 1200], [2960, 1230], [2540, 950], [2620, 700], [2900, 690], [2330, 1160],
    [2400, 1870], [2580, 1760], [1950, 1640], [1300, 1645], [1332, 1660], [820, 1860], [1840, 1100],
  ].map(([x, y]) => ({ x, y })),
  props: [
    ['bed', 700, 1240], ['arches', 1600, 190], ...[[1300, 330], [1900, 330], [1330, 590], [1870, 590]].map((p) => ['pillar', ...p]),
    ...[
      [1450, 1690], [1750, 1690], [1420, 1600], [1700, 1400], [1290, 1530], [1930, 1530], [1560, 1330], [1660, 1060], [1330, 1160],
      [1130, 1560], [990, 1330], [2110, 1548], [2260, 1350], [1748, 890], [1626, 712], [560, 1610], [2620, 1610], [620, 1130], [2640, 1230],
    ].map((p) => ['lantern', ...p]),
  ],
  scatter: [
    ['forest', 'crystal', 26, 46, 80], ['forest', 'mushroom', 30, 50], ['forest', 'shrooms', 30, 34], ['forest', 'shard', 34, 26], ['forest', 'rock', 8, 40, 60],
    ['scrap', 'dish', 7, 74, 150], ['scrap', 'plates', 11, 56], ['scrap', 'coil', 9, 50], ['scrap', 'barrel', 16, 34], ['scrap', 'antenna', 7, 60], ['scrap', 'post', 10, 60], ['scrap', 'rock', 10, 40, 60],
    ['pad', 'rock', 16, 46, 60], ['pad', 'barrel', 4, 50, 90], ['dome', 'rock', 12, 46, 60], ['dome', 'shard', 10, 50, 90],
    ...['pad', 'forest', 'scrap', 'dome'].map((z) => [z, 'pebble', 40, 16]),
  ],

  folk: (g) => def.people.filter((n) => n.id !== 'piep' || g.flag('piep') < 2),
  gone: (g, s) => (s.tag === 'bed' && g.flag('bed')) || (s.tag === 'piep' && g.flag('piep') === 2),
  mark: (g, id) => ({
    nimbus: !g.flag('intro') ? '!' : g.flag('mug') === 2 ? '?' : '',
    moosbert: !g.flag('garden') ? '!' : g.flag('garden') === 1 && g.flag('bed') && moss(g) >= MOSS_NEEDED ? '?' : '',
    piep: g.flag('piep') < 2 ? '!' : '',
  })[id],
  status: (g) => ({ text: 'Relais', on: [0, 1, 2].map((i) => relay(g, i)) }),
  on: (g, m) => relay(g, m.i),
  label: (g, m) => (relay(g, m.i) ? null : ready(g, m.i) ? 'Reparieren' : 'Relais'),
  use(g, m) {
    if (m.i === 2 && !g.flag('boss1')) return g.say(T.relayGuard);
    if (!ready(g, m.i)) return g.say(T.relayNeed(NEED - orbs(g, m.i)));
    g.repair(m, () => {
      g.pay(10, `${def.zones[m.zone].name}: Relais läuft wieder.`);
      if (power(g) === 3) g.note('Alle Relais laufen. Starte den Leuchtturm!');
      else if (relay(g, 0) && relay(g, 1)) {
        g.note('Die Barriere zur Alten Kuppel ist aus.');
        // Wer den Garten auslässt, bekommt den Blaster spätestens hier.
        if (!g.save.tools.emp) { g.unlock('emp'); g.note('Im Relais lag ein EMP-Blaster.'); }
      }
    });
  },
  talk: {
    nimbus(g) {
      if (!g.flag('intro')) return g.say(T.intro, () => { g.set('intro'); if (!g.flag('mug')) g.set('mug', 1); g.note('Neue Aufgabe: Energie-Relais reparieren'); g.keep(); });
      if (g.flag('mug') === 2) return g.say(T.mugBack, () => { g.set('mug', 3); g.reward(20); });
      if (g.flag('lit4')) return g.say(T.nimbusEnd);
      if (g.flag('lit1')) return g.say(T.nimbusDone);
      if (power(g) === 3) return g.say(T.nimbusLate);
      if (relay(g, 0) && relay(g, 1)) return g.say(T.gate);
      g.say(T.nimbusWait[g.hintNo++ % T.nimbusWait.length]);
    },
    moosbert(g) {
      const bed = g.flag('bed') > 0, n = moss(g);
      if (!g.flag('garden')) return g.say(T.garden(bed), () => { g.set('garden', 1); g.note('Neue Aufgabe: Moosberts Beet'); g.keep(); });
      if (g.flag('garden') === 2) return g.say(T.gardenAfter);
      if (!bed || n < MOSS_NEEDED) return g.say(T.gardenWait(bed, n));
      g.say(T.gardenDone, () => { g.set('garden', 2); g.reward(25); g.unlock('emp'); });
    },
    piep(g) {
      if (g.left('piep')) return g.say(g.flag('piep') ? T.piepWait : T.piep, () => { g.set('piep', 1); g.keep(); });
      g.say(T.piepFree, () => { g.set('piep', 2); g.join(def.people[2]); g.reward(20); g.note('Piep begleitet dich jetzt'); g.arm(); });
    },
    bollo: (g) => g.say(say('bollo', 'Ich habe meine Liste gefunden. Da steht nur „Bollo“ drauf. Ich durfte die ganze Zeit rein.')),
  },
  bossTalk: {
    intro: say('bollo', 'HALT. HIER KUPPEL-WÄCHTER BOLLO. ZUTRITT NUR MIT … MOMENT. WO IST MEINE LISTE.', 'EGAL. DU STEHST NICHT DRAUF. GLAUBE ICH. SCHILD AN!'),
    done: T.bossDone,
  },
  bossReward: (g) => g.pay(40, 'Bollo teilt seine Ersatzteile.'),
  onItem(g, o) {
    if (o.kind === 'orb') { const n = orbs(g, o.relay); g.note(n < NEED ? `Energie-Orb ${n} von ${NEED}` : 'Alle Orbs gefunden. Ab zum Relais!'); } else if (o.kind === 'moss') {
      g.note(g.flag('garden') === 2 ? 'Sternenmoos. Riecht nach Zuhause.' : `Sternenmoos ${Math.min(moss(g), MOSS_NEEDED)} von ${MOSS_NEEDED}`);
    } else { g.set('mug', 2); g.say(T.mug); }
  },
  onFell(g, e) {
    if (e.tag === 'bed' && !g.left('bed')) { g.set('bed'); g.note('Moosberts Beet ist schleimfrei.'); g.keep(); }
    if (e.tag === 'piep' && !g.left('piep')) g.note('Die Käfer sind weg. Piep wartet auf dich.');
  },
  goals(g) {
    const p = g.player, side = [], [r0, r1, r2] = def.machines;
    if (g.flag('mug') === 1) side.push('Nimbus’ Kaffeebecher finden');
    if (g.flag('mug') === 2) side.push('Kaffeebecher zu Nimbus bringen');
    if (g.flag('garden') === 1) side.push(g.flag('bed') && moss(g) >= MOSS_NEEDED ? 'Zurück zu Moosbert' : `Beet ${g.flag('bed') ? 'frei' : 'freiräumen'}, Sternenmoos ${Math.min(moss(g), MOSS_NEEDED)}/${MOSS_NEEDED}`);
    if (g.flag('piep') === 1) side.push('Piep vor den Käfern retten');
    if (!g.flag('intro')) return { main: 'Sprich mit Nimbus auf der Landeplattform', to: def.people[0], side };
    if (power(g) === 3) return { main: 'Starte den Leuchtturm', to: def.tower, side };
    if (relay(g, 0) && relay(g, 1)) {
      const won = g.flag('boss1');
      return { main: won ? 'Repariere das Relais in der Alten Kuppel' : 'Finde das letzte Relais in der Alten Kuppel', to: p.y > 900 ? def.gates[0] : won ? r2 : g.boss.calm ? def.boss : null, side };
    }
    const m = [r0, r1].filter((o) => !relay(g, o.i)).sort((a, b) => dist(a, p) - dist(b, p))[0], n = orbs(g, m.i), where = def.zones[m.zone].name;
    if (n >= NEED) return { main: `${where}: Bring die Orbs zum Relais`, to: m, side };
    return { main: `${where}: Energie-Orbs ${n}/${NEED}`, to: def.items.filter((o) => o.relay === m.i && !g.has(o.id)).sort((a, b) => dist(a, p) - dist(b, p))[0], side };
  },
  light: {
    ready: (g) => power(g) === 3,
    wait: (g) => say('rover', power(g) ? `Tief im Sockel summt etwas. ${power(g)} von 3 Relais liefern wieder Strom.` : 'Der Leuchtturm. Dunkel, kalt und ein bisschen beleidigt. Er braucht drei laufende Relais.'),
    after: say('rover', 'Der Leuchtturm läuft rund. Wartungsnotiz: Bitte nie wieder ausschalten.'),
    pay: 30, length: 12,
    lines: [[3.2, 'Relais eins, zwei und drei: verbunden.'], [5.6, 'Hier Leuchtturm Mond-Süd. Wir sind wieder da.'], [8.6, 'Rauschen … dann blinkt etwas zurück. Nicht von der Erde. Aus dem Eis.']],
    places: [[1540, 1175], { nimbus: [1480, 1205], moosbert: [1625, 1160], piep: [1580, 1215] }, [1700, 1130]],
  },
};
export default def;
