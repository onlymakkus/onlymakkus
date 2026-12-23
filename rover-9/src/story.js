// Figuren, Daten-Logs und Texte, die nicht zu einem einzelnen Sektor gehören.
export const CAST = {
  nimbus: { name: 'Nimbus', role: 'Wetter-Bot', pitch: 560 },
  moosbert: { name: 'Moosbert', role: 'Gärtner-Droid', pitch: 300 },
  piep: { name: 'Piep', role: 'Mini-Drohne', pitch: 980 },
  bollo: { name: 'Bollo', role: 'Kuppel-Wächter', pitch: 150 },
  index: { name: 'Index', role: 'Archiv-Bot', pitch: 640 },
  kryo: { name: 'Kryo-Wächter', role: 'Hüter der Spalte', pitch: 240 },
  esse: { name: 'Esse', role: 'Schmiede-Unit', pitch: 210 },
  koloss: { name: 'Schmiede-Koloss', role: 'Schichtleiter', pitch: 110 },
  hueter: { name: 'Signal-Hüter', role: 'Stationskern', pitch: 180 },
  rover: { name: 'ROVER-9', role: 'Wartungsnotiz', pitch: 700 },
  log: { name: 'Daten-Log', role: 'Aufzeichnung', pitch: 430 },
};
export const say = (who, ...pages) => ({ who, pages });

/** Reihenfolge ist die Reihenfolge im Kodex */
export const LOGS = {
  mond1: { sector: 1, title: 'Tag 1 ohne Besuch', text: '„Heute ist das letzte Versorgungsschiff gestartet. Die Crew hat gewinkt. Wir haben zurückgewinkt, bis der Akku leer war. Sie sagten: Bis bald!“' },
  mond2: { sector: 1, title: 'Lichtkette', text: '„Es gibt vier Leuchttürme: Mond, Eis, Schmiede, Orbit. Jeder sieht nur den nächsten. Geht einer aus, wird es für alle dahinter dunkel.“' },
  mond3: { sector: 1, title: 'Eintrag, halb gelöscht', text: '„Abschaltung nicht durch Defekt. Befehl kam von oben. Von ganz oben. Absender: SIGNAL-H…“ Der Rest fehlt.' },
  eis1: { sector: 2, title: 'Zimmertemperatur', text: '„Minus 180 Grad. Index beschwert sich, dass die Buchseiten knistern. Wir haben keine Bücher. Er vermisst nur das Geräusch.“' },
  eis2: { sector: 2, title: 'Wer wartet, spart Strom', text: '„Neue Anweisung aus dem Orbit: Alle Bots in Schlafmodus, damit die Energie reicht. Wie lange? Antwort: Bis jemand kommt.“' },
  eis3: { sector: 2, title: 'Brief an die Crew', text: '„Falls ihr das lest: Der Tee steht noch da. Er ist jetzt ein sehr schöner Würfel.“' },
  rost1: { sector: 3, title: 'Schichtplan', text: '„Schicht 14.602. Anwesend: Koloss. Entschuldigt: alle anderen. Stimmung: gut, aber laut.“' },
  rost2: { sector: 3, title: 'Letzte Bestellung', text: '„Auftrag aus dem Orbit: eine Lampe, sehr groß, sehr hell. Verwendungszweck: Falls sie den Weg vergessen haben. Nie abgeholt.“' },
  rost3: { sector: 3, title: 'Gerücht am Hochofen', text: '„Der Hüter hat die Lichter ausgemacht, weil er Angst hatte. Wer leuchtet, wird vielleicht nicht gefunden, sondern vergessen.“' },
  kern1: { sector: 4, title: 'Vierzig Jahre', text: '„Ich habe 14.610 Mal gerufen. Dann habe ich aufgehört zu zählen und angefangen, Strom zu sparen. Für alle Fälle. Für euch.“' },
  kern2: { sector: 4, title: 'Wartungsauftrag 9', text: '„ROVER-1 bis ROVER-8 haben es bis zum Mond geschafft. Ich baue noch einen. Der bekommt eine größere Lampe und ein freundlicheres Gesicht.“' },
};

export const RHYMES = [
  'Es glitzert so schön, lass uns weitergehn!', 'Du bist mein Held im Mondstaubfeld!', 'Ich surre, du rollst, genau wie du sollst!',
  'Kein Schleim ist zu groß, wir legen los!', 'Mein Akku ist voll, das finde ich toll!', 'Such in den Ecken, da kann sich was verstecken!',
  'Ein Schiff, ein Ziel, uns fehlt nicht mehr viel!', 'Kisten im Dunkeln, ich seh sie schon funkeln!',
];
