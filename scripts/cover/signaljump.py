from gem import *
def bau():
    r = random.Random(3)
    neu((-8.2, -13.5, 8.2), (.2, 0, 1.2), 49, blende=2.6, fokus=(-.7, -.8, 1.9), himmel='#081426', kraft=.55)
    def plattform(x, y, z, g, c, h=.42, kr=5):
        o = ding('p', quader(g, g, h), stoff(c, rau=.06, durch=.72, ior=1.3, lack=1, glueh=c, kraft=.1), (x, y, z - h / 2), fase=.06)
        k = g / 2 - .02; L = leucht(c, kr)
        rohr([(x - k, y - k, z), (x + k, y - k, z), (x + k, y + k, z), (x - k, y + k, z)], .026, L, zu=True, weich=False)
        i = k * .62; rohr([(x - i, y - i, z + .01), (x + i, y - i, z + .01), (x + i, y + i, z + .01), (x - i, y + i, z + .01)], .013, leucht(c, kr * .5), zu=True, weich=False)
        ding('u', dreher([(0, -1.5), (g * .42, -.1), (g * .3, 0), (0, 0)], 4), stoff('#0a0e18', rau=.1, lack=1, glueh=c, kraft=.03), (x, y, z - h - .03), (0, 0, PI / 4))
        for j in range(5): ding('t', iko(1, 1), obsidian(.12), (x + r.uniform(-g, g) * .5, y + r.uniform(-g, g) * .5, z - h - r.uniform(1.0, 2.6)), (r.random() * 3, r.random() * 3, 0), r.uniform(.05, .16))
        punkt((x, y, z - h - .9), c, 25, .3)
    plattform(-3.3, -2.6, 0, 2.7, CYAN); plattform(.35, -.4, .75, 1.75, AMBER); plattform(3.3, 1.9, 1.9, 2.3, CYAN)
    for x, y, z, g, c in ((-4.4, 5.5, -.6, 1.3, VIOLETT), (.5, 7.5, 1.6, 1.5, ROT), (7.4, 5.5, .2, 1.6, VIOLETT), (6.0, -3.6, -2.4, 1.8, ROT), (-8, 1.5, -1.8, 1.4, BLAU)): plattform(x, y, z, g, c, .3, 3)
    # Portal
    P = (3.45, 2.2, 3.25); dr = (PI / 2, 0, -.55)
    ring(1.06, .075, leucht('#5adcff', 8), P, dr); ring(1.3, .04, chrom(.15), P, dr)
    for i in range(12): a = i * PI / 6; e = ding('z', quader(.09, .3, .13), chrom(.15)); e.matrix_world = Matrix.Translation(P) @ Euler(dr).to_matrix().to_4x4() @ Matrix.Translation((1.3 * math.cos(a), 1.3 * math.sin(a), 0)) @ Matrix.Rotation(a, 4, 'Z')
    for k in range(5): ring(.92 - k * .17, .014 + k * .003, leucht('#5ad8ff', 2 + k * 2), P, dr, von=k * .9, bis=k * .9 + 4.6)
    schein(P, 1.2, '#5ad0ff', .7); schein(P, 4.0, CYAN, .3); punkt((3.1, 1.3, 3.2), CYAN, 320, .5)
    # Bögen
    def bogen(a, b, h, c, k):
        a, b = Vector(a), Vector(b); ps = [a.lerp(b, t) + Vector((0, 0, 4 * h * t * (1 - t))) for t in np.linspace(0, 1, 26)]
        for i, q in enumerate(ps): ding('d', kugel(1, 12, 8), leucht(c, k * (.35 + .65 * i / 25)), q, gr=.034 + .022 * i / 25)
        rohr(ps, .07, bandlicht(c, .7), radien=[.3 + .7 * i / 25 for i in range(26)])
    bogen((-3.3, -2.6, .1), (.35, -.4, .8), 1.75, '#9af0ff', 16); bogen((.35, -.4, .85), (3.2, 1.8, 2.6), 1.15, '#ffc060', 14)
    # Läufer
    k = stoff('#f0f6ff', rau=.25, lack=1, glueh='#7adfff', kraft=.12); c = leucht(CYAN, 20)
    g = [ding('ko', kugel(.17), k, (.1, 0, 1.0), gr=(1, 1, 1.1)), ding('v', quader(.13, .24, .055), c, (.2, 0, 1.02), fase=.02), rohr([(.02, 0, .8), (-.06, 0, .38)], .125, k, radien=[1.1, .85]),
         rohr([(-.06, -.07, .38), (.26, -.08, .36), (.24, -.08, .04)], .07, k), rohr([(.24, -.08, .04), (.36, -.08, .03)], .06, k), rohr([(-.06, .07, .36), (-.32, .08, .22), (-.66, .08, .3)], .07, k), rohr([(-.66, .08, .3), (-.71, .08, .4)], .06, k),
         rohr([(.03, -.15, .76), (-.18, -.2, .52), (-.02, -.24, .36)], .05, k), rohr([(.03, .15, .76), (.28, .2, .64), (.44, .2, .86)], .05, k), ding('b', quader(.1, .2, .24), c, (-.14, 0, .64), fase=.02)]
    eltern(g, (-1.55, -1.45, 1.75), (0, .25, .5), 1.5); punkt((-1.6, -2.4, 2.9), CYAN, 60)
    schein((-2.3, -1.6, 2.0), 1.7, CYAN, .3, .5)
    # Tiefe
    schein((2, 16, -9), 26, '#2a6aff', .4, 10, wolkig=1.8); schein((-9, 10, -8), 14, '#ff4a2a', .3, 7, wolkig=1.8, samen=4); funken(160, ((-14, 14), (6, 18), (-14, 9)), '#a8dcff', 10, (.012, .04)); funken(70, ((-6, 6), (-4, 4), (-2, 5)), '#7ae0ff', 18, (.008, .02))
    flaeche((-5, -8, 9), (0, 0, 1), '#cfe4ff', 900, 4); flaeche((8, 6, 6), (0, 0, 1), CYAN, 700, 3); flaeche((-7, 5, 3), (0, 0, 0), '#ff6a3a', 380, 3)
    return dict(bloom=.45)
