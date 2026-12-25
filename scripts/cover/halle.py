# Hintergrund für gaming-arcade.html: eine dunkle Arcade-Halle, mittig gebaut.
# Die Ränder bleiben ruhig (dort liegen die Panels), die Mitte trägt auch im schmalen Handy-Ausschnitt.
from gem import *

# Seitenprofil eines Automaten: x = Tiefe (Front positiv), z = Höhe
PROFIL = [(-.45, 0), (.3, 0), (.3, .78), (.5, .92), (.5, 1.0), (.14, 1.12), (.02, 1.68), (.2, 1.8), (.3, 2.14), (-.45, 2.14)]

def automat(ort, dreh, c, hell):
    koerper = ding('ko', platte(PROFIL, .86), stoff('#232840', rau=.38, lack=.6), fase=.012, seg=2)
    teile = [koerper]
    def flaeche_an(x0, z0, x1, z1, breite, mat):
        v = [(x0 + .012, -breite / 2, z0), (x0 + .012, breite / 2, z0), (x1 + .012, breite / 2, z1), (x1 + .012, -breite / 2, z1)]
        teile.append(ding('fl', netz(v, [(0, 1, 2, 3)]), mat))
    flaeche_an(.135, 1.17, .03, 1.63, .66, leucht(c, 1.5 * hell))   # Bildschirm
    flaeche_an(.205, 1.83, .29, 2.09, .74, leucht(c, 3.2 * hell))   # Marquee
    for s in (-.438, .438):  # Neonkante an beiden Seitenwänden
        teile.append(rohr([(x + .008, s, z) for x, z in PROFIL[1:9]], .012, leucht(c, 5 * hell), weich=False))
    return eltern(teile, ort, (0, 0, dreh))

def bau():
    neu((0, -9.2, 1.75), (0, 4, 1.75), 28, blende=.55, fokus=(0, 1.5, 1.2), himmel='#05060c', kraft=.35)
    ding('boden', quader(44, 60, .1), stoff('#07080f', rau=.13, spec=.8, lack=1), (0, 12, -.05))
    ding('decke', quader(44, 60, .1), stoff('#04050a', rau=.6), (0, 12, 5.6))
    ding('hinten', quader(44, .2, 12), stoff('#06070e', rau=.55), (0, 22, 4))
    for s in (-1, 1):  # ruhige Seitenwände mit wenigen schwachen Lichtfugen
        ding('wand', quader(.2, 60, 12), stoff('#07080e', rau=.45), (s * 8.4, 12, 4))
        for y in (1.5, 8, 15): rohr([(s * 8.28, y, .35), (s * 8.28, y, 4.6)], .016, leucht('#8f9ad0', 1.1), weich=False)
    # Neonbögen staffeln die Tiefe
    for i, y in enumerate((3.2, 7.4, 11.6, 15.8, 20.0)):
        c = ('#8fa6ff', '#c9b8ff')[i % 2]
        rohr([(-3.3, y, 0), (-3.3, y, 3.7), (-2.5, y, 4.5), (2.5, y, 4.5), (3.3, y, 3.7), (3.3, y, 0)], .03, leucht(c, 3.6), weich=False)
    for x in (-1.15, 1.15):  # Leitlinien im Boden
        rohr([(x, -8, .012), (x, 21, .012)], .012, leucht('#9fb0ff', 1.6), weich=False)
    farben = ['#ff4f9a', '#4fc8ff', '#ffb04a', '#9a6aff', '#3fe0a0', '#ff6a4a']
    r = random.Random(11)
    for s in (-1, 1):  # zwei Reihen Automaten, leicht zum Gang gedreht
        for i in range(8):
            y = 2.4 + i * 2.05
            winkel = -.82 if s < 0 else PI + .82
            automat((s * 4.15, y, 0), winkel, farben[(i * 2 + (s > 0) * 3 + r.randrange(2)) % 6], .62 if i < 2 else .85)
    text('OM ARCADE', leucht('#e6e2ff', 3.2), gr=1.05, dick=.04, ort=(0, 21.8, 5.0))
    ring(2.1, .05, leucht('#b79cff', 4), ort=(0, 21.7, 2.2), dreh=(PI / 2, 0, 0))
    schein((0, 21.4, 2.2), 6.5, '#6a5cff', .55, 4.2)
    schein((0, 12, .1), 4.5, '#5a6cff', .1, 1.0)
    flaeche((0, -3, 5.3), (0, 3, 0), '#aab6ff', 90, 3)
    flaeche((0, 9, 5.3), (0, 10, 0), '#8c7cff', 160, 3)
    # Deckenschienen und Lichtwannen auf die Automaten
    for x in (-5.2, -2.0, 2.0, 5.2):
        rohr([(x, -2, 5.52), (x, 21, 5.52)], .018, leucht('#7d88c8', .8), weich=False)
    for s in (-1, 1):
        for y in (3.5, 8.5, 13.5): flaeche((s * 1.6, y - 2, 3.6), (s * 4.3, y, 1.2), '#b9c2ff', 110, 1.6, glanz=False)
    for y in range(-2, 22, 2):  # Fugen im Boden
        rohr([(-8.3, y, .004), (8.3, y, .004)], .006, leucht('#3a4270', .7), weich=False)
    funken(30, ((-5, 5), (4, 18), (1, 5)), '#cdd6ff', 3, (.005, .012), 4)
    return dict(groesse=(1920, 1200), bloom=.5, vignette=.45, samples=72, tiefe=6, korn=.006)
