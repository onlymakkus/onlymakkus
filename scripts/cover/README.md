# Cover rechnen

Die Bilder in `covers/` sind echte 3D-Szenen, gerechnet mit Blender (Cycles) über das Python-Paket `bpy`.
Jede Datei hier ist ein Motiv mit einer Funktion `bau()`, `gem.py` enthält Materialien, Formen, Licht und Nachbearbeitung.

Einmalig einrichten (Python 3.13, in diesem Ordner):

```sh
python3.13 -m venv v && v/bin/pip install bpy pillow scipy
mkdir -p out
```

Dazu die Schrift Big Shoulders Display in Stärke 800 (Google Fonts, OFL) als `bs.ttf` in diesen Ordner legen.

```sh
v/bin/python mach.py snake          # schnelle Vorschau nach out/snake.png
v/bin/python mach.py snake final    # 1120 × 700
v/bin/python -c "from PIL import Image; Image.open('out/snake.png').convert('RGB').save('../../covers/snake.webp', quality=80, method=6)"
```

`signaljump.py` gehört zu `covers/signal.webp`, sonst heißen Motiv und Bild gleich.

Neues Spiel: Szene anlegen, Bild rechnen, in `gaming.html` an der Kachel `data-art="name" data-shot="covers/name.webp"` setzen.
Lädt ein Bild nicht, zeigt der Hub die gezeichnete Szene gleichen Namens aus `gaming.html`.

`halle.py` ist kein Cover, sondern der Hintergrund von `gaming-arcade.html` (1920 × 1200):

```sh
v/bin/python mach.py halle final
v/bin/python -c "from PIL import Image; Image.open('out/halle.png').convert('RGB').save('../../assets/arcade-bg.jpg', quality=82, progressive=True)"
```

`raum.py` ist der Raum hinter `gaming-foto.html` (1920 × 1440) samt Wandmaske, damit die Seite nur die Wand einfärbt:

```sh
v/bin/python raum.py          # Vorschau nach out/
v/bin/python raum.py final    # assets/raum.webp und assets/raum-wand.webp
```
