// Alle Texte: Figuren, Dialoge, Fundstücke und Aufgaben.
import { MOSS_NEEDED } from './world.js';

export const CAST = {
  nimbus: { name: 'Nimbus', role: 'Wetter-Bot', pitch: 560 },
  moosbert: { name: 'Moosbert', role: 'Gärtner-Droid', pitch: 300 },
  piep: { name: 'Piep', role: 'Mini-Drohne', pitch: 980 },
  bollo: { name: 'Bollo', role: 'Kuppel-Wächter', pitch: 150 },
  rover: { name: 'ROVER-9', role: 'Wartungsnotiz', pitch: 700 },
  funk: { name: 'Funkgerät', role: 'Erde', pitch: 430 },
};
const say = (who, ...pages) => ({ who, pages });

export const TALK = {
  intro: say('nimbus',
    'Oh! Räder! Du bist wach! Willkommen auf dem Mond, ROVER-9. Heute: dunkel. Morgen: vermutlich auch dunkel.',
    'Unser Leuchtturm ist ausgefallen. Ohne ihn findet kein Schiff mehr her, und die Erde hört nur Rauschen.',
    'Drei Energie-Relais müssen wieder laufen: eins im Kristallwald im Westen, eins auf dem Schrottplatz im Osten, eins in der Alten Kuppel im Norden.',
    'Die ersten beiden brauchen je drei Energie-Orbs. Die schweben dort in der Gegend herum. Zur Kuppel kommst du erst, wenn beide Relais laufen.',
    'Ach, und falls du einen Kaffeebecher siehst: Das ist meiner. Ich trinke nichts, aber er hört mir so gut zu. Zuletzt war ich südlich vom Schrottplatz.'),
  nimbusWait: [
    say('nimbus', 'Aktuelle Vorhersage: Sternenstaub mit Aussicht auf Schleim. Zieh dich warm an.'),
    say('nimbus', 'Auf der Landeplattform lädt dein Akku von allein. Das ist kein Trick, das ist Gastfreundschaft.'),
    say('nimbus', 'Die Werkbank nimmt Schrottteile. Vorher ist es Müll, nachher ist es Technik.'),
  ],
  mug: say('rover', 'Ein Becher mit der Aufschrift „Bester Wetterfrosch der Galaxis“. Leicht angestaubt, innerlich stabil. Nimbus wird sich freuen.'),
  mugBack: say('nimbus',
    'MEIN BECHER! Du hast ihn gefunden! Er hat bestimmt viel erlebt. Er erzählt es mir später.',
    'Hier, meine Schrottsammlung. Ich habe sie für einen besonderen Moment aufgehoben, und das ist er.'),
  gate: say('nimbus', 'Zwei Relais laufen! Die Barriere im Norden ist aus. In der Kuppel wohnt noch der alte Wächter. Er ist groß. Und schusselig. Aber vor allem groß.'),
  nimbusLate: say('nimbus', 'Alle drei Relais! Ich habe Gänsehaut, und ich habe nicht mal Haut. Geh zum Leuchtturm und leg den Schalter um!'),
  nimbusDone: say('nimbus', 'Wetterbericht: hell. Ich habe das noch nie sagen dürfen. Hell! Mein Becher weint ein bisschen.'),

  garden: (bed) => say('moosbert',
    'Psst. Nicht so laut rollen, die Pilze schlafen. Ich bin Moosbert. Ich gärtnere hier seit 212 Jahren.',
    `${bed ? 'Du hast die Schleime aus meinem Beet geworfen, das habe ich gesehen. Danke! Nur mein' : 'Leider sitzen drei Schleime in meinem Beet, und mein'} Sternenmoos ist im ganzen Wald verstreut. ${MOSS_NEEDED} Büschel würden reichen.`,
    `${bed ? 'Bringst' : 'Machst du das Beet frei und bringst'} ${bed ? 'du mir' : 'mir'} das Moos? Ich habe da noch ein paar sehr gute Schrottteile. Gut gegossen.`),
  gardenWait: (bed, moss) => say('moosbert', [
    bed ? 'Das Beet ist frei, herrlich! Es atmet wieder.' : 'Die Schleime hüpfen immer noch auf meinen Setzlingen herum.',
    moss >= MOSS_NEEDED ? 'Und Moos hast du genug.' : `Sternenmoos: ${moss} von ${MOSS_NEEDED}. Es leuchtet grünlich, kaum zu übersehen.`,
  ].join(' ')),
  gardenDone: say('moosbert',
    'Schau nur, wie es leuchtet. Das Moos summt sogar ein bisschen. Hörst du das? Nein? Du musst langsamer hinhören.',
    'Danke, kleiner Roller. Nimm die Schrottteile. Und komm vorbei, wenn dir die Welt zu schnell wird.'),
  gardenAfter: say('moosbert', 'Heute ist ein Pilz zwei Millimeter gewachsen. Ich bin noch ganz aufgeregt.'),

  piep: say('piep',
    'Piep, piep, oh Schreck! Ich will hier weg!',
    'Zwei Käfer mit Blitz, das ist kein Witz! Sie blinken erst rot, dann wird es verdammt flott.',
    'Vertreibst du die zwei, dann bin ich frei!'),
  piepWait: say('piep', 'Die Käfer sind da, mir viel zu nah! Weich seitlich aus, dann geht ihnen die Puste aus!'),
  piepFree: say('piep',
    'Hurra, hurra, die Luft ist klar!',
    'Ich komme mit, auf Schritt und Tritt! Mein Licht ist klein, doch du bist nie allein.'),

  boss: say('bollo',
    'HALT. HIER KUPPEL-WÄCHTER BOLLO. ZUTRITT NUR MIT … MOMENT. WO IST MEINE LISTE.',
    'EGAL. DU STEHST NICHT DRAUF. GLAUBE ICH. SCHILD AN!'),
  bossDone: say('bollo',
    'AUA. Oh. Oh, hallo. Du bist ja vom Wartungsteam. Das steht auf deinem Rücken. In sehr großer Schrift.',
    'Ich bewache das Relais seit dem Stromausfall. Mir hat niemand gesagt, dass ich aufhören darf.',
    'Darf ich aufhören? … Danke. Das Relais gehört dir. Ich setze mich kurz hin.'),
  bossAfter: say('bollo', 'Ich habe meine Liste gefunden. Da steht nur „Bollo“ drauf. Ich durfte die ganze Zeit rein.'),

  relayNeed: (n) => say('rover', `Relais ohne Energie. Es fehlen noch ${n} ${n === 1 ? 'Energie-Orb' : 'Energie-Orbs'} aus dieser Gegend.`),
  relayGuard: say('rover', 'Das Relais ist verriegelt. Der Wächter hält die Leitung besetzt.'),
  tower: (n) => say('rover', n === 0
    ? 'Der Leuchtturm. Dunkel, kalt und ein bisschen beleidigt. Er braucht drei laufende Relais.'
    : `Tief im Sockel summt etwas. ${n} von 3 Relais liefern wieder Strom.`),
  towerDone: say('rover', 'Der Leuchtturm läuft rund. Wartungsnotiz: Bitte nie wieder ausschalten.'),
  ship: say('rover', 'Bordcomputer: „Guten Abend, ROVER-9. Treibstoff: 2 Prozent. Aussicht: 100 Prozent. Empfehlung: erst mal hierbleiben.“'),
};

export const SCAN_TEXT = {
  kristall: 'Scan: Kristall, 40.000 Jahre alt. Summt in a-Moll. Jemand hat „Moosbert war hier“ danebengeschrieben, in sehr ordentlicher Schrift.',
  rover8: 'Scan: ROVER-8. Status: Ruhestand. Letzter Eintrag: „Schöner Platz. Gute Pilze. Sagt dem Neuen, er soll das Licht anlassen.“',
  satellit: 'Scan: Wettersatellit Cumulus 3. Abgestürzt wegen schlechten Wetters. Nimbus spricht nicht gern darüber.',
  kiste: 'Scan: Frachtkiste, Inhalt: 1 Discokugel, 400 Ersatzschrauben, 0 Anleitungen. Klassische Lieferung.',
  kuppel: 'Scan: Kuppelplan. „Bitte nicht rennen, bitte nicht dashen, Bollo hat gewischt.“',
  tafel: 'Scan: Gedenktafel. „Leuchtturm Mond-Süd. Wer unser Licht sieht, ist nie zu weit weg.“',
};

export const RHYMES = [
  'Es glitzert so schön, lass uns weitergehn!', 'Ein Orb, ein Licht, vergiss ihn nicht!', 'Du bist mein Held im Mondstaubfeld!',
  'Ich surre, du rollst, genau wie du sollst!', 'Kein Schleim ist zu groß, wir legen los!', 'Mein Akku ist voll, das finde ich toll!',
];

export const ENDING = [
  [3.4, 'Relais eins, zwei und drei: verbunden.'],
  [7.2, 'Hier Leuchtturm Mond-Süd. Wir sind wieder da.'],
  [11.6, 'Rauschen … dann eine Stimme: „Mond-Süd, wir sehen euch! Wir haben euch so vermisst.“'],
];
