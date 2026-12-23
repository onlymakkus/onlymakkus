// Wort-Datenbank. pairs: ähnliche, aber unterscheidbare Wörter („A/B“) für den
// Undercover-Modus. singles: weitere Wörter für den klassischen Modus, der sich
// zusätzlich aus allen Paaren bedient. Jedes Wort kommt insgesamt nur einmal vor.
const list = (text, by) => text.split(by).map((s) => s.trim()).filter(Boolean);
const category = (id, name, pairs, singles) => ({
  id, name,
  pairs: list(pairs, '\n').flatMap((line) => list(line, ',')).map((p) => list(p, '/')),
  singles: list(singles.replaceAll('\n', ','), ','),
});

export const CATEGORIES = [
  category('alltag', 'Alltag', `
    Wecker/Armbanduhr, Zahnbürste/Haarbürste, Schlüssel/Türklinke, Regenschirm/Sonnenschirm
    Rucksack/Handtasche, Dusche/Badewanne, Seife/Shampoo, Brief/Postkarte
    Geldbeutel/Sparschwein, Supermarkt/Wochenmarkt, Aufzug/Rolltreppe, Stau/Warteschlange
    Nachbar/Mitbewohner, Mittagsschlaf/Winterschlaf, Friseur/Barbier, Brille/Kontaktlinsen
    Arzttermin/Vorstellungsgespräch, Einkaufszettel/Kassenbon, Montag/Freitag, Parfüm/Deo`, `
    Pfandflasche, Müllabfuhr, Taschentuch, Pflaster, Führerschein, Kaugummi, Lottoschein
    Spiegel, Personalausweis, Feierabend, Schnarchen, Muskelkater, Ohrwurm, Paketbote`),
  category('essen', 'Essen & Trinken', `
    Kaffee/Tee, Pizza/Flammkuchen, Döner/Burger, Pommes/Chips
    Apfel/Birne, Butter/Margarine, Honig/Marmelade, Cola/Limonade
    Bier/Radler, Rotwein/Weißwein, Spaghetti/Lasagne, Schnitzel/Steak
    Pfannkuchen/Waffel, Ketchup/Mayonnaise, Sushi/Fischstäbchen, Joghurt/Quark
    Brötchen/Brezel, Eis/Pudding, Erdbeere/Himbeere, Gurke/Zucchini
    Müsli/Haferflocken, Currywurst/Bratwurst, Schokolade/Gummibärchen, Knoblauch/Zwiebel`, `
    Spiegelei, Avocado, Popcorn, Sauerkraut, Käsefondue, Ananas, Wassermelone, Zimtschnecke
    Kartoffelsalat, Tiramisu, Chili, Smoothie, Lakritz, Maultaschen, Leberkäse`),
  category('orte', 'Orte & Reisen', `
    Strand/Freibad, Hotel/Jugendherberge, Flughafen/Bahnhof, Paris/Rom
    Wüste/Steppe, Museum/Galerie, Campingplatz/Festivalgelände, Mallorca/Ibiza
    Schloss/Burg, Krankenhaus/Apotheke, Bibliothek/Buchhandlung, Zoo/Bauernhof
    Kirche/Moschee, New York/Las Vegas, Skihütte/Berghütte, Österreich/Schweiz
    Kreuzfahrt/Rundreise, Reisepass/Bordkarte, Koffer/Reisetasche, Leuchtturm/Fernsehturm`, `
    Eiffelturm, Venedig, Tankstelle, Gefängnis, Freizeitpark, Sauna, Hamburg, Ägypten
    Nordpol, Autobahnraststätte, Dönerladen, Oktoberfestzelt, Baumarkt, Friedhof`),
  category('tiere', 'Tiere', `
    Hund/Wolf, Katze/Tiger, Pferd/Esel, Biene/Wespe
    Frosch/Kröte, Hase/Meerschweinchen, Krokodil/Eidechse, Delfin/Hai
    Adler/Eule, Maus/Ratte, Schaf/Ziege, Huhn/Ente
    Schmetterling/Libelle, Löwe/Leopard, Kamel/Lama, Pinguin/Möwe
    Schildkröte/Schnecke, Gorilla/Schimpanse, Papagei/Wellensittich, Hirsch/Elch
    Krabbe/Hummer, Fuchs/Waschbär`, `
    Elefant, Giraffe, Faultier, Igel, Oktopus, Känguru, Mücke, Flamingo, Chamäleon
    Fledermaus, Nilpferd, Einhorn, Qualle, Maulwurf, Spinne, Dackel`),
  category('sport', 'Sport & Hobby', `
    Fußball/Handball, Tennis/Badminton, Joggen/Wandern, Skifahren/Snowboarden
    Boxen/Karate, Schwimmen/Tauchen, Basketball/Volleyball, Yoga/Pilates
    Surfen/Segeln, Reiten/Rodeo, Angeln/Jagen, Klettern/Bouldern
    Hantel/Kettlebell, Golf/Minigolf, Schach/Dame, Dart/Bogenschießen
    Stricken/Häkeln, Liegestütz/Klimmzug, Marathon/Triathlon, Skateboard/Inliner
    Billard/Bowling, Schiedsrichter/Trainer`, `
    CrossFit, Tischtennis, Formel Eins, Fallschirmspringen, Eiskunstlauf, Curling, Hürdenlauf
    Seilspringen, Burpee, Rudern, Olympische Spiele, Trikot, Elfmeter, Stabhochsprung, Töpfern`),
  category('film', 'Film & Gaming', `
    Batman/Superman, Harry Potter/Herr der Ringe, Star Wars/Star Trek, Netflix/YouTube
    Super Mario/Sonic, Minecraft/Lego, Pokémon/Digimon, Fortnite/Call of Duty
    Kino/Theater, Shrek/Hulk, Playstation/Xbox, Tetris/Candy Crush
    Vampir/Zombie, Titanic/Fluch der Karibik, Joystick/Gamepad, Trailer/Abspann
    Sims/Animal Crossing, Findet Nemo/Arielle, James Bond/Sherlock Holmes, Horrorfilm/Thriller
    Game of Thrones/Vikings, Endgegner/Tutorial`, `
    Pac-Man, König der Löwen, Jurassic Park, Highscore, Stuntman, Oscar, Matrix, Mario Kart
    Among Us, Tatort, Simpsons, Cheatcode, Zeichentrick, Seifenoper, Drehbuch`),
  category('berufe', 'Berufe', `
    Arzt/Tierarzt, Polizist/Detektiv, Koch/Kellner, Lehrer/Erzieher
    Pilot/Flugbegleiter, Bäcker/Konditor, Maler/Tapezierer, Anwalt/Richter
    Feuerwehrmann/Rettungssanitäter, Schauspieler/Regisseur, Gärtner/Landwirt, Elektriker/Klempner
    Journalist/Schriftsteller, Metzger/Fischverkäufer, Architekt/Bauarbeiter, Busfahrer/Taxifahrer
    Türsteher/Leibwächter, Sänger/Moderator, Zahnarzt/Chirurg, Clown/Zauberer`, `
    Astronaut, Bestatter, Bürgermeister, Schornsteinfeger, Influencer, Dolmetscher, Hausmeister
    Soldat, Model, Programmierer, Optiker, Tätowierer, Imker, Bademeister, Wahrsager`),
  category('technik', 'Technik', `
    Handy/Tablet, Laptop/Desktop-PC, Drucker/Scanner, Kopfhörer/Lautsprecher
    Fernseher/Beamer, E-Mail/SMS, WhatsApp/Telegram, Instagram/TikTok
    Tastatur/Computermaus, Roboter/Drohne, WLAN/Bluetooth, Ladekabel/Powerbank
    USB-Stick/Festplatte, Webcam/Überwachungskamera, Google/Wikipedia, Passwort/Fingerabdruck
    Smartwatch/Fitnessarmband, Navi/Landkarte, Selfie/Screenshot, Solaranlage/Windrad`, `
    Künstliche Intelligenz, Funkloch, Mikrofon, Taschenrechner, Virus, Satellit, Batterie
    Faxgerät, App-Store, QR-Code, Update, Router, 3D-Drucker, Glühbirne, Cookie`),
  category('natur', 'Natur', `
    Sonne/Mond, Regen/Schnee, Blitz/Donner, Wald/Dschungel
    Meer/See, Fluss/Bach, Berg/Vulkan, Rose/Tulpe
    Tanne/Eiche, Herbst/Frühling, Sturm/Tornado, Nebel/Wolke
    Sand/Kies, Pilz/Moos, Ebbe/Flut, Erdbeben/Lawine
    Kaktus/Palme, Diamant/Rubin, Sonnenaufgang/Sonnenuntergang, Sternschnuppe/Komet
    Wasserfall/Geysir, Sonnenblume/Löwenzahn`, `
    Regenbogen, Polarlicht, Eiszapfen, Höhle, Gletscher, Brennnessel, Kastanie, Oase
    Vollmond, Korallenriff, Quelle, Kleeblatt, Hagel, Insel, Schwarzes Loch`),
  category('freizeit', 'Freizeit', `
    Grillen/Picknick, Sofa/Hängematte, Buch/Zeitschrift, Puzzle/Kreuzworträtsel
    Tanzen/Singen, Flohmarkt/Antiquitätenladen, Karussell/Riesenrad, Achterbahn/Wildwasserbahn
    Shopping/Schaufensterbummel, Escape Room/Lasertag, Podcast/Hörbuch, Tagebuch/Fotoalbum
    Zelt/Wohnwagen, Disco/Kneipe, Spaziergang/Radtour, Uno/Mau-Mau
    Monopoly/Siedler von Catan, Lagerfeuer/Kaminfeuer, Massage/Maniküre, Zirkus/Varieté`, `
    Trampolin, Karaoke, Hüpfburg, Drachensteigen, Geocaching, Autokino, Schnitzeljagd
    Ausschlafen, Serienmarathon, Wellness, Pokerabend, Flaschendrehen, Tischkicker, Tretboot`),
  category('haushalt', 'Haushalt', `
    Staubsauger/Besen, Waschmaschine/Spülmaschine, Kühlschrank/Gefriertruhe, Backofen/Mikrowelle
    Gabel/Löffel, Teller/Schüssel, Topf/Pfanne, Bett/Matratze
    Kissen/Decke, Stuhl/Hocker, Teppich/Fußmatte, Vorhang/Rollladen
    Bügeleisen/Glätteisen, Toaster/Wasserkocher, Hammer/Axt, Schraube/Nagel
    Kerze/Taschenlampe, Tasse/Weinglas, Handtuch/Bademantel, Schwamm/Putzlappen
    Heizung/Klimaanlage, Kleiderschrank/Kommode`, `
    Toilettenpapier, Klobürste, Korkenzieher, Dosenöffner, Blumenvase, Wäscheklammer
    Akkuschrauber, Klebeband, Mülleimer, Türklingel, Kuckucksuhr, Schneebesen, Rauchmelder, Leiter`),
  category('kleidung', 'Kleidung & Mode', `
    Hose/Rock, Pullover/Strickjacke, Mütze/Hut, Schal/Halstuch
    Handschuhe/Socken, Krawatte/Fliege, Gürtel/Hosenträger, Bikini/Badehose
    Turnschuhe/Wanderschuhe, Sandalen/Flip-Flops, Ring/Ohrring, Halskette/Armband
    Anzug/Smoking, T-Shirt/Hemd, Schlafanzug/Jogginganzug, Lippenstift/Nagellack
    Bart/Schnurrbart, Dauerwelle/Dreadlocks, Reißverschluss/Druckknopf, Brautkleid/Abendkleid`, `
    Lederjacke, Gummistiefel, Sonnenbrille, Dirndl, High Heels, Unterhose, Tattoo, Perücke
    Zylinder, Jeans, Regenjacke, Kapuze, Piercing, Lederhose, Skibrille`),
  category('fahrzeuge', 'Fahrzeuge', `
    Auto/Lastwagen, Fahrrad/E-Scooter, Motorrad/Mofa, Bus/Straßenbahn
    Zug/U-Bahn, Flugzeug/Hubschrauber, Schiff/U-Boot, Rakete/Ufo
    Traktor/Bagger, Krankenwagen/Feuerwehrauto, Kanu/Schlauchboot, Heißluftballon/Zeppelin
    Kutsche/Schlitten, Cabrio/Sportwagen, Gokart/Rennwagen, Porsche/Ferrari
    Taxi/Limousine, Kinderwagen/Einkaufswagen, Lenkrad/Fahrradlenker, Führerhaus/Cockpit`, `
    Panzer, Wohnmobil, Seilbahn, Rollstuhl, Müllwagen, Gabelstapler, Segway, Jetski
    Blaulicht, Anhänger, Kofferraum, Warndreieck, Blinker, Einrad, Pannenhilfe`),
  category('musik', 'Musik & Kunst', `
    Gitarre/Geige, Klavier/Akkordeon, Schlagzeug/Trommel, Trompete/Posaune
    Flöte/Mundharmonika, Konzert/Festival, Chor/Band, Rap/Rock 'n' Roll
    Schallplatte/Kassette, Michael Jackson/Elvis Presley, Beatles/Rolling Stones, Gemälde/Fotografie
    Statue/Denkmal, Ballett/Breakdance, Oper/Musical, Helene Fischer/Taylor Swift
    Pinsel/Buntstift, Mona Lisa/Der Schrei, Gedicht/Märchen, DJ/Dirigent`, `
    Dudelsack, Luftgitarre, Techno, Nationalhymne, Graffiti, Origami, Beethoven, Harfe
    Kopfstimme, Zugabe, Straßenmusiker, Triangel, Schlager, Wandteppich, Karikatur`),
  category('schule', 'Schule & Büro', `
    Mathe/Physik, Bleistift/Kugelschreiber, Radiergummi/Tipp-Ex, Hausaufgaben/Referat
    Klassenfahrt/Betriebsausflug, Zeugnis/Urkunde, Pause/Ferien, Tafel/Whiteboard
    Schulranzen/Aktentasche, Chef/Kollege, Meeting/Videokonferenz, Kantine/Mensa
    Homeoffice/Großraumbüro, Kündigung/Beförderung, Praktikum/Ausbildung, Locher/Tacker
    Gehalt/Taschengeld, Heft/Notizblock, Abitur/Führerscheinprüfung, Lineal/Zirkel`, `
    Spickzettel, Kaffeemaschine, Klassenclown, Excel-Tabelle, Überstunden, Sportunterricht
    Schultüte, Nachsitzen, Kreide, Krankmeldung, Büroklammer, Stundenplan, Elternabend, Textmarker`),
  category('feste', 'Feste & Party', `
    Weihnachten/Ostern, Silvester/Karneval, Geburtstag/Hochzeit, Halloween/Walpurgisnacht
    Adventskalender/Wunschzettel, Luftballon/Konfetti, Feuerwerk/Lichterkette, Torte/Muffin
    Sekt/Cocktail, Weihnachtsmann/Osterhase, Geschenk/Gutschein, Kater/Filmriss
    Junggesellenabschied/Klassentreffen, Polterabend/Richtfest, Brautstrauß/Blumenkranz, Glühwein/Punsch
    Schneemann/Vogelscheuche, Einladung/Absage, Tanzfläche/Bühne, Taufe/Konfirmation`, `
    Beer Pong, Bleigießen, Trauzeuge, Dresscode, Wunderkerze, Polonaise, Schokobrunnen
    Partyhut, Topfschlagen, Mitternacht, Lebkuchenhaus, Garderobe, Bowle, Rentier, Ehering`),
];

export const categoryById = (id) => CATEGORIES.find((c) => c.id === id);

/** Alle Wörter einer Kategorie, für den klassischen Modus */
export const wordsOf = (c) => [...c.pairs.flat(), ...c.singles];

const plain = (text) => String(text ?? '').toLowerCase()
  .replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .trim().replace(/^(der|die|das|den|dem|ein|eine|einen)\s+/, '')
  .replace(/[^a-z0-9]/g, '');

let known;
const isOtherWord = (text) => {
  known ??= new Set(CATEGORIES.flatMap(wordsOf).map(plain));
  return known.has(text);
};

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

/** Groß/klein, Artikel, Umlaute und kleine Tippfehler sind egal, ein anderes Wort nicht. */
export function sameWord(guess, word) {
  const a = plain(guess), b = plain(word);
  if (!a) return false;
  if (a === b) return true;
  if (isOtherWord(a)) return false;
  return distance(a, b) <= (b.length >= 9 ? 2 : b.length >= 5 ? 1 : 0);
}
