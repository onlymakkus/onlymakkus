# Schwarmkern

Horde-Survivor in Vite, Canvas 2D und Web Audio. Figuren, Boden, Effekte, Musik und Töne entstehen im Code, es gibt keine Bild- oder Audiodateien.

```sh
npm install
npm run dev      # Entwicklung
npm test         # Spielregeln
npm run build    # fertige Dateien in dist/
npm run preview  # den fertigen Build ansehen
```

## Veröffentlichen

`.github/workflows/deploy.yml` baut bei jedem Push auf `main` alle Vite-Spiele und veröffentlicht sie zusammen mit den übrigen Seiten, dieses hier unter `/schwarmkern/`. `/schwarmkern.html` leitet hierher weiter. Einmalig nötig: Settings → Pages → Source „GitHub Actions“.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/balance.js` | **alle Zahlen**: Wellen, Gegner, Elite, Bosse, Waffen, Skills, Preise |
| `src/world.js` | Welt ohne DOM: Spieler, Schaden, Geschosse, Beute |
| `src/waves.js` | Schübe, Atempausen, Elite, Überladungs-Welle, Bosswellen |
| `src/enemies.js` | Verhalten der Gegner, Boss-Phasen und Angriffe |
| `src/weapons.js` | automatische Waffen und ihre Evolutionen |
| `src/skills.js` | EMP (1/Q), Kern-Überladung (2/E), Stasis (3/Leertaste) |
| `src/upgrades.js` | Karten, Passiv-Module, Risiko-Karten, Bedingungen der Evolutionen |
| `src/meta.js`, `src/save.js` | Kern-Labor, Meilensteine, Spielstand |
| `src/renderer.js` | Spielschleife, Kamera, Zeichnen, Qualitätsstufen |
| `src/particles.js` | Funken, Lichter, Schadenszahlen, Hit-Stop, Übersetzung der Spielereignisse in Effekte |
| `src/sprites.js`, `src/arena.js` | Figuren und Boden, beim Laden im Code gemalt |
| `src/hud.js`, `src/ui.js`, `src/main.js` | Anzeigen, Fenster, Ablauf |
| `src/audio.js` | Musik (wird mit der Welle dichter) und Geräusche |
| `src/pool.js`, `src/input.js`, `src/icons.js`, `src/colors.js` | Objektvorrat und Nachbarsuche, Steuerung, Symbole, Farben |

## Schwierigkeit einstellen

Zahlen in `src/balance.js` ändern, dann Testspieler laufen lassen:

```sh
node test/bot.js 12 geuebt 0        # 12 Läufe ohne Labor
node test/bot.js 12 geuebt 3 saw    # Labor überall Stufe 3, Startwaffe Orbitalsägen
```

Bots: `steht` (bewegt sich nicht), `laeufer` (weicht aus, ohne Skills), `geuebt`, `profi` (nimmt auch Überladungs-Wellen). Ziel: `steht` fällt in Welle 2, `laeufer` am ersten Boss, `geuebt` ohne Labor um Welle 10.

## Warum es flüssig bleibt

- Gegner, Schüsse, Beute, Partikel und Schadenszahlen kommen aus festen Vorräten, im Spiel wird nichts neu angelegt.
- Figuren liegen fertig in Originalgröße vor und werden auf ganzen Pixeln kopiert. **Nicht skaliert zeichnen:** Das kostete ohne Grafikkarte rund das Zehnfache.
- Kein `shadowBlur`, kein `filter`, kein `backdrop-filter` über dem laufenden Spiel.
- Unter 50 Bildern pro Sekunde halbiert das Spiel die Partikel und lässt die Randabdunklung weg, unter 38 senkt es auch die Auflösung (`QUALITY`, `TOO_SLOW`).

## Spielstand

`localStorage`, Schlüssel `schwarmkern:labor` (Aufbau siehe `emptyLab()` in `src/meta.js`). `cleanLab()` macht aus jedem Inhalt einen gültigen Stand. Der Fortschritt der Version davor (`meta:schwarmkern` und Supabase `game_meta_progress`) wird nicht mehr gelesen, aber auch nicht gelöscht.
