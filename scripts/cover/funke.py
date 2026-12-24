from gem import *
from mathutils import noise
def bau():
    r = random.Random(11)
    neu((0, -9.5, 1.35), (0, 0, 1.75), 34, blende=1.4, fokus=(0, 0, 1.5), himmel='#060408', kraft=.12)
    # Höhle: innen zerklüftete Röhre
    v, f = [], []; nu, nv = 150, 90
    for j in range(nv):
        y = -11 + j * 26 / nv
        for i in range(nu):
            a = 2 * PI * i / nu; q = Vector((math.cos(a) * 1.4, y * .33, math.sin(a) * 1.4)); k = noise.fractal(q * 1.1, 1, 2, 5) * 1.7 + abs(noise.noise(q * 2.4)) * .9
            R = (4.6 - .1 * max(0, y)) + k; v.append((math.cos(a) * R * 1.35, y, max(-.35 + .15 * k, math.sin(a) * R * .85 + 1.7)))
    for j in range(nv - 1):
        for i in range(nu): f.append((j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i))
    ding('h', netz(v, f), fels('#15121a', 2.5, .5, .22))
    # stilles Wasser
    ding('w', quader(30, 40, .02), stoff('#040407', rau=.05, spec=.8, lack=1), (0, -9, 0))
    m = obsidian(.1, '#0c0a12')
    for i in range(44):
        s = -1 if i % 2 else 1; x = s * r.uniform(1.5, 5.4); y = r.uniform(-4.5, 6); hh = r.uniform(.4, 1.5) * (.5 + abs(x) * .32)
        ding('s', dreher([(0, -.3), (.3, -.3), (.26, .55), (0, 1.25)], 5), m, (x, y, 0), (r.uniform(-.25, .25), -s * r.uniform(.05, .5) * -1, r.uniform(0, 3)), (hh * .8, hh * .8, hh))
    # Fels unter dem Funken
    ding('so', dreher([(0, -.2), (.95, -.2), (.62, .22), (.34, .42), (0, .5)], 7), obsidian(.14, '#120e14'), (0, 0, 0), (0, 0, .3))
    # der Funke
    z = 1.62
    tr = [(0, -.62), (.2, -.32), (.29, 0), (.17, .34), (.06, .74), (0, 1.02)]
    ding('f', dreher(tr, 6), glutstein('#fff0c8', '#ffa02a', '#d02c04', 2.2, blend=.5), (0, 0, z), (0, .05, .3)); ding('fk', dreher([(a * .45, b * .5) for a, b in tr], 6), leucht('#fff0c8', 14), (0, -.1, z))
    schein((0, -.5, z), 1.1, '#ffa03a', .55); schein((0, 12, 2.6), 9, '#ff5a14', .3, 6, wolkig=1.6, spiegeln=True)
    punkt((0, -.1, z), '#ff9230', 5200, .28)
    for k in range(3): ring(.52 + k * .24, .008, leucht('#ffb050', 3 - k * .9), (0, 0, z), (1.2 + k * .25, k * .4, 0), von=k, bis=k + 4.4)
    # Glut steigt auf
    for i in range(210):
        t = r.random() ** .8; h = t * 4.6; a = r.uniform(0, 6.3); R = (.12 + t * 1.5) * r.uniform(.2, 1)
        ding('g', iko(1, 1), leucht(r.choice(['#ffc060', '#ff8a28', '#ff5a14']), 40 * (1 - t * .7)), (math.cos(a + h) * R, math.sin(a + h) * R, z + .3 + h * .8), gr=r.uniform(.007, .024) * (1.1 - t * .5))
    schein((0, 5, .5), 7, '#ff8a3a', .1, 1.3, wolkig=2.2); flaeche((0, 9, 4), (0, 0, 1), '#6a8aff', 420, 3, glanz=False); flaeche((-3, -9, 7), (0, 0, 1), '#ff9a50', 260, 3, glanz=False)
    return dict(bloom=.6, belichtung=1.1)
